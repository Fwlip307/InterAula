import {useEffect,useState,type FormEvent} from 'react';
import {academicService,PROPOSAL_LABELS,type CatalogProposal,type CatalogKind} from '../../services/academic.service';
import {useInventoryRevision} from '../../hooks/useInventoryRevision';

export default function TutorCatalogContributions(){
 const revision=useInventoryRevision();
 const [permission,setPermission]=useState<{ready:boolean;canPropose:boolean}|null>(null),[items,setItems]=useState<CatalogProposal[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[reload,setReload]=useState(0),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 const [editing,setEditing]=useState<CatalogProposal|null|undefined>(undefined),[kind,setKind]=useState<CatalogKind>('subjects'),[name,setName]=useState(''),[category,setCategory]=useState(''),[aliases,setAliases]=useState(''),[reason,setReason]=useState('');
 useEffect(()=>{let active=true;setLoading(true);setError('');(async()=>{const status=await academicService.contributionStatus();if(active)setPermission(status);if(status.ready){const proposals=await academicService.mine();if(active)setItems(proposals);}})().catch(cause=>{if(active)setError(cause instanceof Error?cause.message:'No pudimos cargar tus propuestas.');}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[revision,reload]);
 function edit(item:CatalogProposal|null){setEditing(item);setKind(item?.kind||'subjects');setName(item?.name||'');setCategory(item?.category||'');setAliases(item?.aliases.join(', ')||'');setReason(item?.reason||'');setMessage('');setError('');}
 async function submit(event:FormEvent){event.preventDefault();if(busy||!permission?.canPropose)return;setBusy(true);setError('');try{await academicService.submit({...(editing?{id:editing.id,expected_version:editing.version}:{}),kind,name,category:category||null,aliases:aliases.split(',').map(value=>value.trim()).filter(Boolean),reason});setEditing(undefined);setMessage('Tu propuesta se envió a administración. Podrás consultar su orientación aquí.');setReload(value=>value+1);}catch(cause){setError(cause instanceof Error?cause.message:'No se pudo enviar la propuesta.');}finally{setBusy(false);}}
 return <details className="ia-card ia-tutor-contributions"><summary>Contribuir a las materias y los temas de la comunidad</summary><div className="ia-admin-section">
  <p>Como tutor acreditado puedes proponer una materia o un tema que haga falta y explicar cómo ayudaría a aprender. Administración revisará la propuesta y podrá orientarte para mejorarla.</p>
  {loading&&<p role="status">Consultando tus aportes…</p>}
  {error&&<div role="alert"><p>{error}</p><button type="button" onClick={()=>setReload(value=>value+1)}>Reintentar</button></div>}
  {!loading&&permission&&!permission.ready&&<p role="status">Las propuestas académicas todavía están pendientes de habilitar. Puedes seguir practicando y trabajando en tus acreditaciones.</p>}
  {!loading&&permission?.ready&&!permission.canPropose&&<p>Para enviar propuestas necesitas al menos una materia acreditada y mantener habilitada tu participación en la comunidad.</p>}
  {message&&<p role="status">{message}</p>}
  {permission?.ready&&permission.canPropose&&<button type="button" className="ia-btn-secondary" disabled={busy} onClick={()=>edit(null)}>Proponer materia o tema</button>}
  {editing!==undefined&&<form className="ia-admin-form" onSubmit={submit}><h3>{editing?'Mejorar mi propuesta':'Mi aporte a la comunidad'}</h3>
   <label>Quiero proponer<select className="ia-input" value={kind} disabled={!!editing||busy} onChange={event=>setKind(event.target.value as CatalogKind)}><option value="subjects">Una materia</option><option value="topics">Un tema de interés</option></select></label>
   <label>Nombre<input className="ia-input" required minLength={2} maxLength={200} value={name} onChange={event=>setName(event.target.value)}/></label>
   <label>Área o categoría<input className="ia-input" required={kind==='topics'} maxLength={120} value={category} onChange={event=>setCategory(event.target.value)}/></label>
   {kind==='topics'&&<label>Palabras relacionadas, separadas por coma<input className="ia-input" value={aliases} onChange={event=>setAliases(event.target.value)}/></label>}
   <label>¿Qué necesidad resuelve y cómo ayudaría a aprender?<textarea className="ia-input" required minLength={20} maxLength={2000} value={reason} onChange={event=>setReason(event.target.value)}/></label>
   <div className="ia-admin-row"><button className="ia-btn-primary" disabled={busy||!permission?.canPropose}>{busy?'Enviando…':'Enviar a administración'}</button><button className="ia-btn-secondary" type="button" disabled={busy} onClick={()=>setEditing(undefined)}>Cancelar</button></div>
  </form>}
  {permission?.ready&&items.length>0&&<div className="ia-admin-list">{items.map(item=><article key={item.id}><div><strong>{item.name}</strong><p>{PROPOSAL_LABELS[item.status]}</p>{item.reviewer_feedback&&<p><strong>Respuesta de administración:</strong> {item.reviewer_feedback}</p>}</div>{permission.canPropose&&['pending','changes_requested'].includes(item.status)&&<button type="button" className="ia-btn-secondary" disabled={busy} onClick={()=>edit(item)}>Mejorar propuesta</button>}</article>)}</div>}
  <p>Proponer o incorporar un contenido no concede una acreditación ni un nivel de tutor.</p>
 </div></details>;
}
