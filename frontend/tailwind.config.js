/** @type {import('tailwindcss').Config} */
// Colors are driven by CSS custom properties declared in src/index.css (Hallmark Floor
// rule 1: every colour goes through a token). Tailwind utilities reference those tokens
// so light/dark switch by swapping variables, not by duplicating class sets.
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        bg: "rgb(var(--bg) / <alpha-value>)",
        surface: "rgb(var(--surface) / <alpha-value>)",
        "surface-2": "rgb(var(--surface-2) / <alpha-value>)",
        line: "rgb(var(--line) / <alpha-value>)",
        ink: "rgb(var(--ink) / <alpha-value>)",
        muted: "rgb(var(--muted) / <alpha-value>)",
        faint: "rgb(var(--faint) / <alpha-value>)",
        accent: "rgb(var(--accent) / <alpha-value>)",
        "accent-ink": "rgb(var(--accent-ink) / <alpha-value>)",
        home: "rgb(var(--home) / <alpha-value>)",
        draw: "rgb(var(--draw) / <alpha-value>)",
        away: "rgb(var(--away) / <alpha-value>)",
        win: "rgb(var(--win) / <alpha-value>)",
        loss: "rgb(var(--loss) / <alpha-value>)",
      },
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["\"JetBrains Mono\"", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      borderRadius: {
        card: "14px",
      },
      maxWidth: {
        shell: "1180px",
      },
    },
  },
  plugins: [],
};
