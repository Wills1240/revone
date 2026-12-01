// Temps réel : une connexion SSE unique par onglet (/api/stream). Les écrans s'abonnent aux entités qui les
// concernent et se rechargent à la seconde où un événement arrive ; à défaut (connexion perdue), un rafraîchissement
// de secours périodique prend le relais. Aucun sondage tant que le flux est actif.
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { queryClientInstance } from '@/lib/query-client';

const listeners = new Set();
const statusListeners = new Set();
let source = null;
let status = 'idle'; // idle | connecting | live | offline
let retryTimer = null;
let retryDelay = 2000;

function setStatus(s) {
  if (status === s) return;
  status = s;
  for (const l of statusListeners) l();
}

function connect() {
  if (source || typeof EventSource === 'undefined') return;
  setStatus('connecting');
  source = new EventSource('/api/stream', { withCredentials: true });
  source.addEventListener('ready', () => { retryDelay = 2000; setStatus('live'); });
  source.addEventListener('change', (e) => {
    let data;
    try { data = JSON.parse(e.data); } catch { return; }
    queryClientInstance.invalidateQueries({ predicate: (q) => (q.meta?.entities || []).includes(data.entity) });
    for (const l of listeners) { try { l(data); } catch { /* un abonné défaillant n'interrompt pas les autres */ } }
  });
  source.onerror = () => {
    // Le navigateur se reconnecte seul tant que le flux est ouvert ; s'il est fermé (session expirée, serveur
    // redémarré), on retente avec un délai croissant.
    if (source && source.readyState === EventSource.CLOSED) {
      source.close(); source = null; setStatus('offline');
      clearTimeout(retryTimer);
      retryTimer = setTimeout(connect, retryDelay);
      retryDelay = Math.min(retryDelay * 2, 60_000);
    } else setStatus('connecting');
  };
}

export function startRealtime() { connect(); }
export function stopRealtime() {
  clearTimeout(retryTimer);
  if (source) { source.close(); source = null; }
  setStatus('idle');
}
export function onRealtime(fn) { listeners.add(fn); return () => listeners.delete(fn); }

const subscribeStatus = (fn) => { statusListeners.add(fn); return () => statusListeners.delete(fn); };
export const useRealtimeStatus = () => useSyncExternalStore(subscribeStatus, () => status, () => 'idle');

// Recharge une page quand une entité suivie change (regroupé sur 350 ms), au retour sur l'onglet,
// et toutes les « fallbackMs » si le flux temps réel n'est pas disponible.
export function useLiveRefresh(load, entities, { fallbackMs = 60_000, enabled = true } = {}) {
  const loadRef = useRef(load);
  loadRef.current = load;
  const key = (entities || []).join(',');
  useEffect(() => {
    if (!enabled) return undefined;
    const watched = new Set(key.split(',').filter(Boolean));
    let timer = null;
    let hiddenSince = 0;
    const trigger = () => { clearTimeout(timer); timer = setTimeout(() => { if (!document.hidden) loadRef.current?.(true); }, 350); };
    const off = onRealtime((d) => { if (!watched.size || watched.has(d.entity)) trigger(); });
    const onVisibility = () => {
      if (document.hidden) { hiddenSince = Date.now(); return; }
      if (hiddenSince && Date.now() - hiddenSince > 15_000) trigger();
      hiddenSince = 0;
    };
    document.addEventListener('visibilitychange', onVisibility);
    const fallback = setInterval(() => { if (status !== 'live' && !document.hidden) loadRef.current?.(true); }, fallbackMs);
    return () => { off(); clearTimeout(timer); clearInterval(fallback); document.removeEventListener('visibilitychange', onVisibility); };
  }, [key, fallbackMs, enabled]);
}
