import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { AdminProfile, fetchAuthMe, loginAdmin, logoutAdmin } from '../lib/api';

interface AuthContextValue {
  token: string | null;
  admin: AdminProfile | null;
  loading: boolean;
  authError: string | null;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const TOKEN_STORAGE_KEY = 'campus_library_token';

function readStoredToken(): string | null {
  try {
    return sessionStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStoredToken(value: string | null): void {
  try {
    if (value) {
      sessionStorage.setItem(TOKEN_STORAGE_KEY, value);
    } else {
      sessionStorage.removeItem(TOKEN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage unavailability (e.g., restricted browser modes)
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(() => readStoredToken());
  const [admin, setAdmin] = useState<AdminProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    const initialToken = readStoredToken();
    fetchAuthMe(initialToken)
      .then(({ admin: profile }) => {
        if (!mounted) return;
        setAdmin(profile);
        setAuthError(null);
      })
      .catch(() => {
        if (!mounted) return;
        writeStoredToken(null);
        setAdmin(null);
        setToken(null);
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, []);

  const signIn = useCallback(
    async (email: string, password: string): Promise<{ error: string | null }> => {
      setAuthError(null);
      try {
        const res = await loginAdmin(email, password);
        writeStoredToken(res.token);
        setToken(res.token);
        setAdmin(res.admin);
        return { error: null };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to sign in.';
        setAuthError(msg);
        writeStoredToken(null);
        setToken(null);
        setAdmin(null);
        return { error: msg };
      }
    },
    [],
  );

  const signOut = useCallback(async () => {
    try {
      await logoutAdmin();
    } finally {
      writeStoredToken(null);
      setToken(null);
      setAdmin(null);
    }
  }, []);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  return (
    <AuthContext.Provider
      value={{
        token,
        admin,
        loading,
        authError,
        signIn,
        signOut,
        clearAuthError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
