import {useEffect,useState} from 'react';
import {Link,useSearchParams} from 'react-router-dom';
import {useAuth} from '../../context/AuthContext';
import {useInventoryRevision} from '../../hooks/useInventoryRevision';
import {verificationService} from '../../services/verification.service';
import {academicService} from '../../services/academic.service';
import {tutoringService,type AvailableTutor} from '../../services/tutoring.service';
import type {TutorVerificationRequest} from '../../types/verification';
import {getUserDisplayName,formatAcademicLevel} from '../../utils/formatters';
import {professorDestinations} from '../../navigation/professorNavigation';
import AcademicReview from '../../components/academic/AcademicReview';
import AcademicCatalog from '../../components/academic/AcademicCatalog';
import Forum from '../forum/Forum';
import {InclusiveReviewQueue} from '../profile/components/InclusiveAccreditationSection';
import '../../styles/administration.css';

const resolved=(request:TutorVerificationRequest)=>['approved','rejected'].includes(request.status);
const statusLabels:Record<string,string>={approved:'Aprobada',rejected:'Rechazada',pending:'Pendiente',practical_evaluation:'Ejercicio asignado',under_review:'Entrega por revisar',requires_reevaluation:'Requiere correcciones'};

export default function ProfessorWorkspace() {
  const [params,setParams]=useSearchParams();
  const section=params.get('section')||'overview';
  const destination=professorDestinations.find(item=>item.section===section);
  const {user}=useAuth();
  const revision=useInventoryRevision();
  const [requests,setRequests]=useState<TutorVerificationRequest[]>([]),[tutors,setTutors]=useState<AvailableTutor[]>([]);
  const [catalogHistory,setCatalogHistory]=useState<Awaited<ReturnType<typeof academicService.history>>>([]);
  const [loading,setLoading]=useState(true),[error,setError]=useState(''),[reload,setReload]=useState(0);
  const [filterState,setFilterState]=useState({section,search:'',page:1});
  const search=filterState.section===section?filterState.search:'';
  const page=filterState.section===section?filterState.page:1;
  const setSearch=(value:string)=>setFilterState({section,search:value,page:1});
  const setPage=(value:number)=>setFilterState({section,search,page:value});
  const subjectId=params.get('subject')||'';
  // Each section loads only the sources it displays. A failed read never becomes an empty success.
  useEffect(()=>{
    if(!destination||['inclusion','subjects','forum'].includes(section))return;
    let active=true;setLoading(true);setError('');
    const load=async()=>{
      const tasks:Promise<void>[]=[];
      tasks.push(verificationService.getVerificationRequestsForValidator().then(value=>{if(active)setRequests(value);}));
      if(section==='history')tasks.push(academicService.history().then(value=>{if(active)setCatalogHistory(value);}));
      if(section==='tutors')tasks.push(tutoringService.getAvailableTutors().then(value=>{if(active)setTutors(value);}));
      const results=await Promise.allSettled(tasks);
      const failure=results.find(result=>result.status==='rejected');
      if(active&&failure?.status==='rejected')setError(failure.reason instanceof Error?failure.reason.message:'No pudimos cargar tu actividad académica.');
    };
    void load().catch(()=>{if(active)setError('No pudimos cargar tu actividad académica.');}).finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[section,Boolean(destination),revision,reload]);
  if(!destination)return <section className="ia-card"><h1>Sección no disponible</h1><p>Elige una sección de tu panel académico.</p><Link className="ia-btn-primary" to="/profesor">Volver al resumen</Link></section>;
  if(section==='forum')return <Forum embedded/>;
  const pending=requests.filter(item=>!resolved(item));
  const decisions=requests.filter(resolved);
  const filtered=requests.filter(item=>(!subjectId||item.subject_id===subjectId)&&(!params.get('request')||item.id===params.get('request')));
  const nextReview=pending.find(item=>item.tutor_id!==user!.id&&item.status==='under_review')||pending.find(item=>item.tutor_id!==user!.id&&!item.practical_exercise_title);
  const term=search.trim().toLocaleLowerCase('es');
  const matchingTutors=tutors.filter(tutor=>[getUserDisplayName(tutor.profile),...tutor.offeredSubjects.map(offer=>offer.subject?.name)].join(' ').toLocaleLowerCase('es').includes(term));
  const total=matchingTutors.length;
  const currentPage=Math.min(page,Math.max(1,Math.ceil(total/20)));
  const pageControls=<div className="ia-admin-row"><span>Página {currentPage} de {Math.max(1,Math.ceil(total/20))} · {total} resultados</span><div className="ia-admin-row"><button type="button" disabled={currentPage<=1} onClick={()=>setPage(currentPage-1)}>Anterior</button><button type="button" disabled={currentPage*20>=total} onClick={()=>setPage(currentPage+1)}>Siguiente</button></div></div>;
  return <div className="ia-admin ia-professor">
    <header className="ia-admin-page-heading"><div><span className="ia-admin-eyebrow">INTERAULA / PROFESOR</span><h1>{section==='overview'?'Tu panel académico':destination.label}</h1><p>{section==='overview'?'Organiza los contenidos y acompaña a los tutores para que enseñen cada vez mejor.':destination.description}</p></div><button type="button" className="ia-btn-secondary" disabled={loading&&!['inclusion','subjects'].includes(section)} onClick={()=>setReload(value=>value+1)}>Actualizar datos</button></header>
    {!['inclusion','subjects'].includes(section)&&loading&&<p role="status">Actualizando tu actividad académica…</p>}
    {!['inclusion','subjects'].includes(section)&&error&&<div className="ia-card" role="alert"><p>{error}</p><button type="button" onClick={()=>setReload(value=>value+1)}>Reintentar</button></div>}
    {section==='overview'&&<>
      {!loading&&!error&&<div className="ia-admin-stats">{[[pending.filter(item=>item.tutor_id!==user!.id).length,'Postulaciones pendientes'],[pending.filter(item=>item.status==='under_review'&&item.tutor_id!==user!.id).length,'Entregas por revisar'],[new Set(requests.map(item=>item.subject_id)).size,'Materias con solicitudes'],[decisions.length,'Solicitudes resueltas']].map(([count,label])=><div className="ia-card" key={label}><strong>{count}</strong><span>{label}</span></div>)}</div>}
      {!loading&&!error&&<section className="ia-card ia-academic-next"><span className="ia-admin-eyebrow">TU SIGUIENTE ACOMPAÑAMIENTO</span><h2>{nextReview?`${nextReview.status==='under_review'?'Dar retroalimentación':'Preparar una práctica'} · ${nextReview.subject?.name||'Materia'}`:'Abre nuevas oportunidades de aprendizaje'}</h2><p>{nextReview?`${getUserDisplayName(nextReview.tutor)} ${nextReview.status==='under_review'?'ya entregó su solución. Reconoce lo que logró e indica un siguiente paso concreto.':'necesita una actividad para demostrar y fortalecer sus conocimientos.'}`:'Organiza las materias y los temas que necesita la comunidad. Cuando lleguen propuestas o entregas, podrás acompañar su desarrollo desde aquí.'}</p><Link className="ia-btn-primary" to={nextReview?'/profesor?section=applications&request='+nextReview.id:'/profesor?section=subjects'}>{nextReview?'Continuar acompañamiento':'Organizar materias y temas'}</Link></section>}
      <section className="ia-admin-actions-grid" aria-label="Secciones del profesor">{professorDestinations.filter(item=>item.section!=='overview').map(item=><Link className="ia-card ia-admin-action-card" key={item.section} to={item.href}><h2>{item.label}</h2><p>{item.description}</p></Link>)}</section>
      <section className="ia-card ia-admin-role-note"><h2>Impulsa el crecimiento de tus tutores</h2><p>Gestiona las materias y los temas, escucha las propuestas de los tutores y transforma sus necesidades en actividades de práctica.</p><div className="ia-academic-principles"><div><h3>Preparar</h3><p>Define un objetivo y un ejercicio que permita observar cómo explica y resuelve el tutor.</p></div><div><h3>Acompañar</h3><p>Reconoce un avance, señala una mejora concreta y permite una nueva entrega.</p></div><div><h3>Potenciar</h3><p>Ayuda a ampliar sus aportes, compartir nuevas ideas y desarrollar un acompañamiento inclusivo.</p></div></div><p>Cada acreditación conserva sus evidencias y requiere revisión independiente. Administrar usuarios y convivencia corresponde a otro panel.</p></section>
    </>}
    {section==='subjects'&&<AcademicCatalog refreshKey={reload}/>}
    {section==='applications'&&<section className="ia-card ia-admin-section"><div className="ia-admin-row"><h2>Acompañamiento y postulaciones</h2>{(subjectId||params.get('request'))&&<button type="button" onClick={()=>{const next=new URLSearchParams(params);next.delete('subject');next.delete('request');setParams(next);}}>Ver todos los procesos</button>}</div><p>Ayuda a convertir cada entrega en aprendizaje: reconoce lo conseguido, explica qué necesita mejorar y propone el siguiente intento.</p>
      {!loading&&!error&&(filtered.filter(item=>!resolved(item)).length?filtered.filter(item=>!resolved(item)).map(item=><AcademicReview key={item.id+item.updated_at} item={item} userId={user!.id} onUpdated={()=>setReload(value=>value+1)}/>):<p>No hay postulaciones pendientes para esta selección.</p>)}
    </section>}
    {section==='tutors'&&<section className="ia-card ia-admin-section"><h2>Tutores disponibles en la comunidad</h2><label>Buscar tutor o materia<input className="ia-input" type="search" value={search} onChange={event=>setSearch(event.target.value)}/></label>
      {!loading&&!error&&<><div className="ia-admin-list">{matchingTutors.slice((currentPage-1)*20,currentPage*20).map(tutor=><article key={tutor.profile.id}><div><strong>{getUserDisplayName(tutor.profile)}</strong><p>{tutor.profile.institution||'Sin institución registrada'}</p><div className="ia-workspace-badges">{tutor.offeredSubjects.map(offer=><span key={offer.subject_id}>{offer.subject?.name||'Materia'} · {formatAcademicLevel(offer.level)}</span>)}</div></div></article>)}</div>{pageControls}</>}
      {!loading&&!error&&!matchingTutors.length&&<p>{tutors.length?'No hay tutores que coincidan con la búsqueda.':'No hay tutores acreditados disponibles en este momento.'}</p>}
    </section>}
    {section==='history'&&<><section className="ia-card ia-admin-section"><h2>Dictámenes de solicitudes visibles para tu cuenta</h2>{!loading&&!error&&(decisions.length?decisions.map(item=><article className="ia-admin-audit-entry" key={item.id}><h3>{item.subject?.name||'Materia'} · {getUserDisplayName(item.tutor)}</h3><p>{statusLabels[item.status]}{item.reviewed_at?' · '+new Date(item.reviewed_at).toLocaleString('es-CL'):''}</p><p>{item.reviewer_feedback||'Sin comentarios registrados.'}</p>{item.reviewer&&<p>Revisó: {getUserDisplayName(item.reviewer)}</p>}</article>):<p>Todavía no hay dictámenes disponibles para esta cuenta.</p>)}</section><section className="ia-card ia-admin-section"><h2>Aportes al catálogo académico</h2>{!loading&&!error&&(catalogHistory.length?catalogHistory.map(item=><article className="ia-admin-audit-entry" key={item.id}><p><strong>{item.action} · {item.entity_kind==='subjects'?'Materia':item.entity_kind==='topics'?'Tema de interés':'Propuesta de tutor'}</strong> · {new Date(item.created_at).toLocaleString('es-CL')}</p><p>{item.reason}</p></article>):<p>Todavía no hay cambios académicos registrados.</p>)}</section></>}
    {section==='inclusion'&&<InclusiveReviewQueue key={reload} userId={user!.id}/>}
  </div>;
}
