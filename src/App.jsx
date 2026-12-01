import { lazy } from "react";
import RouteSlide from "@/components/revone/RouteSlide";
import BrandToaster from "@/components/revone/BrandToaster";
import { ConfirmHost } from "@/lib/confirmDialog";
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClientInstance } from '@/lib/query-client';
import { BrowserRouter as Router, Route, Routes, useLocation } from 'react-router-dom';
import { ThemeProvider } from "next-themes";
import { MotionConfig } from "framer-motion";
import { AuthProvider } from '@/lib/AuthContext';
import ProtectedRoute from '@/components/ProtectedRoute';
import ScrollToTop from './components/ScrollToTop';
import ErrorBoundary from "@/components/revone/ErrorBoundary";
import PageNotFound from './lib/PageNotFound';

// Chargement à la demande : chaque écran est un fichier séparé, téléchargé au premier affichage.
// Le lecteur sécurisé et l'accueil ne chargent ainsi jamais le code de l'espace connecté (et inversement).
const Landing = lazy(() => import('@/pages/Landing'));
const Login = lazy(() => import('@/pages/Login'));
const Register = lazy(() => import('@/pages/Register'));
const ForgotPassword = lazy(() => import('@/pages/ForgotPassword'));
const ResetPassword = lazy(() => import('@/pages/ResetPassword'));
const SecureViewer = lazy(() => import('@/pages/SecureViewer'));
const AcceptInvitation = lazy(() => import('@/pages/AcceptInvitation'));
const CGU = lazy(() => import('@/pages/CGU'));
const Privacy = lazy(() => import('@/pages/Privacy'));
const AuthenticatedLayout = lazy(() => import('@/components/revone/AuthenticatedLayout'));
const Dashboard = lazy(() => import('@/pages/Dashboard'));
const Files = lazy(() => import('@/pages/Files'));
const Alerts = lazy(() => import('@/pages/Alerts'));
const Notifications = lazy(() => import('@/pages/Notifications'));
const Requests = lazy(() => import('@/pages/Requests'));
const Reports = lazy(() => import('@/pages/Reports'));
const Forensic = lazy(() => import('@/pages/Forensic'));
const ProtectionHistory = lazy(() => import('@/pages/ProtectionHistory'));
const NetworkPage = lazy(() => import('@/pages/NetworkPage'));
const Settings = lazy(() => import('@/pages/Settings'));
const Admin = lazy(() => import('@/pages/Admin'));

function ScreenFallback() {
  return (
    <div className="fixed inset-0 flex items-center justify-center" style={{ background: "var(--bg-base)" }} role="status" aria-label="Chargement">
      <div className="rv-loader" aria-hidden><span /><span /><span /></div>
    </div>
  );
}

// Pages publiques : même transition que les onglets (sortie rapide, entrée glissée, sans chevauchement). L'espace
// connecté garde une clé fixe : sa mise en page persiste
// et gère elle-même les transitions entre ses onglets.
const APP_AREA = /^\/(dashboard|files|alerts|notifications|requests|reports|history|forensic|network|settings)(\/|$)/;
const PUBLIC_ORDER = ["/", "/login", "/register", "/forgot-password", "/reset-password", "/cgu", "/privacy", "app"];
const transitionKey = (p) => (APP_AREA.test(p) ? "app" : p);

function AppRoutes() {
  const location = useLocation();
  return (
    <ErrorBoundary fullScreen resetKey={location.pathname}>
      <RouteSlide routeKey={transitionKey(location.pathname)} order={PUBLIC_ORDER} fallback={<ScreenFallback />} content={
        <Routes location={location}>
          {/* ─── Routes publiques ─────────────────────── */}
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />

          {/* ─── Lecteur sécurisé (public) ────────────── */}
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
      } />
    </ErrorBoundary>
  );
}

function App() {
  return (
    <ThemeProvider attribute="class" defaultTheme="light" enableSystem storageKey="revone_theme" disableTransitionOnChange>
      <MotionConfig reducedMotion="user">
        <QueryClientProvider client={queryClientInstance}>
          <AuthProvider>
            <Router>
              <ScrollToTop />
              <AppRoutes />
            </Router>
            <BrandToaster />
            <ConfirmHost />
          </AuthProvider>
        </QueryClientProvider>
      </MotionConfig>
    </ThemeProvider>
  );
}

export default App;
