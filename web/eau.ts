/* Haut de page de l'accueil : un plan d'eau vu du dessus.
 *
 * Chaque visite d'exemple est un bateau. Son sillage n'est pas dessiné : l'équation
 * d'onde est calculée sur deux textures (WebGL 2) et le bateau pousse l'eau. Le compteur
 * avance quand il sort, puis l'eau se referme. Le pointeur laisse lui aussi un sillage.
 *
 * Sans WebGL, sans JavaScript ou avec « réduire les animations », l'image fixe reste.
 */
const TEXTES =
  document.documentElement.lang === "en"
    ? { passe: "A visit is crossing.", compte: "Visit counted. The water is closing.", rien: "Counted. Nothing is left on the water.", pause: "Pause", reprendre: "Play" }
    : { passe: "Une visite traverse.", compte: "Visite comptée. L'eau se referme.", rien: "C'est compté. Il ne reste rien sur l'eau.", pause: "Pause", reprendre: "Reprendre" };

const PAS = 1.9; // pixels CSS par case de la simulation
const LONGUEUR = 74; // longueur d'un bateau, en pixels CSS
const VITESSE = 170; // pixels CSS par seconde
const PESANTEUR = 0.92; // règle la longueur des vagues derrière le bateau
const RAYON = 5; // demi-largeur du noyau de l'onde
const MAX = 4; // bateaux en même temps ; la dernière source est le pointeur

const SOMMET = `#version 300 es
in vec2 a;void main(){gl_Position=vec4(a,0.,1.);}`;

/* En eau profonde, les longues vagues vont plus vite que les courtes : c'est ce qui
 * dessine le V et les rides d'un sillage (Kelvin). L'accélération de l'eau est donc
 * « racine du laplacien » de la hauteur, calculée par un noyau (Tessendorf, iWave). */
function noyau() {
  const N = 48;
  const lignes: string[] = [];
  let somme = 0;
  for (let y = 0; y <= RAYON; y++)
    for (let x = 0; x <= RAYON; x++) {
      if (!x && !y) continue;
      let v = 0;
      for (let i = -N; i < N; i++)
        for (let j = -N; j < N; j++) {
          const [kx, ky] = [((i + 0.5) * Math.PI) / N, ((j + 0.5) * Math.PI) / N];
          const k = Math.hypot(kx, ky);
          v += k * Math.exp(-0.1 * k * k) * Math.cos(kx * x) * Math.cos(ky * y);
        }
      v /= 4 * N * N;
      const cases = [...new Set([[x, y], [-x, y], [x, -y], [-x, -y]].map(([a, b]) => `h(${a},${b})`))];
      somme += v * cases.length;
      lignes.push(`k+=${v.toFixed(7)}*(${cases.join("+")});`);
    }
  // une eau plate et haute n'accélère pas : la somme du noyau est nulle
  return `float k=${(-somme).toFixed(7)}*c.x;${lignes.join("")}`;
}

// R hauteur, V hauteur d'avant, B écume
const sourceOnde = () => `#version 300 es
precision highp float;uniform sampler2D E;uniform vec2 N;uniform vec4 B[${MAX + 1}];uniform vec2 D[${MAX + 1}];out vec4 o;
#define h(i,j) texelFetch(E,p+ivec2(i,j),0).x
#define f(i,j) texelFetch(E,p+ivec2(i,j),0).z
void main(){
  ivec2 p=ivec2(gl_FragCoord.xy);vec3 c=texelFetch(E,p,0).xyz;
  ${noyau()}
  float z=c.x+(c.x-c.y)*.9925-${PESANTEUR}*k;
  float e=mix(c.z,(f(1,0)+f(-1,0)+f(0,1)+f(0,-1))*.25,.12)*.9915;
  for(int i=0;i<${MAX + 1};i++){if(B[i].z<=0.)continue;
    vec2 q=gl_FragCoord.xy-B[i].xy;float R=B[i].w,av=dot(q,D[i]),co=dot(q,vec2(-D[i].y,D[i].x));
    z+=B[i].z*av/R*exp(-(av*av/(R*R*2.6)+co*co/(R*R*.5)));
    vec2 s=vec2(av+R*1.9,co);e+=B[i].z*.9*exp(-dot(s,s)/(R*R*.30));}
  // les bords absorbent les vagues : elles sortent au lieu de rebondir
  vec2 b=min(gl_FragCoord.xy,N-gl_FragCoord.xy);float a=mix(.86,1.,smoothstep(0.,14.,min(b.x,b.y)));
  o=vec4(clamp(z*a,-4.,4.),c.x*a,min(e,1.3),1.);}`;

