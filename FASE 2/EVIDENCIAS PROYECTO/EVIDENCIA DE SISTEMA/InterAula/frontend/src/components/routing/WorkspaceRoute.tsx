import type {ReactNode} from 'react';
import {Link, Navigate} from 'react-router-dom';
import {useAuth} from '../../context/AuthContext';
import {useWorkspaceAccess} from '../../context/WorkspaceAccessContext';

export default function WorkspaceRoute({workspace, children}: {workspace: 'student' | 'admin'; children: ReactNode}) {
  const {signOut} = useAuth();
  const {access, loading, error, retry} = useWorkspaceAccess();
  if (loading) return <div className="auth-loading-screen" role="status"><div className="auth-spinner"/><p>Preparando tu espacio de InterAula…</p></div>;
  if (error || !access) return <div className="ia-workspace-status ia-card" role="alert"><h1>No pudimos abrir tu espacio</h1><p>{error || 'Vuelve a comprobar la sesión.'}</p><button type="button" className="ia-btn-primary" onClick={retry}>Reintentar</button><button type="button" className="ia-btn-secondary" onClick={() => void signOut()}>Cerrar sesión</button></div>;
  if (workspace === 'student' && access.canManageCatalog) return <Navigate to="/admin" replace/>;
  if (workspace === 'admin' && !access.canManageCatalog && !access.canReviewTutors) return <div className="ia-workspace-status ia-card"><h1>Acceso reservado</h1><p>Esta cuenta pertenece al portal de estudiantes y tutores.</p><Link className="ia-btn-primary" to="/dashboard">Volver a mi inicio</Link></div>;
  return <>{children}</>;
}
