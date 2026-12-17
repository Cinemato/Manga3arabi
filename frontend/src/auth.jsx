import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Navigate, useLocation } from 'react-router';
import { api, readSession, saveSession, setUnauthorizedHandler } from './api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(readSession);
  const [credits, setCredits] = useState(null);

  const signOut = useCallback(() => {
    saveSession(null);
    setSession(null);
    setCredits(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(signOut);
  }, [signOut]);

  const accept = useCallback((auth) => {
    const next = { token: auth.token, expiresAt: auth.expiresAt, user: auth.user };
    saveSession(next);
    setSession(next);
  }, []);

  const refreshCredits = useCallback(async () => {
    try {
      setCredits(await api.credits());
    } catch {
      // The meter simply stays as it was.
    }
  }, []);

  // Confirm the saved token once per load and pick up a renamed user.
  useEffect(() => {
    if (!session) return;
    api.me().then((user) => {
      setSession((current) => {
        if (!current) return current;
        const next = { ...current, user };
        saveSession(next);
        return next;
      });
    }).catch(() => {});
    refreshCredits();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.token]);

  const value = useMemo(() => ({
    user: session?.user ?? null,
    signedIn: Boolean(session),
    credits,
    setCredits,
    refreshCredits,
    async login(email, password) {
      accept(await api.login(email, password));
    },
    async register(email, password, displayName) {
      accept(await api.register(email, password, displayName));
    },
    signOut,
  }), [session, credits, refreshCredits, accept, signOut]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}

export function RequireAuth({ children }) {
  const { signedIn } = useAuth();
  const location = useLocation();
  if (!signedIn) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  }
  return children;
}

export function GuestOnly({ children }) {
  const { signedIn } = useAuth();
  if (signedIn) return <Navigate to="/translate" replace />;
  return children;
}
