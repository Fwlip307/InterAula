import { Navigate, useLocation } from 'react-router-dom';
import { authRedirectTarget } from '../../utils/authRedirect';
import type { ReactNode } from 'react';
import { useAuth } from '../../context/AuthContext';

// Evita que usuarios con sesión activa ingresen a /login o /register, redirigiéndolos al dashboard
export default function PublicOnlyRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="auth-loading-screen">
        <div className="auth-spinner" />
        <p>Comprobando sesión en InterAula...</p>
      </div>
    );
  }

  if (user) {
    return <Navigate to={authRedirectTarget(location.state?.from)} replace />;
  }

  return <>{children}</>;
}
