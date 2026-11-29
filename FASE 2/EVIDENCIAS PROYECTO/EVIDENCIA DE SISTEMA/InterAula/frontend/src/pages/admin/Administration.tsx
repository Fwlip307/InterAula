import {useEffect,useState} from 'react';
import {Link, useParams} from 'react-router-dom';
import {useAuth} from '../../context/AuthContext';
import {useInventoryRevision} from '../../hooks/useInventoryRevision';
import {adminService,type CatalogEntry,type CatalogPage} from '../../services/admin.service';
import {verificationService} from '../../services/verification.service';
import type {TutorVerificationRequest} from '../../types/verification';
import '../../styles/administration.css';
import {useWorkspaceAccess} from '../../context/WorkspaceAccessContext';
import {adminDestinations, type AdminDestination} from '../../navigation/adminNavigation';
import {InclusiveReviewQueue} from '../profile/components/InclusiveAccreditationSection';

function Catalog({kind,onSaved,refreshKey=0}:{kind:'subjects'|'topics';onSaved:()=>void;refreshKey?:number}){
 const revision=useInventoryRevision();const [page,setPage]=useState(1),[search,setSearch]=useState(''),[reload,setReload]=useState(0);
 const [data,setData]=useState<CatalogPage|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
 const [editing,setEditing]=useState<CatalogEntry|null|undefined>(undefined),[form,setForm]=useState({id:'',name:'',category:'',aliases:'',reason:''});
 useEffect(()=>{let live=true;setLoading(true);setError('');const timer=setTimeout(()=>{adminService.catalog(kind,search,page).then(value=>{if(live)setData(value);}).catch(e=>{if(live)setError(e.message);}).finally(()=>{if(live)setLoading(false);});},200);return()=>{live=false;clearTimeout(timer);};},[kind,search,page,reload,revision,refreshKey]);
 function edit(item:CatalogEntry|null){setEditing(item);setForm({id:item?.id||'',name:item?.name||'',category:item?.category||'',aliases:item?.aliases?.join(', ')||'',reason:''});setError('');}
 async function save(event:React.FormEvent){event.preventDefault();if(busy)return;setBusy(true);setError('');try{
  await adminService.save(kind,{...(kind==='topics'||editing?{id:form.id}:{}),name:form.name,category:form.category||null,...(kind==='topics'?{aliases:form.aliases.split(',').map(s=>s.trim()).filter(Boolean)}:{}),...(editing?{expected_version:editing.catalog_version}:{}),reason:form.reason});
  setEditing(undefined);setReload(v=>v+1);onSaved();
 }catch(e){setError(e instanceof Error?e.message:'No se pudo guardar.');}finally{setBusy(false);}}
 return <section className="ia-card ia-admin-section"><div className="ia-admin-row"><h2>{kind==='subjects'?'Materias registradas en la base':'Temas de intereses'}</h2><button type="button" className="ia-btn-primary" onClick={()=>edit(null)}>{kind==='subjects'?'Agregar materia':'Agregar tema'}</button></div>
  <label>Buscar por nombre<input className="ia-input" value={search} onChange={e=>{setSearch(e.target.value);setPage(1);}}/></label>
  {error&&<p role="alert">{error} <button type="button" onClick={()=>setReload(v=>v+1)}>Reintentar</button></p>}
  {editing!==undefined&&<form className="ia-admin-form" onSubmit={save}><h3>{editing?'Editar registro':'Nuevo registro'}</h3>
   {kind==='topics'&&<label>Identificador estable<input className="ia-input" required pattern="[a-z][a-z0-9-]{1,49}" readOnly={!!editing} value={form.id} onChange={e=>setForm({...form,id:e.target.value})}/></label>}
   <label>Nombre<input className="ia-input" required minLength={2} maxLength={200} value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></label>
   <label>Categoría<input className="ia-input" required={kind==='topics'} maxLength={120} value={form.category} onChange={e=>setForm({...form,category:e.target.value})}/></label>
   {kind==='topics'&&<label>Alias, separados por coma<input className="ia-input" value={form.aliases} onChange={e=>setForm({...form,aliases:e.target.value})}/></label>}
   <label>Motivo del cambio<textarea className="ia-input" required minLength={15} maxLength={2000} value={form.reason} onChange={e=>setForm({...form,reason:e.target.value})}/></label>
   <p>El registro aparecerá en los formularios. En las búsquedas aparecerá cuando tenga contenido o personas disponibles.</p>
   <div className="ia-admin-row"><button className="ia-btn-primary" disabled={busy}>{busy?'Guardando…':'Guardar cambio'}</button><button type="button" className="ia-btn-secondary" disabled={busy} onClick={()=>setEditing(undefined)}>Cancelar</button></div>
  </form>}
  {loading&&<p role="status">Actualizando catálogo…</p>}
  {data&&<><p>{data.total} registros coinciden con la búsqueda. Página {data.page} de {Math.max(1,Math.ceil(data.total/data.pageSize))}.</p><div className="ia-admin-list">{data.items.map(item=><article key={item.id}><div><strong>{item.name}</strong><p>{item.category||'Sin categoría'} · versión {item.catalog_version}</p></div><button type="button" className="ia-btn-secondary" onClick={()=>edit(item)}>Editar</button></article>)}</div>
   <div className="ia-admin-row"><button type="button" disabled={page<=1||loading} onClick={()=>setPage(v=>v-1)}>Anterior</button><button type="button" disabled={page*data.pageSize>=data.total||loading} onClick={()=>setPage(v=>v+1)}>Siguiente</button></div></>}
 </section>;
}

