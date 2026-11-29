/** @type {import('tailwindcss').Config} */
const c = (nom) => `hsl(var(--${nom}) / <alpha-value>)`;

export default {
  content: ["./index.html", "./dashboard/src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        // Polices du système : aucune requête réseau.
        display: ["ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"],
        body: ["ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"],
      },
      colors: {
        background: c("background"),
        foreground: c("foreground"),
        card: c("card"),
        primary: { DEFAULT: c("primary"), foreground: c("primary-foreground") },
        secondary: c("secondary"),
        muted: { foreground: c("muted-foreground") },
        accent: { DEFAULT: c("accent"), foreground: c("accent-foreground") },
        destructive: c("destructive"),
        border: c("border"),
        "border-strong": c("border-strong"),
        input: c("input"),
        ring: c("ring"),
      },
    },
  },
};
