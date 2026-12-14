import {useEffect,useRef,useState,type FormEvent} from 'react';
import {useSearchParams} from 'react-router-dom';
import {adminService,type ManagedUserPage,type ManagedUser} from '../../services/admin.service';
import {useInventoryRevision} from '../../hooks/useInventoryRevision';
import {useAuth} from '../../context/AuthContext';
import {useWorkspaceAccess} from '../../context/WorkspaceAccessContext';
import AccountRoleManagement from './AccountRoleManagement';

export default function UserDirectory({refreshKey}:{refreshKey:number}){
 const {user}=useAuth(),{access}=useWorkspaceAccess(),revision=useInventoryRevision(),[params,setParams]=useSearchParams();
 const [role,setRole]=useState(params.get('role')||'all'),[search,setSearch]=useState(params.get('search')||''),[page,setPage]=useState(1),[retry,setRetry]=useState(0);
 const [data,setData]=useState<ManagedUserPage|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState('');
 const [editingEmail,setEditingEmail]=useState(params.get('email')||''),[deleting,setDeleting]=useState<ManagedUser|null>(null),[deleteReady,setDeleteReady]=useState(false),[deleteError,setDeleteError]=useState('');
 const [reason,setReason]=useState(''),[confirmationEmail,setConfirmationEmail]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[actionError,setActionError]=useState('');
 const actionHeading=useRef<HTMLHeadingElement>(null);
 useEffect(()=>{
  let live=true;setLoading(true);setError('');
  const timer=setTimeout(()=>{adminService.users(search,page,role).then(value=>{if(live)setData(value);}).catch(cause=>{if(live){setError(cause instanceof Error?cause.message:'No pudimos cargar las cuentas.');setData(null);}}).finally(()=>{if(live)setLoading(false);});},200);
  return()=>{live=false;clearTimeout(timer);};
 },[search,page,role,retry,revision,refreshKey]);
 useEffect(()=>{let live=true;setDeleteReady(false);setDeleteError('');adminService.deletionContext().then(value=>{if(live)setDeleteReady(value.ready);}).catch(()=>{if(live)setDeleteError('No pudimos comprobar la eliminación de cuentas. Actualiza los datos para reintentar.');});return()=>{live=false;};},[refreshKey]);
 useEffect(()=>{if(deleting)actionHeading.current?.focus();},[deleting]);
 useEffect(()=>{setEditingEmail(params.get('email')||'');},[params]);
 function closeEditor(){setEditingEmail('');if(params.has('email')){const next=new URLSearchParams(params);next.delete('email');setParams(next,{replace:true});}}
 function edit(account:ManagedUser){if(busy)return;setDeleting(null);setActionError('');setMessage('');setEditingEmail(account.email);}
 function beginDelete(account:ManagedUser){if(busy)return;closeEditor();setDeleting(account);setActionError('');setReason('');setConfirmationEmail('');setError('');setMessage('');}
 async function remove(event:FormEvent){
  event.preventDefault();if(!deleting||busy||!deleteReady||confirmationEmail.trim().toLowerCase()!==deleting.email.toLowerCase()||reason.trim().length<30)return;
  setBusy(true);setError('');
  try{
   await adminService.deleteAccount(deleting.id,{email:deleting.email,expected_role:deleting.role||(deleting.isAdmin?'admin':deleting.isProfessor?'professor':'user'),reason,confirmed:true});
   setActionError('');setMessage('Usuario eliminado. La decisión quedó registrada en el historial.');setDeleting(null);setPage(1);setRetry(value=>value+1);
  }catch(cause){setActionError(cause instanceof Error?cause.message:'No pudimos eliminar la cuenta.');setDeleting(null);setRetry(value=>value+1);}
  finally{setBusy(false);}
 }
 return <section className="ia-card ia-admin-section" aria-busy={loading}>
  <h2>Cuentas de la comunidad</h2>
  <p>Desde aquí puedes editar el rol o eliminar una cuenta. Los datos personales se muestran solo para identificar a la persona.</p>
  <label>Buscar por nombre o correo<input className="ia-input" type="search" maxLength={254} value={search} onChange={event=>{setSearch(event.target.value);setPage(1);}}/></label>
  {access?.roleSource==='centralized'&&<label>Filtrar por rol<select className="ia-input" value={role} onChange={event=>{setRole(event.target.value);setPage(1);}}><option value="all">Todas las cuentas</option><option value="user">Usuarios</option><option value="tutor">Usuarios con acreditación de tutor</option><option value="professor">Profesores</option><option value="admin">Administradores</option></select></label>}
  <p>Profesor y Administrador son roles asignados. Tutor es una acreditación por materia de una cuenta de Usuario.</p>
  {!deleteReady&&<p role="status">{deleteError||'La eliminación de cuentas está pendiente de habilitar en la base de datos. La edición de roles sigue disponible.'}</p>}
  {loading&&<p role="status">Buscando cuentas…</p>}{message&&<p role="status">{message}</p>}
  {error&&<div role="alert"><p>{error}</p><button type="button" onClick={()=>setRetry(value=>value+1)}>Reintentar</button></div>}
  {actionError&&<p role="alert">{actionError}</p>}
  {editingEmail&&<AccountRoleManagement key={editingEmail} email={editingEmail} onSaved={()=>setRetry(value=>value+1)} onClose={closeEditor}/>}
  {deleting&&<form className="ia-admin-form ia-admin-account-action" onSubmit={remove}>
   <h3 ref={actionHeading} tabIndex={-1}>Eliminar usuario · {deleting.display_name||deleting.email}</h3>
   <p>Se eliminarán el acceso, el perfil y sus datos propios asociados. Esta acción es permanente. Si existen actividades compartidas, archivos o registros que deben conservarse, la eliminación se bloqueará para revisarlos primero.</p>
   <label>Motivo de la eliminación<textarea className="ia-input" required minLength={30} maxLength={2000} disabled={busy} value={reason} onChange={event=>setReason(event.target.value)}/></label>
   <label>Escribe {deleting.email} para confirmar<input className="ia-input" type="email" required maxLength={254} autoComplete="off" disabled={busy} value={confirmationEmail} onChange={event=>setConfirmationEmail(event.target.value)}/></label>
   <div className="ia-admin-row"><button type="submit" className="ia-btn-primary" disabled={busy||!deleteReady||reason.trim().length<30||confirmationEmail.trim().toLowerCase()!==deleting.email.toLowerCase()}>{busy?'Eliminando…':'Confirmar eliminación'}</button><button type="button" className="ia-btn-secondary" disabled={busy} onClick={()=>setDeleting(null)}>Cancelar</button></div>
  </form>}
  {data&&!loading&&<><p>{data.total} cuentas encontradas. Página {data.page} de {Math.max(1,Math.ceil(data.total/data.pageSize))}.</p>
   <div className="ia-admin-list">{data.items.map(account=><article key={account.id}>
    <div className="ia-admin-user-detail"><strong>{account.display_name||[account.first_name,account.last_name].filter(Boolean).join(' ')||'Cuenta sin nombre'}</strong><p>{account.email}</p>
     <div className="ia-workspace-badges"><span>{account.isAdmin?'Administrador':account.isProfessor?'Profesor':'Usuario'}</span>{!account.isAdmin&&!account.isProfessor&&account.isTutor&&<span>Tutor acreditado{account.verifiedSubjects?' · '+account.verifiedSubjects+' materias':''}</span>}</div>
     {!!account.restrictions?.length&&<p>Cuenta suspendida · consulta la medida en Reportes y apelaciones.</p>}
    </div>
    <div className="ia-admin-user-actions">{account.id===user?.id?<p>Tu cuenta actual</p>:<><button type="button" className="ia-btn-secondary" disabled={busy||access?.roleSource!=='centralized'} onClick={()=>edit(account)}>Editar rol</button><button type="button" className="ia-btn-secondary" disabled={busy||!deleteReady||access?.roleSource!=='centralized'} onClick={()=>beginDelete(account)}>Eliminar usuario</button></>}</div>
   </article>)}</div>
   {!data.items.length&&<p>No hay cuentas que coincidan con esta búsqueda.</p>}
   <div className="ia-admin-row"><button type="button" disabled={busy||page<=1} onClick={()=>setPage(value=>value-1)}>Anterior</button><button type="button" disabled={busy||page*data.pageSize>=data.total} onClick={()=>setPage(value=>value+1)}>Siguiente</button></div>
  </>}
 </section>;
}
