import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {useInventoryRevision} from '../../hooks/useInventoryRevision';
import type {CatalogEntry,CatalogPage} from '../../services/admin.service';
import {academicService} from '../../services/academic.service';

export default function Catalog({kind,onSaved,ready,refreshKey=0}:{kind:'subjects'|'topics';onSaved:()=>void;ready:boolean;refreshKey?:number}){
 const revision=useInventoryRevision();const [page,setPage]=useState(1),[search,setSearch]=useState(''),[reload,setReload]=useState(0);
 const [data,setData]=useState<CatalogPage|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
 const [editing,setEditing]=useState<CatalogEntry|null|undefined>(undefined),[form,setForm]=useState({id:'',name:'',category:'',aliases:'',reason:''});
 useEffect(()=>{let live=true;setLoading(true);setError('');const timer=setTimeout(()=>{academicService.catalog(kind,search,page).then(value=>{if(live)setData(value);}).catch(e=>{if(live){setData(null);setError(e.message);}}).finally(()=>{if(live)setLoading(false);});},200);return()=>{live=false;clearTimeout(timer);};},[kind,search,page,reload,revision,refreshKey]);
 function edit(item:CatalogEntry|null){setEditing(item);setForm({id:item?.id||'',name:item?.name||'',category:item?.category||'',aliases:item?.aliases?.join(', ')||'',reason:''});setError('');}
 async function save(event:React.FormEvent){event.preventDefault();if(busy||!ready)return;setBusy(true);setError('');try{
  await academicService.save(kind,{...(editing?{id:form.id}:{}),name:form.name,category:form.category||null,...(kind==='topics'?{aliases:form.aliases.split(',').map(s=>s.trim()).filter(Boolean)}:{}),...(editing?{expected_version:editing.catalog_version}:{}),reason:form.reason});
  setEditing(undefined);setReload(v=>v+1);onSaved();
 }catch(e){setError(e instanceof Error?e.message:'No se pudo guardar.');}finally{setBusy(false);}}
 return <section className="ia-card ia-admin-section"><div className="ia-admin-row"><h2>{kind==='subjects'?'Catálogo de materias':'Temas de intereses'}</h2><button type="button" className="ia-btn-primary" disabled={!ready||busy} onClick={()=>edit(null)}>{kind==='subjects'?'Agregar materia':'Agregar tema'}</button></div>
  <label>Buscar por nombre<input className="ia-input" value={search} onChange={e=>{setSearch(e.target.value);setPage(1);}}/></label>
  {error&&<p role="alert">{error} <button type="button" onClick={()=>setReload(v=>v+1)}>Reintentar</button></p>}
  {editing!==undefined&&<form className="ia-admin-form" onSubmit={save}><h3>{editing?'Editar registro':'Nuevo registro'}</h3>
   <label>Nombre<input className="ia-input" required minLength={2} maxLength={200} value={form.name} onChange={e=>setForm({...form,name:e.target.value})}/></label>
   <label>Categoría<input className="ia-input" required={kind==='topics'} maxLength={120} value={form.category} onChange={e=>setForm({...form,category:e.target.value})}/></label>
   {kind==='topics'&&<label>Palabras relacionadas, separadas por coma<input className="ia-input" value={form.aliases} onChange={e=>setForm({...form,aliases:e.target.value})}/></label>}
   <label>Motivo del cambio<textarea className="ia-input" required minLength={15} maxLength={2000} value={form.reason} onChange={e=>setForm({...form,reason:e.target.value})}/></label>
   <p>El registro aparecerá en los formularios. En las búsquedas aparecerá cuando tenga contenido o personas disponibles.</p>
   <div className="ia-admin-row"><button className="ia-btn-primary" disabled={busy}>{busy?'Guardando…':'Guardar cambio'}</button><button type="button" className="ia-btn-secondary" disabled={busy} onClick={()=>setEditing(undefined)}>Cancelar</button></div>
  </form>}
  {loading&&<p role="status">Actualizando catálogo…</p>}
  {data&&<><p>{data.total} registros coinciden con la búsqueda. Página {data.page} de {Math.max(1,Math.ceil(data.total/data.pageSize))}.</p><div className="ia-admin-list">{data.items.map(item=><article key={item.id}><div><strong>{item.name}</strong><p>{item.category||'Sin categoría'} · versión {item.catalog_version}</p></div><div className="ia-admin-user-actions">{kind==='subjects'&&<Link className="ia-btn-secondary" to={'/profesor?section=applications&subject='+encodeURIComponent(item.id)}>Ver postulaciones</Link>}<button type="button" className="ia-btn-secondary" disabled={!ready||busy} onClick={()=>edit(item)}>Editar</button></div></article>)}</div>
   <div className="ia-admin-row"><button type="button" disabled={page<=1||loading} onClick={()=>setPage(v=>v-1)}>Anterior</button><button type="button" disabled={page*data.pageSize>=data.total||loading} onClick={()=>setPage(v=>v+1)}>Siguiente</button></div></>}
 </section>;
}

