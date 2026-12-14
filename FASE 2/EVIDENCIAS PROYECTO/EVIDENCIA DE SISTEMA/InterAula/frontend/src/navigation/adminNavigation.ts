import type {AdminContext} from '../services/admin.service';

export type AdminSection = 'overview' | 'users' | 'incidents' | 'word-rules' | 'history' | 'forum' | 'catalog';
export interface AdminDestination {section: AdminSection; label: string; description: string; href: string}
const destinations: AdminDestination[] = [
  {section: 'overview', label: 'Resumen', description: 'Usuarios, responsables y convivencia de la plataforma.', href: '/admin'},
  {section: 'forum',label:'Moderación del foro',description:'Revisa publicaciones y respuestas y retira contenido con motivo e historial.',href:'/admin?section=forum'},
  {section:'catalog',label:'Materias',description:'Busca, agrega, edita y elimina las asignaturas del catálogo Duoc UC.',href:'/admin?section=catalog'},
  {section: 'users', label: 'Usuarios', description: 'Busca cuentas, cambia sus roles o elimina usuarios.', href: '/admin?section=users'},
  {section: 'incidents', label: 'Reportes y apelaciones', description: 'Revisa incidencias y registra decisiones con seguimiento e historial.', href: '/admin?section=incidents'},
  {section: 'word-rules', label: 'Filtro de palabras', description: 'Configura expresiones restringidas en las publicaciones públicas.', href: '/admin?section=word-rules'},
  {section: 'history', label: 'Historial', description: 'Consulta los cambios registrados y sus motivos.', href: '/admin?section=history'},
];
export function adminDestinations(access: AdminContext) {
  return access.canManageCatalog ? destinations : [];
}
