// État de chargement d'une page de liste, à brancher sur useLiveRefresh(load, [entités]) :
//  - load()      : premier chargement ou nouvel essai (squelette, puis état d'erreur en cas d'échec) ;
//  - load(true)  : actualisation silencieuse, sans squelette. Un échec conserve les données affichées et remonte
//                  dans « staleError » (bandeau « actualisation impossible ») ; aucune erreur n'est avalée.
// Seule la réponse de la requête la plus récente est retenue (pas de données anciennes écrasant des plus récentes).
import { useCallback, useRef, useState } from "react";

export function useLoader(fetcher, { initial } = {}) {
  const [state, setState] = useState({ data: initial, loading: true, error: null, staleError: null });
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;
  const seq = useRef(0);
  const loaded = useRef(false);

  const load = useCallback(async (silent = false) => {
    const id = ++seq.current;
    if (!silent) setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await fetcherRef.current();
      if (id !== seq.current) return;
      loaded.current = true;
      setState({ data, loading: false, error: null, staleError: null });
    } catch (err) {
      if (id !== seq.current) return;
      if (silent && loaded.current) setState((s) => ({ ...s, loading: false, staleError: err }));
      else setState((s) => ({ ...s, loading: false, error: err }));
    }
  }, []);

  // Mise à jour locale immédiate (après une action réussie), sans attendre le prochain rechargement
  const setData = useCallback((updater) => {
    setState((s) => ({ ...s, data: typeof updater === "function" ? updater(s.data) : updater }));
  }, []);

  return { ...state, load, setData };
}
