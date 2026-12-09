import React, { createContext, useState, useContext, useEffect, useCallback, useMemo } from 'react';
import { toast } from 'sonner';
import { db } from '@/api/client';
import { queryClientInstance } from '@/lib/query-client';
import { tr } from "@/i18n";
import { playLoginTransition } from "@/components/revone/LoginTransition";

const AuthContext = createContext(null);

// État d'authentification global. La session vit dans un cookie HttpOnly : on interroge simplement le serveur.
// Les routes publiques (accueil, lecteur sécurisé, etc.) ne sont jamais bloquées ; seule ProtectedRoute redirige.
export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);
  const [authChecked, setAuthChecked] = useState(false);
  const [authError, setAuthError] = useState(null);

  const checkUserAuth = useCallback(async () => {
    try {
      setIsLoadingAuth(true);
      const me = await db.auth.session();
      setUser(me); setAuthError(me ? null : { type: 'auth_required', message: tr("Non connecté") });
      return me;
    } catch (error) {
      setUser(null);
      setAuthError(error.status === 401 || error.status === 403 ? { type: 'auth_required', message: tr("Session expirée") } : { type: 'network', message: error.message });
      return null;
    } finally {
      setIsLoadingAuth(false); setAuthChecked(true);
    }
  }, []);

  useEffect(() => { checkUserAuth(); }, [checkUserAuth]);

  // Session expirée pendant l'utilisation : retour à la connexion, puis à la page en cours après reconnexion.
  useEffect(() => {
    const onExpired = () => {
      if (window.__revoneLoggingOut) return; // déconnexion voulue : la transition s'en charge
      setUser(null);
      queryClientInstance.clear();
      const here = window.location.pathname + window.location.search;
      if (!/^\/(login|register|v\/|invite\/|reset-password|forgot-password)/.test(window.location.pathname)) {
        toast.error(tr("Votre session a expiré. Reconnectez-vous pour continuer."), { id: 'session-expired' });
        window.history.replaceState(null, '', `/login?redirect=${encodeURIComponent(here)}`);
        window.dispatchEvent(new PopStateEvent('popstate'));
      }
    };
    window.addEventListener('revone:session-expired', onExpired);
    return () => window.removeEventListener('revone:session-expired', onExpired);
  }, []);

  const logout = useCallback((shouldRedirect = true) => {
    if (!shouldRedirect) {
      setUser(null);
      queryClientInstance.clear();
      return db.auth.logout(undefined);
    }
    // Déconnexion avec transition : la session est fermée sous le voile, puis retour à l'accueil sans rechargement
    const name = String(user?.first_name || user?.full_name || '').trim().split(/\s+/)[0];
    playLoginTransition({
      kind: 'logout', name,
      run: async () => {
        window.__revoneLoggingOut = true;
        await db.auth.logout(undefined);
        window.history.pushState(null, '', '/');
        window.dispatchEvent(new PopStateEvent('popstate'));
        await new Promise((r) => setTimeout(r, 650)); // la page quittée a fini sa sortie : plus aucune garde de route ne se déclenche
        setUser(null);
        queryClientInstance.clear();
        window.setTimeout(() => { window.__revoneLoggingOut = false; }, 1500);
      },
    });
    return undefined;
  }, [user]);

  const navigateToLogin = useCallback(() => db.auth.redirectToLogin(window.location.pathname + window.location.search), []);

  const value = useMemo(() => ({
    user, setUser, isAuthenticated: !!user, isLoadingAuth, isLoadingPublicSettings: false, authError, authChecked,
    logout, navigateToLogin, checkUserAuth, checkAppState: checkUserAuth,
  }), [user, isLoadingAuth, authError, authChecked, logout, navigateToLogin, checkUserAuth]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
