import { Outlet, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/lib/AuthContext';
import { tr } from "@/i18n";

const DefaultFallback = () => (
  <div className="fixed inset-0 flex items-center justify-center" style={{ background: 'var(--bg-base)' }}>
    <div className="font-display text-[12px] uppercase tracking-[0.2em] animate-blink" style={{ color: 'var(--text-muted)' }}>{tr("VÉRIFICATION DE LA SESSION")}</div>
  </div>
);

export default function ProtectedRoute({ fallback = <DefaultFallback /> }) {
  const { isAuthenticated, isLoadingAuth, authChecked } = useAuth();
  const location = useLocation();
  if (isLoadingAuth || !authChecked) return fallback;
  if (!isAuthenticated) {
    // On mémorise la page demandée pour y revenir après la connexion
    return <Navigate to={`/login?redirect=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  }
  return <Outlet />;
}
