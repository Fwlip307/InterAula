import type {AdminContext} from '../services/admin.service';

export type AdminSection = 'overview' | 'users' | 'validators' | 'word-rules' | 'history';
export interface AdminDestination {section: AdminSection; label: string; description: string; href: string}
const destinations: AdminDestination[] = [
  {section: 'overview', label: 'Resumen', description: 'Usuarios, responsables y convivencia de la plataforma.', href: '/admin'},
  {section: 'users', label: 'Usuarios', description: 'Busca cuentas, consulta su área y gestiona las suspensiones.', href: '/admin?section=users'},
  {section: 'validators', label: 'Profesores', description: 'Designa o retira el permiso de revisión académica.', href: '/admin?section=validators'},
  {section: 'word-rules', label: 'Filtro de palabras', description: 'Configura expresiones restringidas en las publicaciones públicas.', href: '/admin?section=word-rules'},
  {section: 'history', label: 'Historial', description: 'Consulta los cambios registrados y sus motivos.', href: '/admin?section=history'},
];
export function adminDestinations(access: AdminContext) {
  return access.canManageCatalog ? destinations : [];
}
