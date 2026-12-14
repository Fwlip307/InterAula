import {useRef,useState} from 'react';
import {adminService,type ManagedUser} from '../../services/admin.service';

type Role='user'|'professor'|'admin';
export default function AccountRoleManagement({account,disabled=false,onSaved,onRefresh}:{account:ManagedUser;disabled?:boolean;onSaved:(role:Role)=>void;onRefresh:()=>void}){
 const current=account.role||(account.isAdmin?'admin':account.isProfessor?'professor':'user');
 const [busy,setBusy]=useState(false),[pending,setPending]=useState<Role>(current),[error,setError]=useState(''),[message,setMessage]=useState('');
 const saving=useRef(false);
 async function change(role:Role){
  if(disabled||saving.current||role===current)return;
  saving.current=true;setBusy(true);setPending(role);setError('');setMessage('');
  try{
   const result=await adminService.assignRole({email:account.email,role,expected_role:current});
   onSaved(result.role);setMessage('Rol actualizado.');
  }catch(cause){
   setError(cause instanceof Error?cause.message:'No pudimos cambiar el rol. Vuelve a intentarlo.');onRefresh();
  }finally{saving.current=false;setBusy(false);}
 }
 return <div className="ia-admin-inline-role">
  <label>Cambiar rol<select className="ia-input" aria-label={'Cambiar rol de '+(account.display_name||account.email)} value={busy?pending:current} disabled={disabled||busy} onChange={event=>void change(event.target.value as Role)}><option value="user">Usuario</option><option value="professor">Profesor</option><option value="admin">Administrador</option></select></label>
  {busy&&<p role="status">Guardando…</p>}{message&&!busy&&<p role="status">{message}</p>}{error&&<p role="alert">{error}</p>}
 </div>;
}

