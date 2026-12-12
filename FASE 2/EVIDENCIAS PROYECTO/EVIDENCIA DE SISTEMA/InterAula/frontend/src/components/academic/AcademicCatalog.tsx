import {useEffect,useState} from 'react';
import {useSearchParams} from 'react-router-dom';
import {useAuth} from '../../context/AuthContext';
import {useInventoryRevision} from '../../hooks/useInventoryRevision';
import {academicService,PROPOSAL_LABELS,type CatalogProposal,type ProposalStatus} from '../../services/academic.service';
import CatalogManagement from './CatalogManagement';
import DuocCurriculumCatalog from './DuocCurriculumCatalog';
import {getUserDisplayName} from '../../utils/formatters';

function ProposalReview({item,onUpdated}:{item:CatalogProposal;onUpdated:()=>void}){
 const {user}=useAuth();const [feedback,setFeedback]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function decide(decision:Exclude<ProposalStatus,'pending'>){if(busy)return;setBusy(true);setError('');try{await academicService.review(item.id,item.version,decision,feedback);onUpdated();}catch(cause){setError(cause instanceof Error?cause.message:'No se pudo registrar la revisión.');}finally{setBusy(false);}}
 return <article className="ia-admin-review"><h3>{item.name}</h3><p>{item.kind==='subjects'?'Materia':'Tema de interés'} · {item.category||'Sin categoría'} · {PROPOSAL_LABELS[item.status]}</p><p>Propone: {getUserDisplayName(item.owner)}</p><p><strong>Cómo aporta a la comunidad:</strong> {item.reason}</p>{item.aliases.length>0&&<p>Palabras relacionadas: {item.aliases.join(', ')}</p>}
  {item.reviewer_feedback&&<p><strong>Última orientación:</strong> {item.reviewer_feedback}</p>}
  {item.status==='pending'&&(item.owner_id===user?.id?<p>Otro administrador debe revisar tu propia propuesta.</p>:<><label>Orientación y motivo de la decisión<textarea className="ia-input" minLength={20} maxLength={2000} value={feedback} onChange={event=>setFeedback(event.target.value)}/></label><div className="ia-admin-row"><button type="button" className="ia-btn-primary" disabled={busy||feedback.trim().length<20} onClick={()=>void decide('approved')}>Aprobar e incorporar</button><button type="button" className="ia-btn-secondary" disabled={busy||feedback.trim().length<20} onClick={()=>void decide('changes_requested')}>Orientar correcciones</button><button type="button" className="ia-btn-secondary" disabled={busy||feedback.trim().length<20} onClick={()=>void decide('rejected')}>No incorporar</button></div><p>Incorporar una propuesta no acredita al tutor en esa materia.</p></>)}
  {error&&<p role="alert">{error}</p>}
 </article>;
}
function ProposalQueue({refreshKey}:{refreshKey:number}){
 const revision=useInventoryRevision();const [status,setStatus]=useState<ProposalStatus|'all'>('pending'),[page,setPage]=useState(1),[reload,setReload]=useState(0);
 const [data,setData]=useState<Awaited<ReturnType<typeof academicService.proposals>>|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState('');
 useEffect(()=>{let active=true;setLoading(true);setError('');academicService.proposals(status,page).then(value=>{if(active)setData(value);}).catch(cause=>{if(active){setData(null);setError(cause instanceof Error?cause.message:'No pudimos cargar las propuestas.');}}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[status,page,reload,revision,refreshKey]);
 return <section className="ia-card ia-admin-section"><h2>Propuestas de tutores</h2><p>Ayuda a los tutores a convertir sus ideas en aportes académicos claros. Puedes incorporarlas o indicar cómo mejorarlas.</p><label>Mostrar<select className="ia-input" value={status} onChange={event=>{setStatus(event.target.value as typeof status);setPage(1);}}><option value="pending">Pendientes de revisión</option><option value="changes_requested">Con correcciones solicitadas</option><option value="approved">Incorporadas</option><option value="rejected">No incorporadas</option><option value="all">Todas</option></select></label>
  {loading&&<p role="status">Actualizando propuestas…</p>}{error&&<div role="alert"><p>{error}</p><button type="button" onClick={()=>setReload(value=>value+1)}>Reintentar</button></div>}
  {!loading&&data&&<><p>{data.total} propuestas encontradas.</p>{data.items.map(item=><ProposalReview key={item.id+item.version} item={item} onUpdated={()=>setReload(value=>value+1)}/>)}{!data.items.length&&<p>No hay propuestas en este estado.</p>}<div className="ia-admin-row"><button type="button" disabled={page<=1} onClick={()=>setPage(value=>value-1)}>Anterior</button><button type="button" disabled={page*data.pageSize>=data.total} onClick={()=>setPage(value=>value+1)}>Siguiente</button></div></>}
 </section>;
}

export default function AcademicCatalog({refreshKey}:{refreshKey:number}){
 const [params,setParams]=useSearchParams();const kind=params.get('kind')==='topics'?'topics':params.get('kind')==='proposals'?'proposals':'subjects';
 const [ready,setReady]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(''),[reload,setReload]=useState(0);
 const revision=useInventoryRevision();
 useEffect(()=>{let active=true;setLoading(true);setError('');academicService.context().then(value=>{if(active)setReady(value.ready);}).catch(cause=>{if(active){setReady(false);setError(cause instanceof Error?cause.message:'No pudimos comprobar la gestión académica.');}}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[refreshKey,revision,reload]);
 return <><nav className="ia-academic-tabs" aria-label="Catálogo académico">{([['subjects','Materias'],['topics','Temas de intereses'],['proposals','Propuestas de tutores']] as const).map(([value,label])=><button type="button" key={value} className={kind===value?'ia-btn-primary':'ia-btn-secondary'} aria-pressed={kind===value} onClick={()=>{const next=new URLSearchParams(params);next.set('kind',value);setParams(next);}}>{label}</button>)}</nav>
  {kind==='subjects'&&<details><summary>Explorar mallas, escuelas y códigos Duoc UC</summary><DuocCurriculumCatalog/></details>}
  {loading&&<p role="status">Comprobando la gestión académica…</p>}
  {error&&<div className="ia-card" role="alert"><p>{error}</p><button type="button" onClick={()=>setReload(value=>value+1)}>Reintentar</button></div>}
  {!loading&&!error&&!ready&&<section className="ia-card" role="status"><h2>Gestión académica pendiente de habilitar</h2><p>Puedes consultar las materias y los temas actuales. Las altas, las modificaciones y las propuestas requieren completar la habilitación del área académica.</p></section>}
  {kind==='proposals'?(ready&&<ProposalQueue refreshKey={refreshKey}/>):<CatalogManagement key={kind} kind={kind} ready={ready&&!loading&&!error} refreshKey={refreshKey} onSaved={()=>setReload(value=>value+1)}/>}
 </>;
}
