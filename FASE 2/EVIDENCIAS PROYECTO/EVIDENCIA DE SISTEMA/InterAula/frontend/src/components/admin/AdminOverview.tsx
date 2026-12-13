import {Link} from 'react-router-dom';
import type {AdminOverview as Overview} from '../../services/admin.service';

export default function AdminOverview({data}:{data:Overview}){
 const stats=[['users','Usuarios registrados'],['professors','Profesores responsables'],['administrators','Administradores'],['subjects','Materias del catálogo'],['topics','Temas de interés'],['wordRules','Expresiones activas']] as const;
 const tasks=[
  {key:'openReports',label:'Reportes por atender',description:'Revisa los antecedentes antes de aplicar una medida.',href:'/admin?section=incidents&status=pending'},
  {key:'appeals',label:'Apelaciones pendientes',description:'Requieren un revisor distinto de quien tomó la decisión.',href:'/admin?section=incidents&status=appealed'},
  {key:'pendingProposals',label:'Propuestas de tutores',description:'Incorpora materias y temas o indica cómo mejorarlos.',href:'/admin?section=catalog&kind=proposals'},
  {key:'expiringSuspensions',label:'Suspensiones que vencen en 7 días',description:'Consulta sus fechas y motivos. Vencen automáticamente si no se revocan antes.',href:'/admin?section=users'},
 ] as const;
 return <>
  <div className="ia-admin-stats">{stats.map(([key,label])=><div className="ia-card" key={key}><strong>{data[key]??'—'}</strong><span>{label}</span>{data[key]==null&&<small>Consulta no habilitada</small>}</div>)}</div>
  <section className="ia-card ia-admin-section" aria-labelledby="admin-pending-title"><h2 id="admin-pending-title">Lo que necesita tu atención</h2><div className="ia-admin-actions-grid">{tasks.map(task=><Link className="ia-admin-pending-card" key={task.key} to={task.href}><strong>{data[task.key]??'—'}</strong><h3>{task.label}</h3><p>{data[task.key]==null?'La consulta de este módulo todavía no está habilitada.':task.description}</p></Link>)}</div><p>{data.activeSuspensions==null?'Sin consulta de suspensiones habilitada.':data.activeSuspensions+' suspensiones de cuenta activas.'} Las acreditaciones pendientes las atienden los profesores.</p></section>
  <section className="ia-card ia-admin-section"><h2>Asignar y retirar responsabilidades</h2><p>Desde Usuarios puedes elegir una cuenta y gestionar su rol. Profesor y Administrador son designaciones; Tutor se obtiene al acreditar una materia.</p><div className="ia-admin-row"><Link className="ia-btn-primary" to="/admin?section=validators">Gestionar roles y permisos</Link><Link className="ia-btn-secondary" to="/admin?section=users">Abrir directorio de usuarios</Link></div>{!data.rolesReady&&<p role="status">La asignación central de roles está pendiente de habilitar; la designación docente disponible conserva sus reglas.</p>}</section>
 </>;
}
