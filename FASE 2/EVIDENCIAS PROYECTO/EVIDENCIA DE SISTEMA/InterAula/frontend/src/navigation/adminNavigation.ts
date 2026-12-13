import type {AdminContext} from '../services/admin.service';

export type AdminSection = 'overview' | 'users' | 'validators' | 'incidents' | 'word-rules' | 'history' | 'forum' | 'catalog';
export interface AdminDestination {section: AdminSection; label: string; description: string; href: string}
const destinations: AdminDestination[] = [
  {section: 'overview', label: 'Resumen', description: 'Usuarios, responsables y convivencia de la plataforma.', href: '/admin'},
  {section: 'forum',label:'Foro y desafíos',description:'Participa en las conversaciones y crea oportunidades de aprendizaje.',href:'/admin?section=forum'},
  {section:'catalog',label:'Materias y temas',description:'Organiza el catálogo y revisa las propuestas de los tutores.',href:'/admin?section=catalog'},
  {section: 'users', label: 'Usuarios', description: 'Busca cuentas, consulta su área y gestiona las suspensiones.', href: '/admin?section=users'},
  {section: 'validators', label: 'Roles y permisos', description: 'Asigna o retira permisos de profesor y administrador a cuentas existentes.', href: '/admin?section=validators'},
  {section: 'incidents', label: 'Reportes y apelaciones', description: 'Revisa incidencias y registra decisiones con seguimiento e historial.', href: '/admin?section=incidents'},
  {section: 'word-rules', label: 'Filtro de palabras', description: 'Configura expresiones restringidas en las publicaciones públicas.', href: '/admin?section=word-rules'},
  {section: 'history', label: 'Historial', description: 'Consulta los cambios registrados y sus motivos.', href: '/admin?section=history'},
];
export function adminDestinations(access: AdminContext) {
  return access.canManageCatalog ? destinations : [];
}
