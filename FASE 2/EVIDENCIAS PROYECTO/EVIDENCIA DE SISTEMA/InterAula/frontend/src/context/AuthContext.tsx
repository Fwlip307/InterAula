import {
  createContext,
  Fragment,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';

type AuthContextType = {
  user: User | null;
  session: Session | null;
  loading: boolean;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    let authEventReceived = false;
    // Remove the former shared learning cache; private data is fetched for the active session.
    try { localStorage.removeItem('interaula_learning_space_v1'); } catch { /* Storage may be unavailable. */ }

    // Recupera la sesión guardada al iniciar la aplicación
    const loadSession = async () => {
      try {
        const { data, error } = await supabase.auth.getSession();

        if (error) {
          console.error('[InterAula Auth] Error obteniendo sesión:', error.message);
        }

        if (mounted && !authEventReceived) {
          setSession(data.session);
          setUser(data.session?.user ?? null);
          setLoading(false);
        }
      } catch (err) {
        console.error('[InterAula Auth] Error inesperado cargando sesión:', err);
        if (mounted && !authEventReceived) {
          setLoading(false);
        }
      }
    };

    loadSession();

    // Escucha eventos de autenticación (login, logout, refresh de token, etc.)
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      if (!mounted) return;
      authEventReceived = true;

      if (_event === 'SIGNED_OUT') {
        try {
          localStorage.removeItem('interaula_learning_space_v1');
          localStorage.removeItem('ia_adaptive_quiz_history');
        } catch { /* Storage may be unavailable. */ }
      }
      setSession(newSession);
      setUser(newSession?.user ?? null);
      setLoading(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // Cierre de sesión seguro y limpieza de estado
  const signOut = async () => {
    try {
      const { error } = await supabase.auth.signOut();
      if (error) {
        console.error('[InterAula Auth] Error cerrando sesión:', error.message);
      }
    } catch (err) {
      console.error('[InterAula Auth] Error inesperado en signOut:', err);
    } finally {
      setSession(null);
      setUser(null);
    }
  };

  const value = useMemo(
    () => ({
      user,
      session,
      loading,
      signOut,
    }),
    [user, session, loading]
  );

  return <AuthContext.Provider value={value}><Fragment key={user?.id ?? 'anonymous'}>{children}</Fragment></AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components, react/only-export-components
export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error('useAuth debe usarse dentro de un AuthProvider');
  }

  return context;
}
