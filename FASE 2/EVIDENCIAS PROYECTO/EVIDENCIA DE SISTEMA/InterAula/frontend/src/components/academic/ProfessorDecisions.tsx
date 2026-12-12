import {useEffect,useState} from 'react';
import {verificationService} from '../../services/verification.service';
import type {TutorVerificationRequest} from '../../types/verification';
import {getUserDisplayName} from '../../utils/formatters';

export default function ProfessorDecisions({userId,refreshKey=0}:{userId:string;refreshKey?:number}){
 const [rows,setRows]=useState<TutorVerificationRequest[]>([]),[status,setStatus]=useState<'approved'|'rejected'>('approved'),[search,setSearch]=useState(''),[page,setPage]=useState(1),[loading,setLoading]=useState(true),[error,setError]=useState('');
 useEffect(()=>{let live=true;setLoading(true);setError('');verificationService.getOwnDecisions().then(value=>{if(live)setRows(value.filter(row=>row.reviewed_by===userId));}).catch(cause=>{if(live)setError(cause instanceof Error?cause.message:'No pudimos consultar tus dictámenes.');}).finally(()=>{if(live)setLoading(false);});return()=>{live=false;};},[userId,refreshKey]);
 const term=search.trim().toLocaleLowerCase('es');
 const filtered=rows.filter(row=>row.status===status&&(!term||(getUserDisplayName(row.tutor)+' '+row.subject?.name).toLocaleLowerCase('es').includes(term)));
 const currentPage=Math.min(page,Math.max(1,Math.ceil(filtered.length/20)));
 return <section className="ia-card ia-admin-section"><h2>Mis dictámenes de acreditación</h2>
  <div className="ia-admin-row">{(['approved','rejected'] as const).map(value=><button type="button" key={value} aria-pressed={status===value} className={status===value?'ia-btn-primary':'ia-btn-secondary'} onClick={()=>{setStatus(value);setPage(1);}}>{value==='approved'?'Aprobados por mí':'Rechazados por mí'} ({rows.filter(row=>row.status===value).length})</button>)}</div>
  <label>Buscar tutor o materia<input type="search" className="ia-input" value={search} onChange={event=>{setSearch(event.target.value);setPage(1);}}/></label>
  {loading&&<p role="status">Consultando tus revisiones…</p>}{error&&<p role="alert">{error}</p>}
  {!loading&&!error&&!filtered.length&&<p>No hay dictámenes propios para esta selección.</p>}
  {!loading&&!error&&filtered.slice((currentPage-1)*20,currentPage*20).map(row=><article className="ia-admin-audit-entry" key={row.id}>
   <h3>{getUserDisplayName(row.tutor)} · {row.subject?.name||'Materia'}</h3>
   <p>{row.status==='approved'?'Aprobado por mí':'Rechazado por mí'}{row.reviewed_at?' · '+new Date(row.reviewed_at).toLocaleString('es-CL'):''}</p>
   <p>{row.reviewer_feedback||'Sin comentarios registrados.'}</p>
  </article>)}
  {!loading&&!error&&filtered.length>20&&<div className="ia-admin-row"><button type="button" disabled={currentPage<=1} onClick={()=>setPage(currentPage-1)}>Anterior</button><span>Página {currentPage} de {Math.ceil(filtered.length/20)}</span><button type="button" disabled={currentPage*20>=filtered.length} onClick={()=>setPage(currentPage+1)}>Siguiente</button></div>}
 </section>;
}
