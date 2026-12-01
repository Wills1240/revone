// Garde une fenêtre montée le temps de son repli (450 ms) après sa fermeture.
// const [shown, open] = usePresence(target) : « shown » reste la dernière valeur non vide pendant le repli,
// « open » passe à false dès que la valeur source est vidée.
import { useEffect, useState } from "react";

export const CLOSE_MS = 450;

export function usePresence(value, ms = CLOSE_MS) {
  const [kept, setKept] = useState(value);
  if (value && value !== kept) setKept(value);
  useEffect(() => {
    if (value) return undefined;
    const t = window.setTimeout(() => setKept(null), ms);
    return () => window.clearTimeout(t);
  }, [value, ms]);
  return [value || kept || null, !!value];
}
