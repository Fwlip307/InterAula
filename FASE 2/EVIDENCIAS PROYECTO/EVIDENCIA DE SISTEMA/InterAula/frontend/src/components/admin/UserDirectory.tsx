import {useEffect,useState,type FormEvent} from 'react';
import {Link,useSearchParams} from 'react-router-dom';
import {adminService,type ManagedUserPage,type ManagedUser,type AccountRestriction} from '../../services/admin.service';
import {useInventoryRevision} from '../../hooks/useInventoryRevision';
import {useAuth} from '../../context/AuthContext';
import GovernancePending from './GovernancePending';
import {useWorkspaceAccess} from '../../context/WorkspaceAccessContext';

export default function UserDirectory({refreshKey}: {refreshKey: number}) {
  const {user}=useAuth();
  const {access}=useWorkspaceAccess();
  const revision=useInventoryRevision();
  const [params]=useSearchParams();
  const [role,setRole]=useState(params.get('role')||'all');
  const [search,setSearch]=useState(params.get('search')||''),[page,setPage]=useState(1),[retry,setRetry]=useState(0);
  const [data,setData]=useState<ManagedUserPage|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState('');
  const [action,setAction]=useState<{account:ManagedUser;restriction?:AccountRestriction}|null>(null),[reason,setReason]=useState(''),[days,setDays]=useState(7),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
  useEffect(()=>{
    let active=true;setLoading(true);setError('');
    const timer=setTimeout(()=>{adminService.users(search,page,role).then(value=>{if(active)setData(value);}).catch(cause=>{if(active){setError(cause instanceof Error?cause.message:'No pudimos cargar las cuentas.');setData(null);}}).finally(()=>{if(active)setLoading(false);});},200);
    return()=>{active=false;clearTimeout(timer);};
  },[search,page,role,retry,revision,refreshKey]);
  function beginAction(account:ManagedUser,restriction?:AccountRestriction){setAction({account,restriction});setReason('');setDays(7);setConfirmed(false);setError('');setMessage('');}
  async function apply(event:FormEvent){
    event.preventDefault();if(!action||busy||!confirmed||!data?.governanceReady)return;setBusy(true);setError('');
    try{
      if(action.restriction)await adminService.restore(action.restriction.id,{reason,confirmed:true});
      else await adminService.suspend(action.account.id,{days,reason,confirmed:true});
      setMessage(action.restriction?'La suspensión se retiró y quedó registrada en el historial.':'La suspensión se registró. La persona podrá consultar el motivo y solicitar una revisión.');
      setAction(null);setRetry(value=>value+1);
    }catch(cause){setError(cause instanceof Error?cause.message:'No se pudo completar la acción.');}finally{setBusy(false);}
  }
  return <section className="ia-card ia-admin-section" aria-busy={loading}>
    <h2>Cuentas de la comunidad</h2>
    <label>Buscar por nombre o correo<input className="ia-input" type="search" maxLength={254} value={search} onChange={event=>{setSearch(event.target.value);setPage(1);}}/></label>
    {access?.roleSource==='centralized'&&<label>Filtrar por rol<select className="ia-input" value={role} onChange={event=>{setRole(event.target.value);setPage(1);}}><option value="all">Todas las cuentas</option><option value="user">Usuarios</option><option value="tutor">Usuarios con acreditación de tutor</option><option value="professor">Profesores</option><option value="admin">Administradores</option></select></label>}
    <p>Profesor y Administrador son roles asignados. Tutor es una acreditación por materia de una cuenta de Usuario.</p>
    {loading&&<p role="status">Buscando cuentas…</p>}
    {message&&<p role="status">{message}</p>}
    {error&&<div role="alert"><p>{error}</p><button type="button" onClick={()=>setRetry(value=>value+1)}>Reintentar</button></div>}
    {data&&!data.governanceReady&&!loading&&<GovernancePending/>}
    {action&&<form className="ia-admin-form ia-admin-account-action" onSubmit={apply}>
      <h3>{action.restriction?'Retirar suspensión':'Suspender cuenta'} · {action.account.display_name||action.account.email}</h3>
      {!action.restriction&&<><label>Duración<select className="ia-input" value={days} onChange={event=>setDays(Number(event.target.value))}><option value={1}>1 día</option><option value={7}>7 días</option><option value={30}>30 días</option><option value={0}>Sin vencimiento automático</option></select></label><p>Se bloqueará el uso de la cuenta y se cancelarán sus reservas futuras afectadas. La persona conservará acceso al motivo y a la solicitud de revisión.</p></>}
      {action.restriction&&<p>Retirar la suspensión permite volver a usar la cuenta. Las reservas canceladas no se restablecen automáticamente.</p>}
      <label>Motivo de la decisión<textarea className="ia-input" required minLength={40} maxLength={2000} value={reason} onChange={event=>setReason(event.target.value)}/></label>
      <label><input type="checkbox" checked={confirmed} onChange={event=>setConfirmed(event.target.checked)}/>Revisé la cuenta seleccionada y confirmo esta decisión.</label>
      <div className="ia-admin-row"><button type="submit" className="ia-btn-primary" disabled={busy||!confirmed||reason.trim().length<40}>{busy?'Guardando…':action.restriction?'Confirmar retirada':'Confirmar suspensión'}</button><button type="button" className="ia-btn-secondary" disabled={busy} onClick={()=>setAction(null)}>Cancelar</button></div>
    </form>}
    {data&&!loading&&<><p>{data.total} cuentas encontradas. Página {data.page} de {Math.max(1,Math.ceil(data.total/data.pageSize))}.</p>
      <div className="ia-admin-list">{data.items.map(account=><article key={account.id}>
        <div className="ia-admin-user-detail"><strong>{account.display_name||[account.first_name,account.last_name].filter(Boolean).join(' ')||'Cuenta sin nombre'}</strong><p>{account.email}</p><p>{[account.institution,account.career].filter(Boolean).join(' · ')||'Sin institución o carrera registrada'}</p><div className="ia-workspace-badges"><span>{account.isAdmin?'Administrador':account.isProfessor?'Profesor':'Usuario'}</span>{!account.isAdmin&&!account.isProfessor&&account.isTutor&&<span>Tutor acreditado{account.verifiedSubjects?' · '+account.verifiedSubjects+' materias':''}</span>}</div>
          {data.governanceReady&&<p><strong>{account.restrictions?.length?'Cuenta suspendida':'Sin suspensión de cuenta'}</strong></p>}
          {account.restrictions?.map(restriction=><div className="ia-admin-restriction" key={restriction.id}><p>{restriction.reason}</p><p>{restriction.endsAt?'Hasta '+new Date(restriction.endsAt).toLocaleString('es-CL'):'Sin vencimiento automático'}</p>{restriction.appealed&&<p>La persona solicitó una revisión independiente.</p>}{restriction.canRevoke?<button type="button" className="ia-btn-secondary" disabled={busy} onClick={()=>beginAction(account,restriction)}>Retirar suspensión</button>:<p>Esta medida requiere revisión por otro responsable autorizado.</p>}</div>)}
        </div>
        <div className="ia-admin-user-actions">{(access?.roleSource==='centralized'||!account.isAdmin)&&account.id!==user?.id&&<Link className="ia-btn-secondary" to={'/admin?section=validators&email='+encodeURIComponent(account.email)}>{access?.roleSource==='centralized'?'Gestionar rol':account.isProfessor?'Revisar permiso docente':'Designar profesor'}</Link>}
          {!account.isAdmin&&account.id!==user?.id&&!account.restrictions?.length&&<button type="button" className="ia-btn-secondary" disabled={!data.governanceReady||busy} onClick={()=>beginAction(account)}>Suspender cuenta</button>}
        </div>
      </article>)}</div>
      {!data.items.length&&<p>No hay cuentas que coincidan con esta búsqueda.</p>}
      <div className="ia-admin-row"><button type="button" disabled={page<=1} onClick={()=>setPage(value=>value-1)}>Anterior</button><button type="button" disabled={page*data.pageSize>=data.total} onClick={()=>setPage(value=>value+1)}>Siguiente</button></div>
    </>}
  </section>;
}
