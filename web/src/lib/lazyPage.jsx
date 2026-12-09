import { lazy, useState } from "react";

// Comme React.lazy, avec préchargement : une page déjà téléchargée s'affiche immédiatement, sans écran d'attente.
export function lazyPage(load) {
  let Loaded = null;
  let pending = null;
  const preload = () => {
    pending ||= load().then((m) => { Loaded = m.default; return m; }).catch((e) => { pending = null; throw e; });
    return pending;
  };
  const Lazy = lazy(preload);
  function Page(props) {
    const [Component] = useState(() => Loaded || Lazy);
    return <Component {...props} />;
  }
  Page.preload = () => preload().catch(() => {});
  return Page;
}