function Validators(){
 const [email,setEmail]=useState(''),[reason,setReason]=useState(''),[checked,setChecked]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
 async function decide(enabled:boolean){setBusy(true);setError('');setMessage('');try{await adminService.designate({email,enabled,identity_checked:true,reason});setMessage(enabled?'Permiso de revisión académica registrado. La cuenta deberá volver a abrir Administración.':'Permiso de revisión académica retirado.');}catch(e){setError(e instanceof Error?e.message:'No se pudo registrar.');}finally{setBusy(false);}}
 return <section className="ia-card ia-admin-section"><h2>Designar un validador académico</h2><p>Comprueba la identidad y responsabilidad docente de otra cuenta. Este permiso permite revisar evidencias; no acredita automáticamente a esa persona como tutor.</p>
  <div className="ia-admin-form"><label>Correo de una cuenta existente<input type="email" className="ia-input" value={email} onChange={e=>setEmail(e.target.value)}/></label><label>Justificación de la designación o retirada<textarea className="ia-input" minLength={30} maxLength={2000} value={reason} onChange={e=>setReason(e.target.value)}/></label>
   <label><input type="checkbox" checked={checked} onChange={e=>setChecked(e.target.checked)}/>Comprobé la identidad y la responsabilidad docente de esta cuenta.</label>
   <div className="ia-admin-row"><button className="ia-btn-primary" type="button" disabled={busy||!checked||!email.includes('@')||reason.trim().length<30} onClick={()=>void decide(true)}>Designar validador</button><button className="ia-btn-secondary" type="button" disabled={busy||!checked||!email.includes('@')||reason.trim().length<30} onClick={()=>void decide(false)}>Retirar permiso de revisión</button></div>
   {message&&<p role="status">{message}</p>}{error&&<p role="alert">{error}</p>}
  </div></section>;
}

