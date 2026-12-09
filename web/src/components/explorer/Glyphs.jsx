import { useId } from "react";
import { FOLDER_COLORS, EASE, extOf, kindOf, kindColor } from "./explorerUtils";

// Dossier dessiné : face arrière, feuilles visibles quand il contient quelque chose, face avant qui s'entrouvre.
export function FolderGlyph({ color = "gold", open = false, full = false, size = 64, shared = false }) {
  const uid = useId().replace(/:/g, "");
  const [front, back, shine] = FOLDER_COLORS[color] || FOLDER_COLORS.gold;
  const ease = `${0.5}s cubic-bezier(${EASE.join(",")})`;
  return (
    <svg width={size} height={size * 0.875} viewBox="0 0 64 56" fill="none" aria-hidden focusable="false" style={{ display: "block", overflow: "visible" }}>
      <defs>
        <linearGradient id={`f${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={shine} />
          <stop offset="0.18" stopColor={front} />
          <stop offset="1" stopColor={back} />
        </linearGradient>
        <linearGradient id={`b${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={back} />
          <stop offset="1" stopColor={back} stopOpacity="0.82" />
        </linearGradient>
      </defs>
      <path d="M4 9a4 4 0 0 1 4-4h14.5a4 4 0 0 1 2.9 1.2L29 10h27a4 4 0 0 1 4 4v33a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z" fill={`url(#b${uid})`} />
      {full && (
        <g style={{ transform: open ? "translateY(-4px)" : "translateY(0)", transition: `transform ${ease}` }}>
          <rect x="11" y="13" width="42" height="26" rx="3" fill="#fff" opacity="0.92" />
          <rect x="15" y="18" width="24" height="2.4" rx="1.2" fill="#c9ced6" />
          <rect x="15" y="23" width="30" height="2.4" rx="1.2" fill="#dde1e7" />
        </g>
      )}
      <g style={{ transformOrigin: "32px 52px", transform: open ? "perspective(120px) rotateX(-14deg)" : "none", transition: `transform ${ease}` }}>
        <path d="M4 22a4 4 0 0 1 4-4h48a4 4 0 0 1 4 4v25a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z" fill={`url(#f${uid})`} />
        <path d="M5 22.5a3.5 3.5 0 0 1 3.5-3.5h47a3.5 3.5 0 0 1 3.5 3.5" stroke="#fff" strokeOpacity="0.55" strokeWidth="1" fill="none" />
        {shared && (
          <g transform="translate(44 30)" opacity="0.95">
            <circle cx="7" cy="7" r="7" fill="#fff" opacity="0.9" />
            <circle cx="5.2" cy="5.6" r="1.8" fill={back} />
            <circle cx="9.4" cy="6.2" r="1.5" fill={back} opacity="0.7" />
            <path d="M2.4 11c.4-2 1.5-2.8 2.9-2.8s2.5.8 2.9 2.8z" fill={back} />
          </g>
        )}
      </g>
    </svg>
  );
}

// Page dessinée : coin plié et pastille d'extension colorée selon le type du document.
export function FileGlyph({ file, size = 56 }) {
  const kind = kindOf(file);
  const color = kindColor(kind);
  const ext = (extOf(file.display_name) || kind).toUpperCase().slice(0, 4);
  return (
    <svg width={size * 0.8} height={size} viewBox="0 0 48 60" fill="none" aria-hidden focusable="false" style={{ display: "block", overflow: "visible" }}>
      <path d="M6 4a4 4 0 0 1 4-4h20l12 12v44a4 4 0 0 1-4 4H10a4 4 0 0 1-4-4z" fill="var(--bg-card)" stroke="var(--border-strong)" strokeWidth="1" />
      <path d="M30 0v8a4 4 0 0 0 4 4h8z" fill={color} opacity="0.22" />
      {kind === "image" ? (
        <g opacity="0.9">
          <circle cx="19" cy="24" r="3" fill={color} />
          <path d="M10 42l9-11 6 7 4-4 9 8z" fill={color} opacity="0.85" />
        </g>
      ) : (
        <g fill={color} opacity="0.28">
          <rect x="12" y="20" width="24" height="2.6" rx="1.3" />
          <rect x="12" y="26" width="20" height="2.6" rx="1.3" />
          <rect x="12" y="32" width="23" height="2.6" rx="1.3" />
        </g>
      )}
      <rect x="9" y="42" width="30" height="12" rx="3.5" fill={color} />
      <text x="24" y="50.6" textAnchor="middle" fontSize="8" fontWeight="700" fill="#fff" fontFamily="var(--font-display), sans-serif" letterSpacing="0.6">{ext}</text>
    </svg>
  );
}
