// Symbole REVONE : trois losanges concentriques (même tracé que l'écran « CONTENU MASQUÉ » du lecteur).
const PATH = "M50 7L93 50L50 93L7 50ZM50 19L81 50L50 81L19 50ZM50 31L69 50L50 69L31 50Z";

export function BrandSymbol({ size = 40, className = "", color = "var(--gold)", style }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" className={className} style={style} aria-hidden="true" focusable="false">
      <path fill={color} fillRule="evenodd" d={PATH} />
    </svg>
  );
}

// Version filaire, pour les grands motifs d'arrière-plan
export function BrandOutline({ className = "", style }) {
  return (
    <svg viewBox="0 0 100 100" className={className} style={style} aria-hidden="true" focusable="false">
      {[43, 31, 19].map((r) => (
        <path key={r} d={`M50 ${50 - r}L${50 + r} 50L50 ${50 + r}L${50 - r} 50Z`} fill="none" stroke="var(--gold)" strokeWidth="0.35" />
      ))}
    </svg>
  );
}

// Petite pastille ronde, utilisée comme puce graphique
export function Diamond({ size = 6, color = "var(--gold)", className = "" }) {
  return <span aria-hidden="true" className={`inline-block flex-shrink-0 rounded-full ${className}`} style={{ width: size, height: size, background: color }} />;
}
