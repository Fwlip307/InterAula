import {lazy,type ReactNode} from 'react';
import {Navigate,useLocation} from 'react-router-dom';
import {useAuth} from '../../context/AuthContext';
import {useWorkspaceAccess} from '../../context/WorkspaceAccessContext';
import {workspaceHomes, type Workspace} from '../../navigation/workspaceNavigation';
const SupportCenter=lazy(()=>import('../../pages/SupportCenter'));

export default function WorkspaceRoute({workspace, children}: {workspace: Workspace; children: ReactNode}) {
  const {signOut} = useAuth();
  const location=useLocation();
  const {access, loading, error, retry, workspace: selected} = useWorkspaceAccess();
  if (loading) return <div className="auth-loading-screen" role="status"><div className="auth-spinner"/><p>Preparando tu espacio de InterAula…</p></div>;
  if (error || !access) return <div className="ia-workspace-status ia-card" role="alert"><h1>No pudimos abrir tu espacio</h1><p>{error || 'Vuelve a comprobar la sesión.'}</p><button type="button" className="ia-btn-primary" onClick={retry}>Reintentar</button><button type="button" className="ia-btn-secondary" onClick={() => void signOut()}>Cerrar sesión</button></div>;
  if (workspace !== selected) {
    if(location.pathname==='/resources'&&selected==='professor'){
      const next=new URLSearchParams(location.search);next.set('section','notes');
      return <Navigate to={'/profesor?'+next.toString()} replace/>;
    }
    if(location.pathname==='/forum'&&selected!=='student'){
      const next=new URLSearchParams(location.search);next.set('section','forum');
      return <Navigate to={workspaceHomes[selected]+'?'+next.toString()} replace/>;
    }
    const caseId=new URLSearchParams(location.search).get('case');
    const destination=selected==='admin'&&location.pathname==='/support'?'/admin?section=incidents'+(caseId?'&case='+encodeURIComponent(caseId):''):workspaceHomes[selected];
    return <Navigate to={destination} replace/>;
  }
  if (access.accountRestricted) return <div className="ia-restricted-account"><header className="ia-workspace-status ia-card"><h1>Tu cuenta está suspendida</h1><p>Puedes consultar el motivo, la duración y solicitar una revisión. Tus datos e historial se conservan.</p><button type="button" className="ia-btn-secondary" onClick={()=>void signOut()}>Cerrar sesión</button></header><SupportCenter/></div>;
  return <>{children}</>;
}
