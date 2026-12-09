// Barre de progression dorée en haut de l'écran : apparaît à l'instant même d'une action (envoi de données) et après
// un court délai pour les simples lectures, avance par paliers puis se referme en douceur. Aucune attente muette.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { subscribeActivity, getActivity } from "@/lib/activity";

export default function ActivityBar() {
  const { writes, reads } = useSyncExternalStore(subscribeActivity, getActivity, getActivity);
  const [phase, setPhase] = useState("idle"); // idle | run | done
  const [width, setWidth] = useState(0);
  const slowRead = useRef(false);
  const [, force] = useState(0);

  // Une lecture n'est montrée que si elle dure plus de 250 ms (évite le clignotement des actualisations)
  useEffect(() => {
    if (!reads) { slowRead.current = false; return undefined; }
    const t = window.setTimeout(() => { slowRead.current = true; force((n) => n + 1); }, 250);
    return () => window.clearTimeout(t);
  }, [reads]);

  const busy = writes > 0 || (reads > 0 && slowRead.current);

  useEffect(() => {
    if (busy) {
      setPhase("run"); setWidth((w) => (w > 0 && w < 100 ? w : 12));
      const t = window.setInterval(() => setWidth((w) => (w < 90 ? w + (90 - w) * 0.12 : w)), 120);
      return () => window.clearInterval(t);
    }
    if (phase === "run") {
      setWidth(100); setPhase("done");
      const t = window.setTimeout(() => { setPhase("idle"); setWidth(0); }, 380);
      return () => window.clearTimeout(t);
    }
    return undefined;
  }, [busy]);

  if (phase === "idle") return null;
  return (
    <div className="rv-activity" aria-hidden data-phase={phase}>
      <span style={{ width: `${width}%` }} />
    </div>
  );
}
