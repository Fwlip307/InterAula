import type {AdminContext} from '../services/admin.service';

export type Workspace = 'student' | 'professor' | 'admin';
export const workspaceLabels: Record<Workspace, string> = {
  student: 'Mi espacio · estudiante y tutor',
  professor: 'Panel de profesor',
  admin: 'Administración',
};
export const workspaceHomes: Record<Workspace, string> = {
  student: '/dashboard', professor: '/profesor', admin: '/admin',
};
export function availableWorkspaces(access: AdminContext): Workspace[] {
  return [defaultWorkspace(access)];
}
export function defaultWorkspace(access: AdminContext): Workspace {
  if(access.role)return access.role==='user'?'student':access.role;
  return access.canManageCatalog ? 'admin' : access.canReviewTutors ? 'professor' : 'student';
}
export function resolveWorkspace(access: AdminContext, _preferred: string | null): Workspace {
  return defaultWorkspace(access);
}
