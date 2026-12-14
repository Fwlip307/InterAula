import {createContext, useContext, useEffect, useState, useCallback, type ReactNode} from 'react';
import {ApiError} from '../lib/apiClient';
import {useAuth} from './AuthContext';
import {useInventoryRevision} from '../hooks/useInventoryRevision';
import {adminService, type AdminContext} from '../services/admin.service';
import {defaultWorkspace, type Workspace} from '../navigation/workspaceNavigation';

interface WorkspaceAccess {
  access: AdminContext | null;
  loading: boolean;
  error: string;
  retry: () => void;
  workspace: Workspace;
}
const Context = createContext<WorkspaceAccess | null>(null);

export function WorkspaceAccessProvider({children}: {children: ReactNode}) {
  const {user,session, loading: authLoading} = useAuth();
  const userId = user?.id;
  const revision = useInventoryRevision();
  const [attempt, setAttempt] = useState(0);
  const retry=useCallback(()=>setAttempt(value=>value+1),[]);
  const [result, setResult] = useState<{owner: string; access: AdminContext | null; error: string} | null>(null);
  useEffect(() => {
    if (!userId || authLoading) return;
    let active = true;
    adminService.context().then(access => {
      if (active) setResult({owner: userId, access, error: ''});
    }).catch(cause => {
      if (active) setResult({owner: userId, access: null, error: cause instanceof Error ? cause.message : 'No pudimos comprobar los permisos de esta cuenta.'});
    });
    return () => { active = false; };
  }, [userId, authLoading, session?.access_token, attempt, revision]);
  const current = user && result?.owner === user.id ? result : null;
  const workspace = current?.access ? defaultWorkspace(current.access) : 'student';
  const effectiveRole=current?.access?(current.access.role||(workspace==='student'?'user':workspace)):null;
  useEffect(()=>{
    if(!userId||authLoading||!effectiveRole)return;
    let active=true,checking=false;
    const check=async()=>{
      if(checking||document.visibilityState==='hidden')return;
      checking=true;
      try{const latest=await adminService.sessionAccess();if(active&&latest.role!==effectiveRole)retry();}
      catch(cause){if(active&&cause instanceof ApiError&&(cause.status===401||cause.status===403))retry();}
      finally{checking=false;}
    };
    const timer=setInterval(()=>void check(),10_000);
    return()=>{active=false;clearInterval(timer);};
  },[userId,authLoading,effectiveRole,retry]);
  return <Context.Provider value={{
    access: current?.access ?? null,
    loading: authLoading || (!!user && !current),
    error: current?.error || '',
    retry,
    workspace,
  }}>{children}</Context.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useWorkspaceAccess() {
  const value = useContext(Context);
  if (!value) throw new Error('WorkspaceAccessProvider es necesario para comprobar el acceso.');
  return value;
}
