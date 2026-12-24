/** @type {import('tailwindcss').Config} */
// Colours are CSS custom properties declared in src/index.css, taken verbatim from the
// PreSport spec ("Dizayn qaydaları"). Grey tones carry the UI; colour only where it
// means something: --live (live / wrong) and --good (correct).
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        bg: "rgb(var(--bg) / <alpha-value>)",
        surf: "rgb(var(--surf) / <alpha-value>)",
        up: "rgb(var(--up) / <alpha-value>)",
        line: "rgb(var(--line) / <alpha-value>)",
        ink: "rgb(var(--ink) / <alpha-value>)",
        mid: "rgb(var(--mid) / <alpha-value>)",
        dim: "rgb(var(--dim) / <alpha-value>)",
        live: "rgb(var(--live) / <alpha-value>)",
        good: "rgb(var(--good) / <alpha-value>)",
        // Legacy names still used by account/auth screens, mapped onto the spec palette.
        surface: "rgb(var(--surf) / <alpha-value>)",
        "surface-2": "rgb(var(--up) / <alpha-value>)",
        muted: "rgb(var(--mid) / <alpha-value>)",
        faint: "rgb(var(--dim) / <alpha-value>)",
        accent: "rgb(var(--ink) / <alpha-value>)",
        "accent-ink": "rgb(var(--bg) / <alpha-value>)",
        win: "rgb(var(--good) / <alpha-value>)",
        loss: "rgb(var(--live) / <alpha-value>)",
      },
      fontFamily: {
        sans: ["Archivo", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      borderRadius: {
        card: "12px",
      },
      maxWidth: {
        shell: "1200px",
      },
      screens: {
        // Spec breakpoints: layout changes at 560, 760 and 1080 px.
        s: "560px",
        m: "760px",
        l: "1080px",
      },
    },
  },
  plugins: [],
};
