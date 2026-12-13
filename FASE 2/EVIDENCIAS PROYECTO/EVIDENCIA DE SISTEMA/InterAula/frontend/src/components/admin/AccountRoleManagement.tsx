import {useRef,useState,type FormEvent} from 'react';
import {Link,useSearchParams} from 'react-router-dom';
import {useAuth} from '../../context/AuthContext';
import {adminService,type ManagedUser} from '../../services/admin.service';

type Role='user'|'professor'|'admin';
const labels:Record<Role,string>={user:'Usuario',professor:'Profesor',admin:'Administrador'};
const roleOf=(account:ManagedUser):Role=>account.role||(account.isAdmin?'admin':account.isProfessor?'professor':'user');
const descriptions:Record<Role,string>={
 user:'Aprende, participa en la comunidad y puede acreditarse como tutor por materia.',
 professor:'Revisa acreditaciones, acompaña tutores y participa con apuntes, talleres, foro y desafíos. No administra el catálogo.',
 admin:'Gestiona usuarios, roles, catálogo, propuestas y convivencia. No aprueba acreditaciones de tutores.',
};
export default function AccountRoleManagement(){
 const {user}=useAuth(),[params]=useSearchParams();
 const [email,setEmail]=useState(params.get('email')||''),[account,setAccount]=useState<ManagedUser|null>(null),[role,setRole]=useState<Role>('professor');
 const [reason,setReason]=useState(''),[checked,setChecked]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[ready,setReady]=useState(false);
 const sequence=useRef(0);
 async function lookup(event?:FormEvent){
  event?.preventDefault();if(busy)return;
  const request=++sequence.current;setBusy(true);setError('');setMessage('');setAccount(null);setReady(false);setChecked(false);setReason('');
  try{
   const value=await adminService.lookupAccount(email.trim());
   if(request===sequence.current){setAccount(value.account);setRole(roleOf(value.account)==='user'?'professor':'user');setReady(value.rolesReady&&value.governanceReady);}
  }catch(cause){if(request===sequence.current)setError(cause instanceof Error?cause.message:'No pudimos consultar la cuenta.');}
  finally{if(request===sequence.current)setBusy(false);}
 }
 async function save(event:FormEvent){
  event.preventDefault();if(!account||busy||!checked||!ready||!account.emailConfirmed||account.restrictions?.length||account.id===user?.id||role===roleOf(account)||reason.trim().length<30)return;
  setBusy(true);setError('');setMessage('');
  try{
   const result=await adminService.assignRole({email:account.email,role,expected_role:roleOf(account),identity_checked:true,reason});
   setMessage('El rol quedó registrado en el historial. '+labels[roleOf(account)]+' → '+labels[result.role]+'. La cuenta utilizará su nueva área al actualizar la sesión.');
   setAccount({...account,role:result.role,isAdmin:result.role==='admin',isProfessor:result.role==='professor'});setChecked(false);setReason('');
  }catch(cause){
   setError(cause instanceof Error?cause.message:'No pudimos cambiar el rol. Vuelve a consultar la cuenta.');
   setReady(false);setChecked(false);
  }finally{setBusy(false);}
 }
 const blocked=Boolean(!ready||!account?.emailConfirmed||account?.restrictions?.length||account?.id===user?.id);
 return <section className="ia-card ia-admin-section">
  <h2>Roles y responsabilidades</h2>
  <p>Busca una cuenta registrada, comprueba su identidad y asigna el área que le corresponde. El correo Duoc no concede permisos automáticamente.</p>
  <div className="ia-admin-actions-grid" aria-label="Responsabilidades por rol">{(['user','professor','admin'] as const).map(value=><article className="ia-admin-role-guide" key={value}><h3>{labels[value]}</h3><p>{descriptions[value]}</p></article>)}</div>
  <p className="ia-admin-role-note"><strong>¿Cómo se convierte un estudiante en tutor?</strong> Al aprobar una validación y quedar acreditado en al menos una materia. Sigue siendo Usuario y conserva sus funciones de estudiante. Aquí no se asigna ni se retira una acreditación académica.</p>
  <form className="ia-admin-role-lookup" onSubmit={lookup}>
   <label htmlFor="role-account-email">Correo de una cuenta existente</label>
   <div className="ia-admin-row"><input id="role-account-email" type="email" required maxLength={254} className="ia-input" value={email} disabled={busy} onChange={event=>{sequence.current++;setEmail(event.target.value);setAccount(null);setMessage('');setError('');setChecked(false);setReady(false);}}/><button type="submit" className="ia-btn-secondary" disabled={busy||!email.includes('@')}>{busy?'Consultando…':'Consultar cuenta'}</button></div>
  </form>
  {error&&<p role="alert">{error}</p>}{message&&<div role="status"><p>{message}</p><Link to="/admin?section=history&kind=account_role">Ver historial de roles</Link></div>}
  {account&&<form className="ia-admin-form ia-account-role-form" onSubmit={save}>
   <h3>{account.display_name||account.email}</h3><p>{account.email} · Rol actual: {labels[roleOf(account)]}</p>
   <p>{account.emailConfirmed?'Correo confirmado':'Correo pendiente de confirmación'} · {account.verifiedSubjects??0} materias acreditadas</p>
   {!ready&&<p role="status">Vuelve a consultar la cuenta para comprobar los permisos antes de guardar.</p>}
   {!account.emailConfirmed&&<p>La persona debe confirmar su correo antes de asumir responsabilidades.</p>}
   {!!account.restrictions?.length&&<p>La cuenta está suspendida. Revisa primero la medida en el directorio de usuarios.</p>}
   {account.id===user?.id?<p>Otro administrador debe revisar los cambios de tu propia cuenta.</p>:<>
    <label>Nueva área<select className="ia-input" value={role} disabled={busy||blocked} onChange={event=>{setRole(event.target.value as Role);setChecked(false);}}><option value="user">Usuario · retirar permisos de gestión</option><option value="professor">Profesor · revisión académica</option><option value="admin">Administrador · gestión de plataforma</option></select></label>
    <p>{descriptions[role]}</p>
    {role==='user'&&roleOf(account)!=='user'&&<p>Se retirará el acceso de {labels[roleOf(account)].toLowerCase()}. Las acreditaciones por materia y el historial se conservan.</p>}
    {role!==roleOf(account)&&<p><strong>Cambio propuesto: {labels[roleOf(account)]} → {labels[role]}</strong></p>}
    <label>Motivo del cambio<textarea className="ia-input" required minLength={30} maxLength={2000} disabled={busy||blocked} value={reason} onChange={event=>setReason(event.target.value)}/></label>
    <label><input type="checkbox" disabled={busy||blocked} checked={checked} onChange={event=>setChecked(event.target.checked)}/>Comprobé la identidad y autorizo estas responsabilidades para la cuenta seleccionada.</label>
    <button className="ia-btn-primary" disabled={busy||blocked||!checked||reason.trim().length<30||role===roleOf(account)}>Guardar rol</button>
   </>}
  </form>}
 </section>;
}

