// Garde-fou : la balise minifiée doit peser 2 048 octets au plus une fois compressée (gzip).
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

const LIMITE = 2048;
for (const fichier of ["dist/s.js", "dist/v.js", "dist/c.js"]) {
  const octets = gzipSync(readFileSync(fichier)).length;
  console.log(`${fichier} : ${octets} octets en gzip (limite ${LIMITE}).`);
  if (octets > LIMITE) {
    console.error(`${fichier} dépasse la limite de poids.`);
    process.exit(1);
  }
}
