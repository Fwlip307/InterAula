import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {workshopService} from '../../services/workshop.service';
import type {TutoringWorkshop} from '../../types/tutoring';
import {getUserDisplayName} from '../../utils/formatters';

export default function ProfessorWorkshops({refreshKey=0}:{refreshKey?:number}){
 const [rows,setRows]=useState<TutoringWorkshop[]>([]),[ready,setReady]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState('');
 useEffect(()=>{
  let live=true;setLoading(true);setError('');
  Promise.all([workshopService.getUpcomingWorkshops(),workshopService.professorContext()]).then(([workshops,context])=>{
   if(live){setRows(workshops.filter(row=>['scheduled','in_progress'].includes(row.status)));setReady(context.ready);}
  }).catch(cause=>{if(live)setError(cause instanceof Error?cause.message:'No pudimos consultar los talleres.');}).finally(()=>{if(live)setLoading(false);});
  return()=>{live=false;};
 },[refreshKey]);
 return <section className="ia-card ia-admin-section"><h2>Talleres programados y en vivo</h2>
  <p>Entra como profesor colaborador. No necesitas inscribirte y no ocupas cupos de estudiante.</p>
  {loading&&<p role="status">Consultando talleres…</p>}{error&&<p role="alert">{error}</p>}
  {!loading&&!error&&!ready&&<p role="status">El acceso docente a las salas está pendiente de habilitar. Puedes consultar los talleres disponibles.</p>}
  {!loading&&!error&&!rows.length&&<p>No hay talleres programados o en curso.</p>}
  <div className="ia-admin-list">{!loading&&!error&&rows.map(row=><article key={row.id}><div>
   <h3>{row.title}</h3><p>{row.subject?.name||'Materia'} · {row.status==='in_progress'?'En vivo':'Programado'}</p>
   <p>{new Date(row.scheduled_at).toLocaleString('es-CL')} · Tutor: {getUserDisplayName(row.tutor)}</p>
   {ready?<Link className="ia-btn-primary" to={'/tutoring/room/'+encodeURIComponent(row.id)}>Entrar como profesor</Link>:<button type="button" disabled>Acceso docente pendiente</button>}
  </div></article>)}</div>
 </section>;
}
