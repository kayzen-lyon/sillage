/** @type {import('tailwindcss').Config} */
const c = (nom) => `hsl(var(--${nom}) / <alpha-value>)`;

// Jetons repris de Nexus by KAYZEN (marine, Outfit, Plus Jakarta Sans), sans terracotta.
export default {
  content: ["./web/**/*.html", "./web/**/*.ts", "./dashboard/src/**/*.{ts,tsx}"],
  darkMode: "class",
  theme: {
    container: { center: true, padding: { DEFAULT: "1rem", sm: "1.5rem", lg: "2rem" }, screens: { "2xl": "1280px" } },
    extend: {
      fontFamily: {
        heading: ["Outfit", "system-ui", "sans-serif"],
        body: ["'Plus Jakarta Sans'", "system-ui", "sans-serif"],
        mono: ["ui-monospace", "SFMono-Regular", "Consolas", "monospace"],
      },
      colors: {
        background: c("background"),
        foreground: c("foreground"),
        sunken: c("surface-sunken"),
        card: { DEFAULT: c("card"), foreground: c("card-foreground") },
        primary: { DEFAULT: c("primary"), foreground: c("primary-foreground"), soft: c("primary-soft") },
        secondary: { DEFAULT: c("secondary"), foreground: c("secondary-foreground") },
        muted: { DEFAULT: c("muted"), foreground: c("muted-foreground") },
        accent: { DEFAULT: c("accent"), foreground: c("accent-foreground") },
        navy: c("navy"),
        "navy-deep": c("navy-deep"),
        gold: c("gold-bright"),
        success: c("kayzen-green"),
        attention: c("attention"),
        destructive: { DEFAULT: c("destructive"), foreground: c("destructive-foreground") },
        border: c("border"),
        "border-strong": c("border-strong"),
        input: c("input"),
        ring: c("ring"),
        serie: c("serie"),
        "serie-2": c("serie-2"),
      },
      borderRadius: { lg: "var(--radius)", md: "calc(var(--radius) - 2px)", sm: "calc(var(--radius) - 4px)" },
      boxShadow: {
        e1: "0 1px 2px hsl(214 40% 20% / 0.06)",
        e2: "0 2px 8px -2px hsl(214 40% 20% / 0.10), 0 1px 2px hsl(214 40% 20% / 0.06)",
        e3: "0 12px 32px -8px hsl(214 40% 20% / 0.18), 0 2px 6px hsl(214 40% 20% / 0.08)",
      },
      zIndex: { dropdown: "30", sticky: "40", header: "50", overlay: "60", modal: "70", toast: "80" },
      keyframes: {
        "slide-down": { from: { opacity: "0", transform: "translateY(-4px)" }, to: { opacity: "1", transform: "none" } },
        pulse2: { "0%,100%": { opacity: "1" }, "50%": { opacity: ".35" } },
      },
      animation: { "slide-down": "slide-down 180ms cubic-bezier(.22,1,.36,1)", pulse2: "pulse2 2s ease-in-out infinite" },
    },
  },
};