const RENDU = `#version 300 es
precision highp float;uniform sampler2D E;uniform vec2 S;uniform float T,P;uniform vec4 B[${MAX}];out vec4 o;
float a1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n2(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*f*(f*(f*6.-15.)+10.);return mix(mix(a1(i),a1(i+vec2(1,0)),f.x),mix(a1(i+vec2(0,1)),a1(i+1.),f.x),f.y);}
float houle(vec2 p){return n2(p*.011+vec2(T*.10,T*.05))*2.2+n2(mat2(.8,.6,-.6,.8)*p*.027+vec2(-T*.16,T*.11))*1.+n2(mat2(.6,-.8,.8,.6)*p*.062+vec2(T*.25,-T*.2))*.42+n2(p*.14+vec2(T*.4,T*.3))*.13;}
float eau(vec2 p){return texture(E,p/S).x;}
float coque(vec2 q){ // bateau vu du dessus, avant vers +x, longueur 2
  float w=.36*(q.x>0.?1.-pow(max(q.x,0.),2.3):1.-.14*q.x*q.x);return max(abs(q.y)-w,max(q.x-1.,-.98-q.x))*.9;}
float boite(vec2 p,vec2 b,float r){vec2 d=abs(p)-b+r;return length(max(d,0.))+min(max(d.x,d.y),0.)-r;}
void main(){
  vec2 p=gl_FragCoord.xy/P;const float e=1.6;
  vec2 g=vec2(eau(p+vec2(e,0))-eau(p-vec2(e,0)),eau(p+vec2(0,e))-eau(p-vec2(0,e)));
  float m=houle(p);vec2 v=vec2(houle(p+vec2(2.,0))-m,houle(p+vec2(0,2.))-m)*.5;
  vec3 n=normalize(vec3(-(g*.62+v*1.55),1.));
  // fond : du bleu marine à un vert d'eau, plus clair là où le soleil entre
  vec2 f=p+n.xy*46.;float pr=smoothstep(.15,.95,n2(f*.0042+3.7)*.62+(f.y/S.y)*.34+(1.-f.x/S.x)*.12);
  vec3 c=mix(vec3(.020,.090,.175),vec3(.055,.300,.395),pr);
  vec3 s=normalize(vec3(-.52,.62,.58));
  float di=dot(n,s)-s.z;c+=vec3(.12,.34,.42)*di*.95;
  float fr=pow(1.-clamp(n.z,0.,1.),.9);c+=vec3(.42,.60,.72)*fr*.85*(.55+.45*step(0.,di));
  vec3 h=normalize(s+vec3(0,0,1.));float sp=pow(max(dot(n,h),0.),210.);
  c+=vec3(1.,.93,.80)*min(sp*2.4,1.4);
  // écume : eau blanchie en profondeur, puis dentelle que le bruit déchire en s'effaçant
  float ec=texture(E,p/S).z;vec2 w=p+n.xy*14.;
  float r1=1.-abs(n2(w*.075+T*.06)*2.-1.),r2=1.-abs(n2(w*.17-T*.05)*2.-1.),de=r1*.55+r2*.45;
  c=mix(c,vec3(.30,.62,.70),smoothstep(.0,.9,ec)*.55);
  c=mix(c,vec3(.93,.975,.985)*(.92+.4*di),smoothstep(.98-ec,1.46-ec,de*.8+ec*.18)*smoothstep(.03,.22,ec)*.93);
  for(int i=0;i<${MAX};i++){if(B[i].w<.5)continue;
    vec2 d=vec2(cos(B[i].z),sin(B[i].z)),q=p-B[i].xy;float L=${(LONGUEUR / 2).toFixed(1)},x=1.1/(L*P);
    vec2 z=q-vec2(6.,-8.);z=vec2(dot(z,d),dot(z,vec2(-d.y,d.x)))/L;c*=1.-.55*smoothstep(.16,-.14,coque(z));
    q=vec2(dot(q,d),dot(q,vec2(-d.y,d.x)))/L;float k=coque(q);
    float li=dot(vec2(-d.y,d.x),s.xy);
    vec3 b=vec3(.97,.955,.92)*(.90+.16*li*sign(q.y));
    b=mix(b,mix(vec3(.80,.29,.10),vec3(.90,.38,.15),.5+.5*sign(q.y)*li),smoothstep(x,-x,k+.085)); // pont orange
    b*=1.-.16*smoothstep(x*1.2,0.,abs(q.y))*step(.16,q.x)*step(k,-.09);
    b=mix(b,vec3(.05,.11,.19),smoothstep(x,-x,boite(q+vec2(.36,0),vec2(.42,.215),.09))); // cockpit
    b=mix(b,vec3(.93,.90,.84),smoothstep(x,-x,min(boite(q+vec2(.66,0),vec2(.085,.17),.05),boite(q+vec2(.24,0),vec2(.085,.17),.05))));
    float pb=max(abs(length((q-vec2(-.12,0))*vec2(1.,.92))-.27)-.028,.02-q.x);
    b=mix(b,vec3(.74,.90,.97),smoothstep(x,-x,pb)); // pare-brise
    c=mix(c,b,smoothstep(x,-x,k));}
  vec2 y=gl_FragCoord.xy/(S*P)-.5;c*=1.-dot(y,y)*.42;
  o=vec4(pow(max(c,0.),vec3(.92))+(a1(gl_FragCoord.xy)-.5)/255.,1.);}`;

