import {useEffect,useState} from 'react';
import {useSearchParams} from 'react-router-dom';
import {adminService,type AdminHistoryPage} from '../../services/admin.service';
import {useInventoryRevision} from '../../hooks/useInventoryRevision';
const kinds:Record<string,string>={account:'Usuarios eliminados',data_cleanup:'Limpieza de datos',forum_post:'Publicaciones retiradas',forum_reply:'Respuestas retiradas',account_role:'Roles de cuentas',academic_validator:'Designación de profesores',account_restriction:'Suspensiones de cuentas',word_rule:'Filtro de palabras',subjects:'Materias',topics:'Temas de interés',catalog_proposal:'Propuestas de tutores'};
const actions:Record<string,string>={delete:'Eliminación',retire_synthetic_data:'Retirada de datos ficticios',centralize:'Inicialización de roles',grant:'Designación de profesor',assign_role:'Cambio de rol',suspend:'Suspensión de cuenta',restore:'Retirada de suspensión',save:'Actualización',create:'Creación',update:'Modificación',restrict:'Suspensión',revoke:'Retirada',approve:'Aprobación',reject:'Rechazo',changes_requested:'Correcciones solicitadas',designate:'Designación',remove:'Retirada'};
const roles:Record<string,string>={user:'Usuario',professor:'Profesor',admin:'Administrador'};
export default function AdminHistory({refreshKey}:{refreshKey:number}){
 const [params,setParams]=useSearchParams(),revision=useInventoryRevision();
 const kind=Object.hasOwn(kinds,params.get('kind')||'')?params.get('kind')!:'all';
 const [search,setSearch]=useState(''),[from,setFrom]=useState(''),[to,setTo]=useState(''),[page,setPage]=useState(1),[retry,setRetry]=useState(0);
 const [data,setData]=useState<AdminHistoryPage|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState('');
 useEffect(()=>{
  let live=true;setLoading(true);setError('');
  const timer=setTimeout(()=>{
   const start=from?new Date(from+'T00:00:00'):undefined,end=to?new Date(to+'T00:00:00'):undefined;
   if(end)end.setDate(end.getDate()+1);
   if(start&&end&&start>=end){setError('La fecha inicial debe ser anterior o igual a la final.');setData(null);setLoading(false);return;}
   adminService.history({kind,search,page,from:start?.toISOString(),to:end?.toISOString()}).then(value=>{if(live)setData(value);}).catch(cause=>{if(live){setError(cause instanceof Error?cause.message:'No pudimos cargar el historial.');setData(null);}}).finally(()=>{if(live)setLoading(false);});
  },200);return()=>{live=false;clearTimeout(timer);};
 },[kind,search,page,from,to,refreshKey,revision,retry]);
 return <section className="ia-card ia-admin-section"><h2>Historial de administración</h2><p>Cada decisión conserva quién la realizó, cuándo y su motivo.</p>
  <div className="ia-admin-filters">
   <label>Tipo de cambio<select className="ia-input" value={kind} onChange={event=>{const next=new URLSearchParams(params);next.set('kind',event.target.value);setParams(next);setPage(1);}}><option value="all">Todos los cambios</option>{Object.entries(kinds).map(([value,label])=><option value={value} key={value}>{label}</option>)}</select></label>
   <label>Buscar en los motivos<input type="search" className="ia-input" maxLength={100} value={search} onChange={event=>{setSearch(event.target.value);setPage(1);}}/></label>
   <label>Desde<input type="date" className="ia-input" value={from} onChange={event=>{setFrom(event.target.value);setPage(1);}}/></label>
   <label>Hasta<input type="date" className="ia-input" value={to} onChange={event=>{setTo(event.target.value);setPage(1);}}/></label>
  </div>
  {loading&&<p role="status">Consultando historial…</p>}{error&&<div role="alert"><p>{error}</p><button type="button" onClick={()=>setRetry(value=>value+1)}>Reintentar</button></div>}
  {!loading&&!error&&data&&<>
   {!data.items.length&&<p>No hay cambios que coincidan con estos filtros.</p>}
   {data.items.map(item=><article className="ia-admin-audit-entry" key={item.id}><h3>{actions[item.action]||'Decisión registrada'} · {kinds[item.entity_kind]||'Administración'}</h3><p><strong>{item.actor?.name||(item.actor_id?'Responsable no disponible':'Registro del sistema')}</strong> · {new Date(item.created_at).toLocaleString('es-CL')}</p>{item.target&&<p>Cuenta: {item.target.name} · {item.target.email}</p>}{item.beforeRole&&item.afterRole&&<p>{roles[item.beforeRole]||item.beforeRole} → {roles[item.afterRole]||item.afterRole}</p>}<p>{item.reason}</p></article>)}
   <div className="ia-admin-row"><span>{data.total} cambios · Página {data.page} de {Math.max(1,Math.ceil(data.total/data.pageSize))}</span><button type="button" disabled={page<=1} onClick={()=>setPage(value=>value-1)}>Anterior</button><button type="button" disabled={page*data.pageSize>=data.total} onClick={()=>setPage(value=>value+1)}>Siguiente</button></div>
  </>}
 </section>;
}
