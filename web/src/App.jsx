import { useEffect } from "react";
import { lazyPage } from "@/lib/lazyPage";
import LanguageSwitcher from "@/components/revone/LanguageSwitcher";
import ActivityBar from "@/components/revone/ActivityBar";
import LoginTransitionHost from "@/components/revone/LoginTransition";
import ToTop from "@/components/revone/ToTop";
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
import PageNotFound from '@/initial/PageNotFound';
import "@/initial/initial.css";
import { tr } from "@/i18n";

// Chargement à la demande : chaque écran est un fichier séparé, téléchargé au premier affichage.
// Le lecteur sécurisé et l'accueil ne chargent ainsi jamais le code de l'espace connecté (et inversement).
const Landing = lazyPage(() => import('@/initial/Landing'));
const Login = lazyPage(() => import('@/initial/Login'));
const Register = lazyPage(() => import('@/initial/Register'));
const ForgotPassword = lazyPage(() => import('@/initial/ForgotPassword'));
const ResetPassword = lazyPage(() => import('@/initial/ResetPassword'));
const SecureViewer = lazyPage(() => import('@/pages/SecureViewer'));
const AcceptInvitation = lazyPage(() => import('@/pages/AcceptInvitation'));
const CGU = lazyPage(() => import('@/pages/CGU'));
const Privacy = lazyPage(() => import('@/pages/Privacy'));
const AuthenticatedLayout = lazyPage(() => import('@/components/revone/AuthenticatedLayout'));
const Dashboard = lazyPage(() => import('@/pages/Dashboard'));
const Files = lazyPage(() => import('@/pages/Files'));
const Alerts = lazyPage(() => import('@/pages/Alerts'));
const Notifications = lazyPage(() => import('@/pages/Notifications'));
const Requests = lazyPage(() => import('@/pages/Requests'));
const Reports = lazyPage(() => import('@/pages/Reports'));
const Forensic = lazyPage(() => import('@/pages/Forensic'));
const ProtectionHistory = lazyPage(() => import('@/pages/ProtectionHistory'));
const NetworkPage = lazyPage(() => import('@/pages/NetworkPage'));
const Settings = lazyPage(() => import('@/pages/Settings'));
const Admin = lazyPage(() => import('@/pages/Admin'));

// Pages hors de l'espace connecté : apparence de la version 1.0.0
const initial = (page) => <div className="rv-initial">{page}</div>;

// Préchargement : au survol d'un lien, puis le reste pendant les temps morts du navigateur
const BY_PATH = {
  "/": [Landing], "/login": [Login], "/register": [Register], "/forgot-password": [ForgotPassword], "/cgu": [CGU], "/privacy": [Privacy],
};
const APP_PAGES = [AuthenticatedLayout, Dashboard, Files, Alerts, Notifications, Requests, Reports, Forensic, ProtectionHistory, NetworkPage, Settings];

function Preloader() {
  const { pathname } = useLocation();
  const inApp = APP_AREA.test(pathname);
  useEffect(() => {
    const onIntent = (e) => {
      const href = e.target.closest?.("a[href^='/']")?.getAttribute("href")?.split(/[?#]/)[0];
      BY_PATH[href]?.forEach((p) => p.preload());
    };
    document.addEventListener("pointerover", onIntent, { passive: true });
    document.addEventListener("focusin", onIntent);
    return () => { document.removeEventListener("pointerover", onIntent); document.removeEventListener("focusin", onIntent); };
  }, []);
  useEffect(() => {
    if (pathname.startsWith("/v/")) return undefined; // le lecteur sécurisé ne charge rien d'autre
    const queue = [...(inApp ? APP_PAGES : [Landing, Login, Register, ForgotPassword, AuthenticatedLayout, Dashboard])];
    const idle = window.requestIdleCallback || ((fn) => window.setTimeout(fn, 300));
    let stopped = false;
    const next = () => { if (!stopped && queue.length) queue.shift().preload().then(() => idle(next)); };
    const t = window.setTimeout(() => idle(next), 900);
    return () => { stopped = true; window.clearTimeout(t); };
  }, [inApp, pathname]);
  return null;
}

// Pages publiques (hors accueil, qui a son propre en-tête, et lecteur, qui a son propre cadre) : choix de la langue en haut à droite
function PublicLanguage() {
  const { pathname } = useLocation();
  if (pathname === "/" || pathname.startsWith("/v/") || APP_AREA.test(pathname) || pathname.startsWith("/admin")) return null;
  return <div className="fixed top-4 end-4 z-40"><LanguageSwitcher className="rv-lang--corner" id="language-public" /></div>;
}

function ScreenFallback() {
  return (
    <div className="fixed inset-0 flex items-center justify-center" style={{ background: "var(--bg-base)" }} role="status" aria-label={tr("Chargement")}>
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
          {/* Routes publiques */}
          <Route path="/" element={initial(<Landing />)} />
          <Route path="/login" element={initial(<Login />)} />
          <Route path="/register" element={initial(<Register />)} />
          <Route path="/forgot-password" element={initial(<ForgotPassword />)} />
          <Route path="/reset-password" element={initial(<ResetPassword />)} />

          {/* Lecteur sécurisé (public) */}
          <Route path="/v/:token" element={<SecureViewer />} />
          <Route path="/invite/:token" element={initial(<AcceptInvitation />)} />
          <Route path="/cgu" element={initial(<CGU />)} />
          <Route path="/privacy" element={initial(<Privacy />)} />

          {/* Routes authentifiées */}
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

          <Route path="*" element={initial(<PageNotFound />)} />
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
            <Preloader />
            <ActivityBar />
            <LoginTransitionHost />
            <PublicLanguage />
            <ToTop />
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
