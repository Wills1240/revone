// Dépliant fluide : le contenu se déroule en glissant jusqu'à sa hauteur exacte, puis se replie de même.
// La hauteur est animée par la grille (0fr à 1fr) : aucune mesure, aucun saut, même si le contenu change de taille.
// Le contenu n'est monté qu'à l'ouverture et reste monté le temps du repli.
import { useEffect, useState } from "react";

const CLOSE_MS = 520;

export default function Collapse({ open, children, id, className = "", innerClassName = "" }) {
  const [render, setRender] = useState(open);
  useEffect(() => {
    if (open) { setRender(true); return undefined; }
    const t = window.setTimeout(() => setRender(false), CLOSE_MS);
    return () => window.clearTimeout(t);
  }, [open]);
  return (
    <div id={id} className={`rv-collapse ${open ? "is-open" : ""} ${className}`} aria-hidden={!open || undefined} inert={open ? undefined : ""}>
      <div className={`rv-collapse__inner ${innerClassName}`}>{render ? children : null}</div>
    </div>
  );
}
