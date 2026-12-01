// Redirection post-connexion : n'accepte qu'un chemin interne (protège contre les « open redirects »).
// Rejette //evil.com, /\evil.com, les URL absolues et les schémas javascript:.
export function safePath(raw, fallback = '/dashboard') {
  if (!raw || typeof raw !== 'string') return fallback;
  try {
    const url = new URL(raw, window.location.origin);
    if (url.origin !== window.location.origin) return fallback;
    const path = url.pathname + url.search + url.hash;
    if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\')) return fallback;
    return path;
  } catch { return fallback; }
}

// ?redirect= (page protégée) ou ?next= (invitation) ou ?returnTo=
export function safeReturnTo(fallback = '/dashboard') {
  const p = new URLSearchParams(window.location.search);
  return safePath(p.get('redirect') || p.get('next') || p.get('returnTo'), fallback);
}
