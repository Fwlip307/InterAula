import type {AdminContext} from '../services/admin.service';

export type AdminSection = 'overview' | 'subjects' | 'topics' | 'validators' | 'reviews' | 'inclusion' | 'history';
export interface AdminDestination {section: AdminSection; label: string; description: string; href: string; permission: 'all' | 'catalog' | 'review'}
const destinations: AdminDestination[] = [
  {section: 'overview', label: 'Resumen', description: 'Estado del catálogo y acciones de gestión.', href: '/admin', permission: 'all'},
  {section: 'subjects', label: 'Materias', description: 'Organiza el catálogo de asignaturas.', href: '/admin/subjects', permission: 'catalog'},
  {section: 'topics', label: 'Temas de intereses', description: 'Mantén los temas y sus nombres de búsqueda.', href: '/admin/topics', permission: 'catalog'},
  {section: 'validators', label: 'Validadores', description: 'Designa o retira responsables de revisión.', href: '/admin/validators', permission: 'catalog'},
  {section: 'reviews', label: 'Acreditación de tutores', description: 'Revisa respaldos, ejercicios y defensas.', href: '/admin/reviews', permission: 'review'},
  {section: 'inclusion', label: 'Formación inclusiva', description: 'Comprueba certificados y casos prácticos.', href: '/admin/inclusion', permission: 'review'},
  {section: 'history', label: 'Historial', description: 'Consulta los cambios registrados y sus motivos.', href: '/admin/history', permission: 'catalog'},
];
export function adminDestinations(access: AdminContext) {
  return destinations.filter(item => item.permission === 'all' || (item.permission === 'catalog' ? access.canManageCatalog : access.canReviewTutors));
}