function AcademicReview({item,userId,onUpdated}:{item:TutorVerificationRequest;userId:string;onUpdated:()=>void}){
 const [notes,setNotes]=useState(''),[exercise,setExercise]=useState(''),[checked,setChecked]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[documentUrl,setDocumentUrl]=useState('');
 const self=item.tutor_id===userId;
 async function decide(status:'approved'|'rejected'|'requires_reevaluation'){setBusy(true);setError('');try{await verificationService.reviewVerificationRequest(item.id,{status,reviewer_feedback:notes,expected_updated_at:item.updated_at});onUpdated();}catch(e){setError(e instanceof Error?e.message:'No se pudo registrar el dictamen.');}finally{setBusy(false);}}
 useEffect(()=>{if(!documentUrl)return;const timer=setTimeout(()=>setDocumentUrl(''),110_000);return()=>clearTimeout(timer);},[documentUrl]);
 return <article className="ia-admin-review"><h3>{item.subject?.name||'Materia'} · {item.tutor?.display_name||'Solicitante'}</h3><p>Estado: {item.status}</p>
  {self?<p>No puedes revisar tu propia solicitud. Necesita otro validador.</p>:<>
   {item.document_path&&(documentUrl?<a href={documentUrl} target="_blank" rel="noopener noreferrer">Abrir respaldo privado</a>:<button type="button" disabled={busy} onClick={async()=>{setError('');try{const url=await verificationService.getDocumentSignedUrl(item.document_path!,120);if(!url)throw Error('No se pudo abrir el respaldo.');setDocumentUrl(url);}catch(e){setError(e instanceof Error?e.message:'No se pudo abrir el respaldo.');}}}>Consultar respaldo privado</button>)}
   <p><strong>Ejercicio:</strong> {item.practical_exercise_title||'Pendiente de asignar'}</p><p><strong>Entrega:</strong> {item.practical_submission||'Todavía no entregada'}</p><p><strong>Defensa:</strong> {item.defense_notes||'Todavía no entregada'}</p>
   <label>Asignar ejercicio práctico<input className="ia-input" value={exercise} onChange={e=>setExercise(e.target.value)}/></label><button type="button" disabled={busy||exercise.trim().length<10} onClick={async()=>{setBusy(true);setError('');try{await verificationService.assignPracticalExercise(item.id,exercise,item.updated_at);onUpdated();}catch(e){setError(e instanceof Error?e.message:'No se pudo asignar.');}finally{setBusy(false);}}}>Asignar ejercicio</button>
   <label>Dictamen justificado<textarea className="ia-input" minLength={40} maxLength={2000} value={notes} onChange={e=>setNotes(e.target.value)}/></label>
   <label><input type="checkbox" checked={checked} onChange={e=>setChecked(e.target.checked)}/>Verifiqué el respaldo y revisé la entrega y su defensa.</label>
   <div className="ia-admin-row"><button type="button" className="ia-btn-primary" disabled={busy||!checked||notes.trim().length<40||!(item.document_path||item.assigned_validator_id===userId)||!item.practical_submission||!item.defense_notes} onClick={()=>void decide('approved')}>Aprobar materia</button><button type="button" disabled={busy||notes.trim().length<40} onClick={()=>void decide('requires_reevaluation')}>Solicitar correcciones</button><button type="button" disabled={busy||notes.trim().length<40} onClick={()=>void decide('rejected')}>Rechazar con motivo</button></div>
  </>}{error&&<p role="alert">{error}</p>}</article>;
}

export default function Administration() {
 const {section='overview'}=useParams();
 const {access}=useWorkspaceAccess();
 if(!access)return null;
 const destination=adminDestinations(access).find(item=>item.section===section);
 if(!destination)return <section className="ia-card"><h1>Sección no disponible</h1><p>Esta sección no existe o tu cuenta no tiene el permiso necesario.</p><Link className="ia-btn-primary" to="/admin">Volver al resumen</Link></section>;
 return <AdminSectionContent key={section} destination={destination}/>;
}

