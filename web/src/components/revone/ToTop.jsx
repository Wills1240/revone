import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { ArrowUp } from "lucide-react";
import { glideToTop } from "@/lib/glideScroll";
import { tr } from "@/i18n";

const SHOW_AFTER = 500;
const APP = /^\/(dashboard|files|alerts|notifications|requests|reports|history|forensic|network|settings|admin)(\/|$)/;

// Retour en haut de page : apparaît après un écran de défilement, l'anneau indique la progression
export default function ToTop() {
  const { pathname } = useLocation();
  const [visible, setVisible] = useState(false);
  const ring = useRef(null);

  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setVisible(window.scrollY > SHOW_AFTER);
      if (ring.current) ring.current.style.strokeDashoffset = String(100 - Math.min(1, max > 0 ? window.scrollY / max : 0) * 100);
    };
    const schedule = () => { raf ||= requestAnimationFrame(update); };
    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => { window.removeEventListener("scroll", schedule); window.removeEventListener("resize", schedule); cancelAnimationFrame(raf); };
  }, [pathname]);

  if (pathname.startsWith("/v/")) return null;
  return (
    <button type="button" onClick={glideToTop} aria-label={tr("Revenir en haut de la page")} title={tr("Haut de page")}
      tabIndex={visible ? 0 : -1} aria-hidden={!visible} data-visible={visible || undefined} data-app={APP.test(pathname) || undefined} className="rv-totop">
      <svg viewBox="0 0 36 36" aria-hidden="true" className="rv-totop__ring">
        <circle ref={ring} cx="18" cy="18" r="16.5" pathLength="100" />
      </svg>
      <ArrowUp size={18} aria-hidden />
    </button>
  );
}
