import { useState } from "react";
import { SunIcon, MoonIcon } from "./icons";

// Spec: on first visit the theme follows the device (set pre-paint in index.html);
// once the user picks one, that choice is remembered. Only a click is saved.
export default function ThemeToggle() {
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme || "dark");

  const next = theme === "dark" ? "light" : "dark";
  function flip() {
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem("fp-theme", next);
    } catch {
      /* ignore */
    }
    setTheme(next);
  }

  return (
    <button
      type="button"
      className="btn-ghost h-10 w-10 px-0"
      aria-label={`Switch to ${next} theme`}
      title={`Switch to ${next} theme`}
      onClick={flip}
    >
      {theme === "dark" ? <SunIcon /> : <MoonIcon />}
    </button>
  );
}