type Bateau = { de: [number, number]; par: [number, number]; a: [number, number]; t: number; duree: number };
// Traversées, en part du cadre : départ, point de courbure, arrivée.
const ROUTES: [number, number][][] = [
  [[-0.14, 0.2], [0.5, 0.3], [1.14, 0.86]],
  [[1.12, 0.3], [0.52, 0.42], [0.2, 1.16]],
  [[-0.14, 0.72], [0.5, 0.78], [1.14, 0.36]],
  [[0.76, -0.16], [0.66, 0.52], [-0.14, 0.62]],
  [[1.14, 0.7], [0.5, 0.5], [-0.14, 0.24]],
];

export function eau(figure: HTMLElement) {
  const toile = figure.querySelector("canvas");
  const compteur = figure.querySelector("[data-eau-compte]");
  const etat = figure.querySelector("[data-eau-etat]");
  const boutons = figure.querySelector<HTMLElement>("[data-eau-boutons]");
  const pause = figure.querySelector<HTMLButtonElement>("[data-eau-pause]");
  if (!toile || !compteur || !etat || !boutons || !pause) return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const gl = toile.getContext("webgl2", { antialias: false, powerPreference: "low-power" });
  if (!gl || !(gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float"))) return;

  const programme = (fragment: string) => {
    const p = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, SOMMET], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const s = gl.createShader(type) as WebGLShader;
      gl.shaderSource(s, source);
      gl.compileShader(s);
      gl.attachShader(p, s);
    }
    gl.bindAttribLocation(p, 0, "a");
    gl.linkProgram(p);
    return gl.getProgramParameter(p, gl.LINK_STATUS) ? p : null;
  };
  const onde = programme(sourceOnde());
  const rendu = programme(RENDU);
  if (!onde || !rendu) return;
  const u = (p: WebGLProgram, nom: string) => gl.getUniformLocation(p, nom);
  const uo = { N: u(onde, "N"), B: u(onde, "B"), D: u(onde, "D") };
  const ur = { S: u(rendu, "S"), T: u(rendu, "T"), P: u(rendu, "P"), B: u(rendu, "B") };
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const cible = gl.createFramebuffer();
  let textures: WebGLTexture[] = [];
  let l = 0, h = 0, nx = 0, ny = 0, ppp = 1;
  const taille = () => {
    const [nl, nh] = [toile.clientWidth, toile.clientHeight];
    if (!nl || !nh || (nl === l && nh === h)) return;
    [l, h, ppp] = [nl, nh, Math.min(devicePixelRatio, 2)];
    toile.width = Math.round(l * ppp);
    toile.height = Math.round(h * ppp);
    [nx, ny] = [Math.ceil(l / PAS), Math.ceil(h / PAS)];
    for (const t of textures) gl.deleteTexture(t);
    textures = [0, 1].map(() => {
      const t = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, nx, ny, 0, gl.RGBA, gl.HALF_FLOAT, null);
      for (const f of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, f, gl.LINEAR);
      for (const f of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, f, gl.CLAMP_TO_EDGE);
      return t;
    });
  };

  const bateaux: Bateau[] = [];
  let compte = 0, route = 0, prochain = 0.2, calme = 0, temps = 0;
  const lancer = () => {
    if (bateaux.length >= MAX) return;
    const [de, par, a] = ROUTES[route++ % ROUTES.length];
    bateaux.push({ de, par, a, t: 0, duree: Math.max(2.2, Math.hypot((a[0] - de[0]) * l, (a[1] - de[1]) * h) / VITESSE) });
    etat.textContent = TEXTES.passe;
  };
  const place = ({ de, par, a, t }: Bateau) => {
    const r = 1 - t;
    const point = (i: 0 | 1) => r * r * de[i] + 2 * r * t * par[i] + t * t * a[i];
    const pente = (i: 0 | 1) => r * (par[i] - de[i]) + t * (a[i] - par[i]);
    return { x: point(0) * l, y: point(1) * h, angle: Math.atan2(pente(1) * h, pente(0) * l) };
  };

  // Pointeur : chaque déplacement devient une poussée répartie sur les pas de calcul de l'image.
  const doigt = { x: 0, y: 0, vx: 0, vy: 0, suivi: false };
  toile.addEventListener("pointermove", (e) => {
    const c = toile.getBoundingClientRect();
    const [x, y] = [e.clientX - c.left, c.bottom - e.clientY];
    if (!doigt.suivi) [doigt.x, doigt.y] = [x, y];
    [doigt.vx, doigt.vy, doigt.suivi] = [x, y, true];
  });
  toile.addEventListener("pointerleave", () => (doigt.suivi = false));

  const B = new Float32Array((MAX + 1) * 4);
  const D = new Float32Array((MAX + 1) * 2);
  const R = new Float32Array(MAX * 4);
  const PAS_TEMPS = 1 / 60;

  function calculer() {
    B.fill(0);
    R.fill(0);
    for (let i = bateaux.length - 1; i >= 0; i--) {
      const b = bateaux[i];
      b.t += PAS_TEMPS / b.duree;
      if (b.t < 1) continue;
      bateaux.splice(i, 1);
      compteur!.textContent = String(++compte);
      calme = temps;
      if (!bateaux.length) etat!.textContent = TEXTES.compte;
    }
    bateaux.forEach((b, i) => {
      const { x, y, angle } = place(b);
      B.set([x / PAS, y / PAS, 0.36, 9], i * 4);
      D.set([Math.cos(angle), Math.sin(angle)], i * 2);
      R.set([x, y, angle, 1], i * 4);
    });
    const [dx, dy] = [(doigt.vx - doigt.x) * 0.45, (doigt.vy - doigt.y) * 0.45];
    const force = Math.hypot(dx, dy);
    if (doigt.suivi && force > 0.05) {
      doigt.x += dx;
      doigt.y += dy;
      B.set([doigt.x / PAS, doigt.y / PAS, Math.min(0.1 + force * 0.07, 0.4), 5.5], MAX * 4);
      D.set([dx / force, dy / force], MAX * 2);
    }
    gl!.uniform4fv(uo.B, B);
    gl!.uniform2fv(uo.D, D);
    gl!.bindTexture(gl!.TEXTURE_2D, textures[0]);
    gl!.framebufferTexture2D(gl!.FRAMEBUFFER, gl!.COLOR_ATTACHMENT0, gl!.TEXTURE_2D, textures[1], 0);
    gl!.drawArrays(gl!.TRIANGLES, 0, 3);
    textures.reverse();
    temps += PAS_TEMPS;
  }

  let avant = 0, reste = 0, demande = 0;
  function image(maintenant: number) {
    demande = requestAnimationFrame(image);
    reste = Math.min(reste + (maintenant - (avant || maintenant)) / 1000, 0.05);
    avant = maintenant;
    taille();
    if (temps >= prochain) {
      lancer();
      // deux visites rapprochées, puis un temps calme où l'on voit l'eau se refermer
      prochain = temps + (route % 2 ? 3.4 : 9.5);
    }
    if (!bateaux.length && compte && temps - calme > 4) etat!.textContent = TEXTES.rien;
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, cible);
    gl!.viewport(0, 0, nx, ny);
    gl!.useProgram(onde);
    gl!.uniform2f(uo.N, nx, ny);
    for (; reste >= PAS_TEMPS; reste -= PAS_TEMPS) calculer();
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, null);
    gl!.viewport(0, 0, toile!.width, toile!.height);
    gl!.useProgram(rendu);
    gl!.uniform2f(ur.S, l, h);
    gl!.uniform1f(ur.T, temps);
    gl!.uniform1f(ur.P, ppp);
    gl!.uniform4fv(ur.B, R);
    gl!.bindTexture(gl!.TEXTURE_2D, textures[0]);
    gl!.drawArrays(gl!.TRIANGLES, 0, 3);
  }

  let visible = false, arret = false;
  const regler = () => {
    cancelAnimationFrame(demande);
    avant = 0;
    if (visible && !arret) demande = requestAnimationFrame(image);
  };
  new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    regler();
  }).observe(toile);
  const arreter = (valeur: boolean) => {
    arret = valeur;
    pause.textContent = arret ? TEXTES.reprendre : TEXTES.pause;
    regler();
  };
  pause.addEventListener("click", () => arreter(!arret));
  figure.querySelector("[data-eau-visite]")?.addEventListener("click", () => {
    lancer();
    prochain = Math.max(prochain, temps + 8);
    if (arret) arreter(false);
  });
  toile.addEventListener("webglcontextlost", () => {
    visible = false;
    regler();
    toile.hidden = true;
    boutons.classList.add("invisible");
  });
  compteur.textContent = "0";
  etat.textContent = TEXTES.passe;
  toile.hidden = false;
  boutons.classList.remove("invisible");
}
