import BrandToaster from "@/components/revone/BrandToaster"
import { ConfirmHost } from "@/lib/confirmDialog"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { BrowserRouter as Router, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import ProtectedRoute from '@/components/ProtectedRoute';
import ScrollToTop from './components/ScrollToTop';

// Pages publiques
import Landing from '@/pages/Landing';
import Login from '@/pages/Login';
import Register from '@/pages/Register';
import ForgotPassword from '@/pages/ForgotPassword';
import ResetPassword from '@/pages/ResetPassword';
import SecureViewer from '@/pages/SecureViewer';
import AcceptInvitation from '@/pages/AcceptInvitation';
import CGU from '@/pages/CGU';
import Privacy from '@/pages/Privacy';

// Pages authentifiées
import Dashboard from '@/pages/Dashboard';
import Files from '@/pages/Files';
import Alerts from '@/pages/Alerts';
import Notifications from '@/pages/Notifications';
import Requests from '@/pages/Requests';
import Reports from '@/pages/Reports';
import Forensic from '@/pages/Forensic';
import ProtectionHistory from '@/pages/ProtectionHistory';
import NetworkPage from '@/pages/NetworkPage';
import Settings from '@/pages/Settings';
import Admin from '@/pages/Admin';

// Layout
import AuthenticatedLayout from '@/components/revone/AuthenticatedLayout';
import PageNotFound from './lib/PageNotFound';

const AuthenticatedApp = () => {
  const { isLoadingAuth, isLoadingPublicSettings } = useAuth();

  // Ne bloque jamais l'affichage des pages publiques (lecteur sécurisé, accueil…) pendant la vérification de session
  const isPublic = /^\/($|v\/|invite\/|login|register|forgot-password|reset-password|cgu|privacy)/.test(window.location.pathname);
  if (!isPublic && (isLoadingPublicSettings || isLoadingAuth)) {
    return (
      <div className="fixed inset-0 flex items-center justify-center" style={{ background: "var(--bg-base)" }}>
        <div className="font-display text-[12px] uppercase tracking-[0.2em] animate-blink" style={{ color: "var(--text-muted)" }}>
          ◈ CHARGEMENT DE L'ESPACE...
        </div>
      </div>
    );
  }

  return (
    <Routes>
      {/* ─── Routes publiques ─────────────────────── */}
      <Route path="/" element={<Landing />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />

      {/* ─── Viewer sécurisé (public) ─────────────── */}
      <Route path="/v/:token" element={<SecureViewer />} />
      <Route path="/invite/:token" element={<AcceptInvitation />} />
      <Route path="/cgu" element={<CGU />} />
      <Route path="/privacy" element={<Privacy />} />

      {/* ─── Routes authentifiées ─────────────────── */}
      <Route element={<ProtectedRoute />}>
        <Route path="/admin" element={<Admin />} />
        <Route element={<AuthenticatedLayout />}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/files" element={<Files />} />
          <Route path="/alerts" element={<Alerts />} />
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/requests" element={<Requests />} />
          <Route path="/reports" element={<Reports />} />
          <Route path="/history" element={<ProtectionHistory />} />
          <Route path="/forensic" element={<Forensic />} />
          <Route path="/network" element={<NetworkPage />} />
          <Route path="/settings" element={<Settings />} />
        </Route>
      </Route>

      <Route path="*" element={<PageNotFound />} />
    </Routes>
  );
};

function App() {
  return (
    <AuthProvider>
      <QueryClientProvider client={queryClientInstance}>
        <Router>
          <ScrollToTop />
          <AuthenticatedApp />
        </Router>
        <BrandToaster />
        <ConfirmHost />
      </QueryClientProvider>
    </AuthProvider>
  )
}

export default App