import {useEffect,useState} from 'react';
import {verificationService} from '../../../services/verification.service';
import {useInventoryRevision} from '../../../hooks/useInventoryRevision';
import type {TutorVerificationRequest} from '../../../types/verification';
const labels:Record<string,string>={pending:'Esperando revisión',practical_evaluation:'Ejercicio asignado',under_review:'Entrega en revisión',requires_reevaluation:'Necesita correcciones',rejected:'Solicitud rechazada'};
function Submission({item,onSaved}:{item:TutorVerificationRequest;onSaved:()=>void}){
 const [submission,setSubmission]=useState(item.practical_submission||''),[defense,setDefense]=useState(item.defense_notes||''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function submit(event:React.FormEvent){event.preventDefault();if(busy)return;setBusy(true);setError('');try{await verificationService.submitPracticalEvaluation(item.id,{practical_submission:submission,defense_notes:defense});onSaved();}catch(e){setError(e instanceof Error?e.message:'No pudimos enviar la entrega.');}finally{setBusy(false);}}
 return <article style={{border:'1px solid var(--ia-border)',borderRadius:10,padding:16,display:'grid',gap:12}}><h4 style={{margin:0}}>{item.subject?.name||'Materia'} · {labels[item.status]||item.status}</h4>
  {item.reviewer_feedback&&<p><strong>Respuesta del validador:</strong> {item.reviewer_feedback}</p>}
  {item.practical_exercise_title?<><p><strong>Ejercicio:</strong> {item.practical_exercise_title}</p>{item.status!=='rejected'&&<form onSubmit={submit} style={{display:'grid',gap:12}}>
   <label>Tu entrega<textarea className="ia-input" required minLength={5} maxLength={10000} value={submission} onChange={e=>setSubmission(e.target.value)} disabled={busy}/></label>
   <label>Explica cómo llegaste a la solución<textarea className="ia-input" required minLength={5} maxLength={10000} value={defense} onChange={e=>setDefense(e.target.value)} disabled={busy}/></label>
   <button className="ia-btn-primary" disabled={busy||submission.trim().length<5||defense.trim().length<5}>{busy?'Enviando…':'Enviar para revisión'}</button>
  </form>}</>:<p>El validador debe revisar tu respaldo y asignar el ejercicio antes de que puedas entregar la solución.</p>}
  {error&&<p role="alert">{error}</p>}
 </article>;
}
export default function VerificationRequestsSection(){
 const revision=useInventoryRevision();const [requests,setRequests]=useState<TutorVerificationRequest[]|null>(null),[error,setError]=useState(''),[reload,setReload]=useState(0);
 useEffect(()=>{let live=true;setError('');verificationService.getMyVerificationRequests().then(rows=>{if(live)setRequests(rows.filter(item=>item.status!=='approved'));}).catch(()=>{if(live)setError('No pudimos cargar el seguimiento de tus solicitudes.');});return()=>{live=false;};},[revision,reload]);
 if(requests?.length===0&&!error)return null;
 return <section className="ia-card" style={{display:'grid',gap:16}}><h3>Mis solicitudes de acreditación{requests?` (${requests.length})`:''}</h3>
  {error?<p role="alert">{error} <button type="button" onClick={()=>setReload(v=>v+1)}>Reintentar</button></p>:!requests?<p role="status">Cargando tus solicitudes…</p>:requests.map(item=><Submission key={item.id+item.updated_at} item={item} onSaved={()=>setReload(v=>v+1)}/>)}
 </section>;
}
