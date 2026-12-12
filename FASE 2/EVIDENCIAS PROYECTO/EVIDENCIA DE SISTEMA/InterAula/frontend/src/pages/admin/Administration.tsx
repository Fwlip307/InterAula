import {useEffect,useState} from 'react';
import {Link,useSearchParams} from 'react-router-dom';
import {useWorkspaceAccess} from '../../context/WorkspaceAccessContext';
import {useInventoryRevision} from '../../hooks/useInventoryRevision';
import {adminService} from '../../services/admin.service';
import {adminDestinations,type AdminDestination} from '../../navigation/adminNavigation';
import ProfessorDesignation from '../../components/admin/ProfessorDesignation';
import UserDirectory from '../../components/admin/UserDirectory';
import WordRules from '../../components/admin/WordRules';
import SupportCenter from '../SupportCenter';
import Forum from '../forum/Forum';
import AcademicCatalog from '../../components/academic/AcademicCatalog';
import '../../styles/administration.css';

export default function Administration() {
  const [params]=useSearchParams();
  const {access}=useWorkspaceAccess();
  if(!access)return null;
  const section=params.get('section')||'overview';
  const destination=adminDestinations(access).find(item=>item.section===section);
  if(!destination)return <section className="ia-card"><h1>Sección no disponible</h1><p>Elige una sección del panel de administración.</p><Link className="ia-btn-primary" to="/admin">Volver al resumen</Link></section>;
  return <AdminSectionContent key={section} destination={destination}/>;
}

function AdminSectionContent({destination}: {destination: AdminDestination}) {
  const {access}=useWorkspaceAccess();
  const [params]=useSearchParams();
  const revision=useInventoryRevision();
  const [reload,setReload]=useState(0),[loading,setLoading]=useState(false),[error,setError]=useState('');
  const [overview,setOverview]=useState<Record<string,number>|null>(null);
  const [audit,setAudit]=useState<Awaited<ReturnType<typeof adminService.audit>>>([]);
  const section=destination.section;
  const ready=Boolean(access?.schemaReady);
  useEffect(()=>{
    if(!ready||section==='forum')return;
    let active=true;setError('');setLoading(true);
    const load=async()=>{
      if(section==='overview'){const value=await adminService.overview();if(active)setOverview(value);}
      if(section==='history'){const value=await adminService.audit();if(active)setAudit(value);}
    };
    load().catch(cause=>{if(active)setError(cause instanceof Error?cause.message:'No se pudieron cargar los datos.');}).finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[section,ready,reload,revision]);
  if(!access)return null;
  if(section==='forum')return <Forum embedded/>;
  return <div className="ia-admin">
    <header className="ia-admin-page-heading"><div><span className="ia-admin-eyebrow">INTERAULA / ADMINISTRACIÓN</span><h1>{section==='overview'?'Tu panel de administración':destination.label}</h1><p>{section==='overview'?'Organiza el catálogo, las cuentas y la convivencia de la comunidad.':destination.description}</p></div><button type="button" className="ia-btn-secondary" disabled={loading} onClick={()=>setReload(value=>value+1)}>Actualizar datos</button></header>
    {!ready&&<section className="ia-card" role="status"><h2>Administración pendiente de habilitar</h2><p>La gestión de cuentas y su historial todavía no están disponibles. Contacta al responsable de la plataforma para completar la habilitación.</p></section>}
    {loading&&<p role="status">Actualizando datos de administración…</p>}
    {error&&<div className="ia-card" role="alert"><p>{error}</p><button type="button" className="ia-btn-secondary" onClick={()=>setReload(value=>value+1)}>Reintentar</button></div>}
    {section==='overview'&&<>
      {overview&&<div className="ia-admin-stats">{[['users','Usuarios registrados'],['professors','Profesores responsables']].map(([key,label])=><div className="ia-card" key={key}><strong>{overview[key]??0}</strong><span>{label}</span></div>)}</div>}
      <section className="ia-admin-actions-grid" aria-label="Secciones de administración">{adminDestinations(access).filter(item=>item.section!=='overview').map(item=><Link className="ia-card ia-admin-action-card" key={item.section} to={item.href}><h2>{item.label}</h2><p>{item.description}</p></Link>)}</section>
      <section className="ia-card ia-admin-role-note"><h2>Tu responsabilidad</h2><p>Gestiona las cuentas, designa profesores y mantén las reglas de convivencia. Cada decisión conserva su motivo e historial.</p><p>Mantén las materias y los temas de intereses y revisa las propuestas de los tutores. Las acreditaciones y su acompañamiento corresponden al profesor.</p></section>
    </>}
    {ready&&section==='catalog'&&<AcademicCatalog refreshKey={reload}/>}
    {ready&&section==='users'&&<UserDirectory refreshKey={reload}/>}
    {ready&&section==='word-rules'&&<WordRules refreshKey={reload}/>}
    {ready&&section==='incidents'&&(access.canReviewIncidents?<SupportCenter administrative/>:<section className="ia-card" role="status"><h2>Revisión de reportes pendiente de habilitar</h2><p>La centralización de roles conectará los reportes y las apelaciones a este panel. Las suspensiones actuales conservan su seguimiento.</p></section>)}
    {ready&&section==='validators'&&<ProfessorDesignation key={params.get('email')||''}/>}
    {ready&&section==='history'&&<section className="ia-card ia-admin-section"><h2>Cambios recientes</h2>{audit.length?audit.map(item=><article className="ia-admin-audit-entry" key={item.id}><p><strong>{item.action} · {item.entity_kind}</strong> · {new Date(item.created_at).toLocaleString('es-CL')}</p><p>{item.reason}</p></article>):!loading&&!error&&<p>Todavía no hay cambios registrados desde el panel.</p>}</section>}
  </div>;
}
