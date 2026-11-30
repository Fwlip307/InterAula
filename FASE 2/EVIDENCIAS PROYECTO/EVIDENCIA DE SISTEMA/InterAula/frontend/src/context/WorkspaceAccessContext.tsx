import {createContext, useContext, useEffect, useState, type ReactNode} from 'react';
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
  const {user, loading: authLoading} = useAuth();
  const userId = user?.id;
  const revision = useInventoryRevision();
  const [attempt, setAttempt] = useState(0);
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
  }, [userId, authLoading, attempt, revision]);
  const current = user && result?.owner === user.id ? result : null;
  const workspace = current?.access ? defaultWorkspace(current.access) : 'student';
  return <Context.Provider value={{
    access: current?.access ?? null,
    loading: authLoading || (!!user && !current),
    error: current?.error || '',
    retry: () => setAttempt(value => value + 1),
    workspace,
  }}>{children}</Context.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useWorkspaceAccess() {
  const value = useContext(Context);
  if (!value) throw new Error('WorkspaceAccessProvider es necesario para comprobar el acceso.');
  return value;
}
