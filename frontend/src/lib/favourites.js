// Starred matches, kept on this device. Storage can be missing (private mode) — every
// access is guarded and the feature simply forgets instead of breaking the page.
import { useCallback, useEffect, useState } from "react";

const KEY = "ps-favourites";
const EVENT = "ps-favourites-change";

function read() {
  try {
    return new Set(JSON.parse(localStorage.getItem(KEY) || "[]"));
  } catch {
    return new Set();
  }
}

function write(set) {
  try {
    localStorage.setItem(KEY, JSON.stringify([...set]));
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new Event(EVENT));
}

export function useFavourites() {
  const [favs, setFavs] = useState(read);
  useEffect(() => {
    const sync = () => setFavs(read());
    window.addEventListener(EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  const toggle = useCallback((id) => {
    const next = read();
    if (next.has(id)) next.delete(id);
    else next.add(id);
    write(next);
  }, []);
  return { favs, toggle, isFav: (id) => favs.has(id) };
}
