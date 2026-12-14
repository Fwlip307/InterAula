import {useEffect,useState,type FormEvent} from 'react';
import {Link} from 'react-router-dom';
import {useAuth} from '../../context/AuthContext';
import {adminService,type ManagedUser} from '../../services/admin.service';

type Role='user'|'professor'|'admin';
const labels:Record<Role,string>={user:'Usuario',professor:'Profesor',admin:'Administrador'};
const roleOf=(account:ManagedUser):Role=>account.role||(account.isAdmin?'admin':account.isProfessor?'professor':'user');
export default function AccountRoleManagement({email,onSaved,onClose}:{email:string;onSaved:()=>void;onClose:()=>void}){
 const {user}=useAuth();
 const [account,setAccount]=useState<ManagedUser|null>(null),[role,setRole]=useState<Role>('professor');
 const [reason,setReason]=useState(''),[checked,setChecked]=useState(false),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(''),[message,setMessage]=useState(''),[ready,setReady]=useState(false),[retry,setRetry]=useState(0);
 useEffect(()=>{
  let live=true;setLoading(true);setError('');setMessage('');setAccount(null);setChecked(false);setReason('');setReady(false);
  adminService.lookupAccount(email).then(value=>{if(live){setAccount(value.account);setRole(roleOf(value.account)==='user'?'professor':'user');setReady(value.rolesReady&&value.governanceReady);}}).catch(cause=>{if(live)setError(cause instanceof Error?cause.message:'No pudimos consultar la cuenta.');}).finally(()=>{if(live)setLoading(false);});
  return()=>{live=false;};
 },[email,retry]);
 async function save(event:FormEvent){
  event.preventDefault();if(!account||busy||!checked||!ready||!account.emailConfirmed||account.restrictions?.length||account.id===user?.id||role===roleOf(account)||reason.trim().length<30)return;
  setBusy(true);setError('');setMessage('');
  try{
   const result=await adminService.assignRole({email:account.email,role,expected_role:roleOf(account),identity_checked:true,reason});
   setMessage('El rol quedó registrado en el historial. '+labels[roleOf(account)]+' → '+labels[result.role]+'. La cuenta utilizará su nueva área al actualizar la sesión.');
   setAccount({...account,role:result.role,isAdmin:result.role==='admin',isProfessor:result.role==='professor'});setChecked(false);setReason('');onSaved();
  }catch(cause){setError(cause instanceof Error?cause.message:'No pudimos cambiar el rol. Vuelve a consultar la cuenta.');setReady(false);setChecked(false);}
  finally{setBusy(false);}
 }
 const blocked=Boolean(!ready||!account?.emailConfirmed||account?.restrictions?.length||account?.id===user?.id);
 return <section className="ia-admin-form" aria-label="Editar rol de usuario">
  <h3>Editar rol</h3>
  <p>Solo se modifica el rol de la cuenta. Tutor es una acreditación por materia; aquí no se asigna ni se retira una acreditación académica.</p>
  {loading&&<p role="status">Consultando cuenta…</p>}
  {error&&<div role="alert"><p>{error}</p><button type="button" disabled={busy} onClick={()=>setRetry(value=>value+1)}>Volver a consultar</button></div>}
  {message&&<div role="status"><p>{message}</p><Link to="/admin?section=history&kind=account_role">Ver historial de roles</Link></div>}
  {account&&<form className="ia-account-role-form" onSubmit={save}>
   <h4>{account.display_name||account.email}</h4><p>{account.email} · Rol actual: {labels[roleOf(account)]}</p>
   <p>{account.emailConfirmed?'Correo confirmado':'Correo pendiente de confirmación'} · {account.verifiedSubjects??0} materias acreditadas</p>
   {!ready&&<p role="status">Vuelve a consultar la cuenta para comprobar los permisos antes de guardar.</p>}
   {!account.emailConfirmed&&<p>La persona debe confirmar su correo antes de asumir responsabilidades.</p>}
   {!!account.restrictions?.length&&<p>La cuenta está suspendida. La medida debe resolverse en Reportes y apelaciones antes de cambiar su rol.</p>}
   {account.id===user?.id?<p>Otro administrador debe revisar los cambios de tu propia cuenta.</p>:<>
    <label>Nuevo rol<select className="ia-input" value={role} disabled={busy||blocked} onChange={event=>{setRole(event.target.value as Role);setChecked(false);}}><option value="user">Usuario</option><option value="professor">Profesor</option><option value="admin">Administrador</option></select></label>
    <p>{role==='user'?'Aprende, participa y puede acreditarse como tutor por materia.':role==='professor'?'Revisa acreditaciones, acompaña tutores y publica desafíos académicos.':'Gestiona cuentas, materias y convivencia de la plataforma.'}</p>
    {role!==roleOf(account)&&<p><strong>Cambio propuesto: {labels[roleOf(account)]} → {labels[role]}</strong></p>}
    <label>Motivo del cambio<textarea className="ia-input" required minLength={30} maxLength={2000} disabled={busy||blocked} value={reason} onChange={event=>setReason(event.target.value)}/></label>
    <label><input type="checkbox" disabled={busy||blocked} checked={checked} onChange={event=>setChecked(event.target.checked)}/>Comprobé la identidad y autorizo estas responsabilidades para la cuenta seleccionada.</label>
    <button className="ia-btn-primary" disabled={busy||blocked||!checked||reason.trim().length<30||role===roleOf(account)}>{busy?'Guardando…':'Guardar rol'}</button>
   </>}
  </form>}
  <button type="button" className="ia-btn-secondary" disabled={busy} onClick={onClose}>Cerrar edición</button>
 </section>;
}

