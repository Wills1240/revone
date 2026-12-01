import React, { createContext, useState, useContext, useEffect, useCallback } from 'react';
import { db, getToken } from '@/api/client';

const AuthContext = createContext(null);

// État d'authentification global. Les routes publiques (accueil, lecteur sécurisé…) ne sont jamais bloquées :
// seule ProtectedRoute redirige vers /login quand il n'y a pas de session.
export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);
  const [authChecked, setAuthChecked] = useState(false);
  const [authError, setAuthError] = useState(null);

  const checkUserAuth = useCallback(async () => {
    if (!getToken()) {
      setUser(null); setIsAuthenticated(false); setIsLoadingAuth(false); setAuthChecked(true);
      return null;
    }
    try {
      setIsLoadingAuth(true);
      const me = await db.auth.me();
      setUser(me); setIsAuthenticated(true); setAuthError(null);
      return me;
    } catch (error) {
      setUser(null); setIsAuthenticated(false);
      if (error.status === 401 || error.status === 403) setAuthError({ type: 'auth_required', message: 'Session expirée' });
      else setAuthError({ type: 'network', message: error.message });
      return null;
    } finally {
      setIsLoadingAuth(false); setAuthChecked(true);
    }
  }, []);

  useEffect(() => { checkUserAuth(); }, [checkUserAuth]);

  const logout = useCallback((shouldRedirect = true) => {
    setUser(null); setIsAuthenticated(false);
    return db.auth.logout(shouldRedirect ? '/' : undefined);
  }, []);

  const navigateToLogin = useCallback(() => db.auth.redirectToLogin(window.location.pathname + window.location.search), []);

  return (
    <AuthContext.Provider value={{ user, isAuthenticated, isLoadingAuth, isLoadingPublicSettings: false, authError, authChecked, logout, navigateToLogin, checkUserAuth, checkAppState: checkUserAuth }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
