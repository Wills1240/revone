// Grammaire de mouvement REVONE (alignée sur Hotelis) : courbes iOS et glissement des indicateurs d'onglets.
// Les transitions de pages et de sections sont dans components/revone/SlideTabs.jsx et RouteSlide.jsx.
// Le réglage système « réduire les animations » est respecté partout.
export const EASE_IOS = [0.32, 0.72, 0, 1];   // glissement des écrans et des pastilles
export const EASE_OUT = [0.22, 1, 0.36, 1];   // sorties douces

// Glissement des indicateurs d'onglets : 560 ms, courbe iOS (identique au plateau d'onglets)
export const TAB_SPRING = { duration: 0.56, ease: EASE_IOS };

// Sens de navigation entre deux pages selon l'ordre des onglets (1 = vers la droite, -1 = vers la gauche)
export function directionBetween(order, from, to) {
  const a = order.indexOf(from); const b = order.indexOf(to);
  if (a < 0 || b < 0) return 1;
  return b >= a ? 1 : -1;
}
