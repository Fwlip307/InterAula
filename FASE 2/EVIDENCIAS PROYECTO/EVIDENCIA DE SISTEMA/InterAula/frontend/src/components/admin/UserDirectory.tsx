import {useEffect,useRef,useState,type FormEvent} from 'react';
import {Link,useSearchParams} from 'react-router-dom';
import {adminService,type ManagedUserPage,type ManagedUser,type AccountRestriction} from '../../services/admin.service';
import {useInventoryRevision} from '../../hooks/useInventoryRevision';
import {useAuth} from '../../context/AuthContext';
import {useWorkspaceAccess} from '../../context/WorkspaceAccessContext';
import {formatBanDuration} from '../../utils/banDuration';
import AccountRoleManagement from './AccountRoleManagement';

export default function UserDirectory({refreshKey}:{refreshKey:number}){
 const {user}=useAuth(),{access}=useWorkspaceAccess(),revision=useInventoryRevision(),[params]=useSearchParams();
 const [role,setRole]=useState(params.get('role')||'all'),[search,setSearch]=useState(params.get('search')||params.get('email')||''),[page,setPage]=useState(1),[retry,setRetry]=useState(0);
 const [data,setData]=useState<ManagedUserPage|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState('');
 const [deleting,setDeleting]=useState<ManagedUser|null>(null),[deleteReady,setDeleteReady]=useState(false),[deleteError,setDeleteError]=useState('');
 const [banAction,setBanAction]=useState<{account:ManagedUser;restriction?:AccountRestriction}|null>(null);
 const [banDays,setBanDays]=useState<0|1|7|30>(7),[banReason,setBanReason]=useState(''),[banConfirmed,setBanConfirmed]=useState(false);
 const [reason,setReason]=useState(''),[confirmationEmail,setConfirmationEmail]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[actionError,setActionError]=useState('');
 const actionHeading=useRef<HTMLHeadingElement>(null);
 const banHeading=useRef<HTMLHeadingElement>(null);
 useEffect(()=>{
  let live=true;setLoading(true);setError('');
  const timer=setTimeout(()=>{adminService.users(search,page,role).then(value=>{if(live)setData(value);}).catch(cause=>{if(live){setError(cause instanceof Error?cause.message:'No pudimos cargar las cuentas.');}}).finally(()=>{if(live)setLoading(false);});},200);
  return()=>{live=false;clearTimeout(timer);};
 },[search,page,role,retry,revision,refreshKey]);
 useEffect(()=>{let live=true;setDeleteReady(false);setDeleteError('');adminService.deletionContext().then(value=>{if(live)setDeleteReady(value.ready);}).catch(()=>{if(live)setDeleteError('No pudimos comprobar la eliminación de cuentas. Actualiza los datos para reintentar.');});return()=>{live=false;};},[refreshKey]);
 useEffect(()=>{if(deleting)actionHeading.current?.focus();},[deleting]);
 useEffect(()=>{if(banAction)banHeading.current?.focus();},[banAction]);
 useEffect(()=>{const email=params.get('email');if(email){setSearch(email);setPage(1);}},[params]);
 function updateRole(id:string,role:'user'|'professor'|'admin'){setData(previous=>previous?{...previous,items:previous.items.map(account=>account.id===id?{...account,role,isAdmin:role==='admin',isProfessor:role==='professor'}:account)}:previous);}
 function beginDelete(account:ManagedUser){if(busy)return;setBanAction(null);setDeleting(account);setActionError('');setReason('');setConfirmationEmail('');setError('');setMessage('');}
 function beginBan(account:ManagedUser,restriction?:AccountRestriction){if(busy)return;setDeleting(null);setBanAction({account,restriction});setBanDays(7);setBanReason('');setBanConfirmed(false);setActionError('');setError('');setMessage('');}
 async function remove(event:FormEvent){
  event.preventDefault();if(!deleting||busy||!deleteReady||confirmationEmail.trim().toLowerCase()!==deleting.email.toLowerCase()||reason.trim().length<30)return;
  setBusy(true);setError('');
  try{
   await adminService.deleteAccount(deleting.id,{email:deleting.email,expected_role:deleting.role||(deleting.isAdmin?'admin':deleting.isProfessor?'professor':'user'),reason,confirmed:true});
   setActionError('');setMessage('Usuario eliminado. La decisión quedó registrada en el historial.');setDeleting(null);setPage(1);setRetry(value=>value+1);
  }catch(cause){setActionError(cause instanceof Error?cause.message:'No pudimos eliminar la cuenta.');setDeleting(null);setRetry(value=>value+1);}
  finally{setBusy(false);}
 }
 async function applyBan(event:FormEvent){
  event.preventDefault();if(!banAction||busy||!banConfirmed||banReason.trim().length<40||!data?.governanceReady)return;
  setBusy(true);setActionError('');setMessage('');
  try{
   if(banAction.restriction){
    await adminService.restore(banAction.restriction.id,{reason:banReason.trim(),confirmed:true});
    setMessage('Ban retirado correctamente. El usuario ya puede volver a entrar a InterAula.');
   }else{
    await adminService.suspend(banAction.account.id,{days:banDays,reason:banReason.trim(),confirmed:true});
    const durLabel=banDays===0?'permanente':banDays===1?'1 día':banDays===7?'1 semana (7 días)':'1 mes (30 días)';
    setMessage(`Usuario baneado (${durLabel}). Al entrar verá la duración, el motivo y la opción de apelar.`);
   }
   setBanAction(null);setRetry(value=>value+1);
  }catch(cause){setActionError(cause instanceof Error?cause.message:'No pudimos completar la acción de suspensión.');}
  finally{setBusy(false);}
 }
 return <section className="ia-card ia-admin-section" aria-busy={loading}>
  <h2>Cuentas de la comunidad</h2>
  <p>Desde aquí puedes cambiar el rol, banear o quitar el ban de una cuenta, o eliminar usuarios.</p>
  <label>Buscar por nombre o correo<input className="ia-input" type="search" maxLength={254} value={search} onChange={event=>{setSearch(event.target.value);setPage(1);}}/></label>
  {access?.roleSource==='centralized'&&<label>Filtrar por rol<select className="ia-input" value={role} onChange={event=>{setRole(event.target.value);setPage(1);}}><option value="all">Todas las cuentas</option><option value="user">Usuarios</option><option value="tutor">Usuarios con acreditación de tutor</option><option value="professor">Profesores</option><option value="admin">Administradores</option></select></label>}
  <p>Profesor y Administrador son roles asignados. Tutor es una acreditación por materia de una cuenta de Usuario.</p>
  {!deleteReady&&<p role="status">{deleteError||'La eliminación de cuentas está pendiente de habilitar en la base de datos. La edición de roles y suspensiones siguen disponibles.'}</p>}
  {loading&&<p role="status">Buscando cuentas…</p>}{message&&<p role="status">{message}</p>}
  {error&&<div role="alert"><p>{error}</p><button type="button" onClick={()=>setRetry(value=>value+1)}>Reintentar</button></div>}
  {actionError&&<p role="alert">{actionError}</p>}
  {banAction&&<form className="ia-admin-form ia-admin-account-action" onSubmit={applyBan}>
   <h3 ref={banHeading} tabIndex={-1}>{banAction.restriction?'Quitar ban / Retirar suspensión':'Banear usuario'} · {banAction.account.display_name||banAction.account.email}</h3>
   {!banAction.restriction?<>
    <label>Duración del ban<select className="ia-input" disabled={busy} value={banDays} onChange={event=>setBanDays(Number(event.target.value) as 0|1|7|30)}><option value={1}>1 día</option><option value={7}>1 semana (7 días)</option><option value={30}>1 mes (30 días)</option><option value={0}>Permanente (sin vencimiento automático)</option></select></label>
    <p>Se bloqueará el acceso de la cuenta y se cancelarán sus reservas futuras afectadas. Al ingresar, la persona verá la duración exacta del ban, el motivo y un formulario directo para apelar.</p>
   </>:<p>Al retirar el ban, la cuenta recupera inmediatamente el acceso a la plataforma. Esta acción queda registrada en el historial.</p>}
   <label>Motivo de la decisión ({banReason.trim().length} / 40 caracteres mínimos)<textarea className="ia-input" required minLength={40} maxLength={2000} disabled={busy} placeholder="Indica el motivo claro de la suspensión o levantamiento..." value={banReason} onChange={event=>setBanReason(event.target.value)}/></label>
   <label><input type="checkbox" checked={banConfirmed} disabled={busy} onChange={event=>setBanConfirmed(event.target.checked)}/>Revisé la cuenta seleccionada y confirmo esta decisión.</label>
   <div className="ia-admin-row"><button type="submit" className="ia-btn-primary" disabled={busy||!banConfirmed||banReason.trim().length<40}>{busy?'Guardando…':banAction.restriction?'Confirmar quitar ban':'Confirmar ban'}</button><button type="button" className="ia-btn-secondary" disabled={busy} onClick={()=>setBanAction(null)}>Cancelar</button></div>
  </form>}
  {deleting&&<form className="ia-admin-form ia-admin-account-action" onSubmit={remove}>
   <h3 ref={actionHeading} tabIndex={-1}>Eliminar usuario · {deleting.display_name||deleting.email}</h3>
   <p>Se eliminarán el acceso, el perfil y sus datos propios asociados. Esta acción es permanente. Si existen actividades compartidas, archivos o registros que deben conservarse, la eliminación se bloqueará para revisarlos primero.</p>
   <label>Motivo de la eliminación<textarea className="ia-input" required minLength={30} maxLength={2000} disabled={busy} value={reason} onChange={event=>setReason(event.target.value)}/></label>
   <label>Escribe {deleting.email} para confirmar<input className="ia-input" type="email" required maxLength={254} autoComplete="off" disabled={busy} value={confirmationEmail} onChange={event=>setConfirmationEmail(event.target.value)}/></label>
   <div className="ia-admin-row"><button type="submit" className="ia-btn-primary" disabled={busy||!deleteReady||reason.trim().length<30||confirmationEmail.trim().toLowerCase()!==deleting.email.toLowerCase()}>{busy?'Eliminando…':'Confirmar eliminación'}</button><button type="button" className="ia-btn-secondary" disabled={busy} onClick={()=>setDeleting(null)}>Cancelar</button></div>
  </form>}
  {data&&<><p>{data.total} cuentas encontradas. Página {data.page} de {Math.max(1,Math.ceil(data.total/data.pageSize))}.</p>
   <div className="ia-admin-list">{data.items.map(account=>{
    const activeBan=account.restrictions?.[0]||null;
    const banInfo=activeBan?formatBanDuration(activeBan.startsAt,activeBan.endsAt):null;
    return <article key={account.id}>
     <div className="ia-admin-user-detail"><strong>{account.display_name||[account.first_name,account.last_name].filter(Boolean).join(' ')||'Cuenta sin nombre'}</strong><p>{account.email}</p>
      <div className="ia-workspace-badges"><span>{account.isAdmin?'Administrador':account.isProfessor?'Profesor':'Usuario'}</span>{!account.isAdmin&&!account.isProfessor&&account.isTutor&&<span>Tutor acreditado{account.verifiedSubjects?' · '+account.verifiedSubjects+' materias':''}</span>}{activeBan&&banInfo&&<span>Baneado · {banInfo.label}</span>}</div>
      {activeBan&&banInfo&&<div className="ia-admin-restriction">
       <p><strong>{banInfo.isPermanent?'Ban permanente':`Hasta ${banInfo.endsAtFormatted}`}</strong>{banInfo.remainingText?` · ${banInfo.remainingText}`:''}</p>
       <p>{activeBan.reason}</p>
       {activeBan.appealed&&<p>El usuario envió una apelación. <Link to={'/admin?section=incidents&case='+encodeURIComponent(activeBan.caseId)}>Ver apelación en Reportes</Link></p>}
      </div>}
     </div>
     <div className="ia-admin-user-actions">{account.id===user?.id?<p>Tu cuenta actual</p>:<><AccountRoleManagement account={account} disabled={busy||access?.roleSource!=='centralized'} onSaved={role=>updateRole(account.id,role)} onRefresh={()=>setRetry(value=>value+1)}/>
      {!account.isAdmin&&!activeBan&&<button type="button" className="ia-btn-secondary" disabled={busy||!data.governanceReady} onClick={()=>beginBan(account)}>Banear usuario</button>}
      {activeBan&&activeBan.canRevoke&&<button type="button" className="ia-btn-secondary" disabled={busy||!data.governanceReady} onClick={()=>beginBan(account,activeBan)}>Quitar ban</button>}
      {activeBan&&!activeBan.canRevoke&&<Link className="ia-btn-secondary" to={'/admin?section=incidents&case='+encodeURIComponent(activeBan.caseId)}>Revisar apelación</Link>}
      <button type="button" className="ia-btn-secondary" disabled={busy||!deleteReady||access?.roleSource!=='centralized'} onClick={()=>beginDelete(account)}>Eliminar usuario</button></>}</div>
    </article>;
   })}</div>
   {!data.items.length&&<p>No hay cuentas que coincidan con esta búsqueda.</p>}
   <div className="ia-admin-row"><button type="button" disabled={busy||page<=1} onClick={()=>setPage(value=>value-1)}>Anterior</button><button type="button" disabled={busy||page*data.pageSize>=data.total} onClick={()=>setPage(value=>value+1)}>Siguiente</button></div>
  </>}
 </section>;
}