function AdminSectionContent({destination}: {destination: AdminDestination}) {
 const {user}=useAuth();
 const {access}=useWorkspaceAccess();
 const revision=useInventoryRevision();
 const [reload,setReload]=useState(0),[loading,setLoading]=useState(false),[error,setError]=useState('');
 const [overview,setOverview]=useState<Record<string,number>|null>(null),[requests,setRequests]=useState<TutorVerificationRequest[]>([]);
 const [audit,setAudit]=useState<Awaited<ReturnType<typeof adminService.audit>>>([]);
 const section=destination.section;
 const canManageCatalog=access?.canManageCatalog, schemaReady=access?.schemaReady;
 useEffect(()=>{
  if(canManageCatalog===undefined||(!schemaReady&&canManageCatalog))return;
  let active=true;setError('');setLoading(true);
  const load=async()=>{
   if(section==='overview'&&canManageCatalog){const value=await adminService.overview();if(active)setOverview(value);}
   if(section==='reviews'){const value=await verificationService.getVerificationRequestsForValidator();if(active)setRequests(value);}
   if(section==='history'){const value=await adminService.audit();if(active)setAudit(value);}
  };
  load().catch(cause=>{if(active)setError(cause instanceof Error?cause.message:'No se pudieron cargar los datos.');}).finally(()=>{if(active)setLoading(false);});
  return()=>{active=false;};
 },[section,canManageCatalog,schemaReady,reload,revision]);
 if(!access)return null;
 const ready=access.schemaReady||!access.canManageCatalog;
 const pending=requests.filter(item=>!['approved','rejected'].includes(item.status));
 return <div className="ia-admin"><header className="ia-admin-page-heading"><div><span className="ia-admin-eyebrow">INTERAULA / GESTIÓN</span><h1>{section==='overview'?'Tu centro de administración':destination.label}</h1><p>{section==='overview'?'Organiza el catálogo y da seguimiento a las responsabilidades de tu cuenta.':destination.description}</p></div><button type="button" className="ia-btn-secondary" disabled={loading} onClick={()=>setReload(value=>value+1)}>Actualizar datos</button></header>
  {!ready&&<section className="ia-card" role="status"><h2>Activación pendiente</h2><p>Ejecuta supabase/ACTIVAR_ADMINISTRACION.sql en el SQL Editor del proyecto para habilitar los cambios y su historial. Tus datos actuales se conservan.</p></section>}
  {loading&&<p role="status">Actualizando datos de gestión…</p>}
  {error&&<div className="ia-card" role="alert"><p>{error}</p><button type="button" className="ia-btn-secondary" onClick={()=>setReload(value=>value+1)}>Reintentar</button></div>}
  {section==='overview'&&<>
   {overview&&<div className="ia-admin-stats">{[['subjects','Materias registradas'],['topics','Temas del catálogo'],['verifiedOffers','Acreditaciones por materia'],['pendingRequests','Solicitudes por resolver']].map(([key,label])=><div className="ia-card" key={key}><strong>{overview[key]}</strong><span>{label}</span></div>)}</div>}
   <section className="ia-admin-actions-grid" aria-label="Acciones de gestión">{adminDestinations(access).filter(item=>item.section!=='overview').map(item=><Link className="ia-card ia-admin-action-card" key={item.section} to={item.href}><h2>{item.label} <span aria-hidden="true">→</span></h2><p>{item.description}</p></Link>)}</section>
   <section className="ia-card ia-admin-role-note"><h2>Responsabilidades de esta cuenta</h2><p>{access.canManageCatalog?'Puedes mantener el catálogo y designar a otra persona como validadora.':'Tienes permiso para revisar solicitudes académicas y su evidencia privada.'}</p><p>{access.canReviewTutors?'La revisión académica está habilitada. Cada acreditación requiere un dictamen independiente.':'La revisión académica requiere un permiso separado. Administrar el catálogo no permite aprobar tutores.'}</p></section>
  </>}
  {ready&&(section==='subjects'||section==='topics')&&<Catalog kind={section} refreshKey={reload} onSaved={()=>setReload(value=>value+1)}/>}
  {ready&&section==='validators'&&<Validators/>}
  {ready&&section==='history'&&<section className="ia-card ia-admin-section"><h2>Cambios recientes</h2>{audit.length?audit.map(item=><article className="ia-admin-audit-entry" key={item.id}><p><strong>{item.action} · {item.entity_kind}</strong> · {new Date(item.created_at).toLocaleString('es-CL')}</p><p>{item.reason}</p></article>):!loading&&!error&&<p>Todavía no hay cambios registrados desde el panel.</p>}</section>}
  {section==='reviews'&&<section className="ia-card ia-admin-section"><h2>Solicitudes académicas visibles: {pending.length}</h2>{pending.length?pending.map(item=><AcademicReview key={item.id+item.updated_at} item={item} userId={user!.id} onUpdated={()=>setReload(value=>value+1)}/>):!loading&&!error&&<p>No hay solicitudes académicas pendientes para esta cuenta.</p>}</section>}
  {section==='inclusion'&&<InclusiveReviewQueue userId={user!.id}/>}
 </div>;
}
