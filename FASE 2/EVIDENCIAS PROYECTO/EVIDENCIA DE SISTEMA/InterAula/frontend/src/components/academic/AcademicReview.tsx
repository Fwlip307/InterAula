import {useEffect,useState} from 'react';
import {verificationService} from '../../services/verification.service';
import type {TutorVerificationRequest} from '../../types/verification';

export default function AcademicReview({item,userId,onUpdated}:{item:TutorVerificationRequest;userId:string;onUpdated:()=>void}){
 const [notes,setNotes]=useState(''),[exercise,setExercise]=useState(''),[checked,setChecked]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[documentUrl,setDocumentUrl]=useState('');
 const self=item.tutor_id===userId;
 async function decide(status:'approved'|'rejected'|'requires_reevaluation'){setBusy(true);setError('');try{await verificationService.reviewVerificationRequest(item.id,{status,reviewer_feedback:notes,expected_updated_at:item.updated_at});onUpdated();}catch(e){setError(e instanceof Error?e.message:'No se pudo registrar el dictamen.');}finally{setBusy(false);}}
 useEffect(()=>{if(!documentUrl)return;const timer=setTimeout(()=>setDocumentUrl(''),110_000);return()=>clearTimeout(timer);},[documentUrl]);
 const statusLabels:Record<string,string>={pending:'Pendiente',practical_evaluation:'Ejercicio asignado',under_review:'Entrega por revisar',requires_reevaluation:'Requiere correcciones',approved:'Aprobada',rejected:'Rechazada'};
 return <article className="ia-admin-review"><h3>{item.subject?.name||'Materia'} · {item.tutor?.display_name||'Solicitante'}</h3><p>Estado: {statusLabels[item.status]||'En seguimiento'}</p>
  {self?<p>No puedes revisar tu propia solicitud. Necesita otro validador.</p>:<>
   {item.document_path&&(documentUrl?<a href={documentUrl} target="_blank" rel="noopener noreferrer">Abrir respaldo privado</a>:<button type="button" disabled={busy} onClick={async()=>{setError('');try{const url=await verificationService.getDocumentSignedUrl(item.document_path!,120);if(!url)throw Error('No se pudo abrir el respaldo.');setDocumentUrl(url);}catch(e){setError(e instanceof Error?e.message:'No se pudo abrir el respaldo.');}}}>Consultar respaldo privado</button>)}
   <p><strong>Ejercicio:</strong> {item.practical_exercise_title||'Pendiente de asignar'}</p><p><strong>Entrega:</strong> {item.practical_submission||'Todavía no entregada'}</p><p><strong>Defensa:</strong> {item.defense_notes||'Todavía no entregada'}</p>
   <label>Asignar ejercicio práctico<input className="ia-input" value={exercise} onChange={e=>setExercise(e.target.value)}/></label><button type="button" disabled={busy||exercise.trim().length<10} onClick={async()=>{setBusy(true);setError('');try{await verificationService.assignPracticalExercise(item.id,exercise,item.updated_at);onUpdated();}catch(e){setError(e instanceof Error?e.message:'No se pudo asignar.');}finally{setBusy(false);}}}>Asignar ejercicio</button>
   <label>Retroalimentación y siguiente paso<textarea className="ia-input" minLength={40} maxLength={2000} placeholder="Reconoce un logro, explica qué debe mejorar y propone una acción concreta para el siguiente intento." value={notes} onChange={e=>setNotes(e.target.value)}/></label>
   <label><input type="checkbox" checked={checked} onChange={e=>setChecked(e.target.checked)}/>Verifiqué el respaldo y revisé la entrega y su defensa.</label>
   <div className="ia-admin-row"><button type="button" className="ia-btn-primary" disabled={busy||!checked||notes.trim().length<40||!(item.document_path||item.assigned_validator_id===userId)||!item.practical_submission||!item.defense_notes} onClick={()=>void decide('approved')}>Aprobar materia</button><button type="button" disabled={busy||notes.trim().length<40} onClick={()=>void decide('requires_reevaluation')}>Solicitar correcciones</button><button type="button" disabled={busy||notes.trim().length<40} onClick={()=>void decide('rejected')}>Rechazar con motivo</button></div>
  </>}{error&&<p role="alert">{error}</p>}</article>;
}

