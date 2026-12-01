// Changement de page avec la transition des onglets (grammaire Hotelis) : la page quittée s'efface en 220 ms en
// glissant à l'opposé, la nouvelle glisse depuis le côté de son onglet juste après. Mouvement purement horizontal.
// Le contenu de la page quittée est conservé tel quel le temps de sa sortie, puis retiré.
import { Suspense, useEffect, useRef, useState } from "react";
import { SlidePanel } from "./SlideTabs";
import { directionBetween } from "@/lib/motion";

const LEAVE_MS = 300;

export default function RouteSlide({ routeKey, content, order = [], fallback = null, className = "" }) {
  const snapshots = useRef(new Map());
  snapshots.current.set(routeKey, content); // dernier rendu de chaque page, pour l'animer pendant sa sortie
  const [shown, setShown] = useState({ value: routeKey, leaving: null, dir: 1 });
  if (shown.value !== routeKey) {
    setShown({ value: routeKey, leaving: shown.value, dir: directionBetween(order, shown.value, routeKey) });
  }
  useEffect(() => {
    if (!shown.leaving) return undefined;
    const leavingKey = shown.leaving;
    const t = window.setTimeout(() => {
      setShown((s) => (s.leaving === leavingKey ? { ...s, leaving: null } : s));
      if (leavingKey !== routeKey) snapshots.current.delete(leavingKey);
    }, LEAVE_MS);
    return () => window.clearTimeout(t);
  }, [shown.leaving, routeKey]);

  const keys = [shown.leaving, shown.value].filter((k, i, a) => k !== null && a.indexOf(k) === i);
  return (
    <div className={`rv-stage ${className}`}>
      {keys.map((key) => (
        <SlidePanel key={key} leaving={key === shown.leaving && key !== shown.value} dir={shown.dir} animateIn={shown.leaving !== null}>
          <Suspense fallback={fallback}>{key === routeKey ? content : snapshots.current.get(key)}</Suspense>
        </SlidePanel>
      ))}
    </div>
  );
}
