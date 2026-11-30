import {useEffect,useState,type FormEvent} from 'react';
import {adminService,type WordRule,type WordRulePage} from '../../services/admin.service';
import {useInventoryRevision} from '../../hooks/useInventoryRevision';
import GovernancePending from './GovernancePending';

export default function WordRules({refreshKey}:{refreshKey:number}){
 const revision=useInventoryRevision();
 const [search,setSearch]=useState(''),[page,setPage]=useState(1),[reload,setReload]=useState(0);
 const [data,setData]=useState<WordRulePage|null>(null),[ready,setReady]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 const [editing,setEditing]=useState<WordRule|null|undefined>(undefined),[term,setTerm]=useState(''),[enabled,setEnabled]=useState(true),[reason,setReason]=useState('');
 useEffect(()=>{
  let active=true;setLoading(true);setError('');
  const timer=setTimeout(()=>{(async()=>{
   const status=await adminService.governance();if(!active)return;setReady(status.ready);if(!status.ready){setData(null);return;}
   const value=await adminService.wordRules(search,page);if(active)setData(value);
  })().catch(cause=>{if(active){setData(null);setError(cause instanceof Error?cause.message:'No pudimos cargar las reglas.');}}).finally(()=>{if(active)setLoading(false);});},200);
  return()=>{active=false;clearTimeout(timer);};
 },[search,page,reload,revision,refreshKey]);
 function edit(rule:WordRule|null){setEditing(rule);setTerm(rule?.term||'');setEnabled(rule?.enabled??true);setReason('');setMessage('');setError('');}
 async function save(event:FormEvent){
  event.preventDefault();if(busy||!ready)return;setBusy(true);setError('');
  try{await adminService.saveWordRule({...(editing?{id:editing.id,expected_version:editing.version}:{}),term,enabled,reason});setEditing(undefined);setMessage('La regla se guardó. Se aplicará a las nuevas publicaciones y modificaciones públicas.');setReload(value=>value+1);}
  catch(cause){setError(cause instanceof Error?cause.message:'No se pudo guardar la regla.');}finally{setBusy(false);}
 }
 return <section className="ia-card ia-admin-section" aria-busy={loading}>
  <div className="ia-admin-row"><h2>Expresiones restringidas</h2><button className="ia-btn-primary" type="button" disabled={!ready||loading||busy} onClick={()=>edit(null)}>Agregar expresión</button></div>
  <p>El filtro pide corregir el texto antes de publicar en foro, proyectos, recursos compartidos y talleres. Reconoce palabras completas y frases, sin distinguir mayúsculas ni tildes. No suspende cuentas automáticamente.</p>
  <p>Los mensajes privados y los borradores privados quedan fuera. Se revisa el texto escrito de la publicación, no el contenido dentro de archivos PDF, imágenes o videos.</p>
  {loading&&<p role="status">Actualizando reglas…</p>}
  {!loading&&!error&&!ready&&<GovernancePending/>}
  {message&&<p role="status">{message}</p>}
  {error&&<div role="alert"><p>{error}</p><button type="button" onClick={()=>setReload(value=>value+1)}>Reintentar</button></div>}
  {ready&&<>
   <label>Buscar expresión<input className="ia-input" type="search" value={search} maxLength={80} onChange={event=>{setSearch(event.target.value);setPage(1);}}/></label>
   {editing!==undefined&&<form className="ia-admin-form" onSubmit={save}><h3>{editing?'Editar regla':'Nueva expresión'}</h3>
    <label>Palabra o frase<input className="ia-input" required minLength={2} maxLength={80} value={term} onChange={event=>setTerm(event.target.value)}/></label>
    <label><input type="checkbox" checked={enabled} onChange={event=>setEnabled(event.target.checked)}/>Regla activa</label>
    <label>Motivo del cambio<textarea className="ia-input" required minLength={15} maxLength={2000} value={reason} onChange={event=>setReason(event.target.value)}/></label>
    <div className="ia-admin-row"><button className="ia-btn-primary" disabled={busy}>{busy?'Guardando…':'Guardar regla'}</button><button className="ia-btn-secondary" type="button" disabled={busy} onClick={()=>setEditing(undefined)}>Cancelar</button></div>
   </form>}
   {data&&!loading&&<><p>{data.total} reglas encontradas. Se permiten hasta 300 reglas activas.</p><div className="ia-admin-list">{data.items.map(rule=><article key={rule.id}><div><strong>{rule.term}</strong><p>{rule.enabled?'Activa':'Desactivada'} · versión {rule.version}</p></div><button type="button" className="ia-btn-secondary" disabled={busy} onClick={()=>edit(rule)}>Editar regla</button></article>)}</div>
    {!data.items.length&&<p>No hay expresiones registradas para esta búsqueda.</p>}
    <div className="ia-admin-row"><span>Página {data.page} de {Math.max(1,Math.ceil(data.total/data.pageSize))}</span><button type="button" disabled={page<=1||busy} onClick={()=>setPage(value=>value-1)}>Anterior</button><button type="button" disabled={page*data.pageSize>=data.total||busy} onClick={()=>setPage(value=>value+1)}>Siguiente</button></div>
   </>}
  </>}
 </section>;
}
