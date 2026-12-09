// Petits outils de la salle de contrôle : horloge d'affichage et comptage animé des indicateurs.
import { useEffect, useRef, useState } from "react";
import { animate, useReducedMotion } from "framer-motion";
import { EASE_OUT } from "@/lib/motion";

// Horloge d'affichage : fait vieillir les durées relatives (« il y a 2 minutes ») et éteint la pulsation des points
// récents de la carte. Aucun appel réseau : les données sont rechargées uniquement par le flux temps réel.
export function useClock(stepMs = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => { if (!document.hidden) setNow(Date.now()); };
    const id = window.setInterval(tick, stepMs);
    document.addEventListener("visibilitychange", tick);
    return () => { window.clearInterval(id); document.removeEventListener("visibilitychange", tick); };
  }, [stepMs]);
  return now;
}

// Comptage progressif court (700 ms) de l'ancienne valeur vers la nouvelle ; immédiat si les animations sont réduites.
export function useCountUp(value, duration = 0.7) {
  const reduced = useReducedMotion();
  const target = Number(value) || 0;
  const [shown, setShown] = useState(reduced ? target : 0);
  const fromRef = useRef(reduced ? target : 0);
  useEffect(() => {
    if (reduced) { fromRef.current = target; setShown(target); return undefined; }
    const controls = animate(fromRef.current, target, {
      duration, ease: EASE_OUT,
      onUpdate: (v) => { fromRef.current = v; setShown(Math.round(v)); },
    });
    return () => controls.stop();
  }, [target, reduced, duration]);
  return shown;
}
