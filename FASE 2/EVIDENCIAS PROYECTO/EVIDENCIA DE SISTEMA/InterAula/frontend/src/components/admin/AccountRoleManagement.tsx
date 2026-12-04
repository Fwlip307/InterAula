import {useRef,useState,type FormEvent} from 'react';
import {useSearchParams} from 'react-router-dom';
import {useAuth} from '../../context/AuthContext';
import {adminService,type ManagedUser} from '../../services/admin.service';
type Role='user'|'professor'|'admin';
const labels:Record<Role,string>={user:'Usuario',professor:'Profesor',admin:'Administrador'};
const roleOf=(account:ManagedUser):Role=>account.isAdmin?'admin':account.isProfessor?'professor':'user';
export default function AccountRoleManagement(){
 const {user}=useAuth(),[params]=useSearchParams();
 const [email,setEmail]=useState(params.get('email')||''),[account,setAccount]=useState<ManagedUser|null>(null),[role,setRole]=useState<Role>('professor');
 const [reason,setReason]=useState(''),[checked,setChecked]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
 const sequence=useRef(0);
 async function lookup(){const request=++sequence.current;setBusy(true);setError('');setAccount(null);try{const result=await adminService.users(email.trim());const target=result.items.find(item=>item.email.toLowerCase()===email.trim().toLowerCase());if(!target)throw Error('No encontramos una cuenta con ese correo.');if(request===sequence.current){setAccount(target);setChecked(false);}}catch(cause){if(request===sequence.current)setError(cause instanceof Error?cause.message:'No pudimos consultar la cuenta.');}finally{if(request===sequence.current)setBusy(false);}}
 async function save(event:FormEvent){event.preventDefault();if(!account||busy||!checked)return;setBusy(true);setError('');setMessage('');try{await adminService.assignRole({email:account.email,role,expected_role:roleOf(account),identity_checked:true,reason});setMessage('El rol quedó registrado en el historial. La cuenta utilizará su nueva área al actualizar la sesión.');setAccount({...account,isAdmin:role==='admin',isProfessor:role==='professor'});setChecked(false);setReason('');}catch(cause){setError(cause instanceof Error?cause.message:'No pudimos cambiar el rol. Vuelve a consultar la cuenta.');}finally{setBusy(false);}}
 return <section className="ia-card ia-admin-section"><h2>Roles y responsabilidades</h2><p>Cada cuenta utiliza una sola área. La acreditación de tutor se mantiene por materia y no se concede al cambiar de rol.</p>
  <label>Correo de una cuenta existente<input type="email" className="ia-input" value={email} disabled={busy} onChange={event=>{sequence.current++;setEmail(event.target.value);setAccount(null);setMessage('');}}/></label><button type="button" className="ia-btn-secondary" disabled={busy||!email.includes('@')} onClick={()=>void lookup()}>Consultar cuenta</button>
  {error&&<p role="alert">{error}</p>}{message&&<p role="status">{message}</p>}
  {account&&<form className="ia-admin-form ia-account-role-form" onSubmit={save}><p><strong>{account.display_name||account.email}</strong> · Rol actual: {labels[roleOf(account)]}</p>
   {account.id===user?.id?<p>Otro administrador debe revisar los cambios de tu propia cuenta.</p>:<><label>Nueva área<select className="ia-input" value={role} onChange={event=>{setRole(event.target.value as Role);setChecked(false);}}><option value="user">Usuario</option><option value="professor">Profesor</option><option value="admin">Administrador</option></select></label>
   <p>{role==='admin'?'Esta cuenta podrá gestionar usuarios, permisos, reportes y convivencia.':role==='professor'?'Esta cuenta organizará el catálogo y acompañará a los tutores.':'Esta cuenta utilizará el portal personal para aprender y desarrollar sus tutorías.'}</p>
   <label>Motivo del cambio<textarea className="ia-input" required minLength={30} maxLength={2000} value={reason} onChange={event=>setReason(event.target.value)}/></label>
   <label><input type="checkbox" checked={checked} onChange={event=>setChecked(event.target.checked)}/>Comprobé la identidad y autorizo estas responsabilidades para la cuenta seleccionada.</label>
   <button className="ia-btn-primary" disabled={busy||!checked||reason.trim().length<30||role===roleOf(account)}>Guardar rol</button></>}
  </form>}
 </section>;
}

