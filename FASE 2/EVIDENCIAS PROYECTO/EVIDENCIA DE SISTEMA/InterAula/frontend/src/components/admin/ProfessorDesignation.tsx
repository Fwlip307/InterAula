import {useState} from 'react';
import {useSearchParams} from 'react-router-dom';
import {adminService} from '../../services/admin.service';
import {useWorkspaceAccess} from '../../context/WorkspaceAccessContext';
import AccountRoleManagement from './AccountRoleManagement';

export default function Validators(){
 const {access}=useWorkspaceAccess();
 const [params]=useSearchParams();
 const [email,setEmail]=useState(params.get('email')||''),[reason,setReason]=useState(''),[checked,setChecked]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState('');
 if(access?.roleSource==='centralized')return <AccountRoleManagement/>;
 async function decide(enabled:boolean){setBusy(true);setError('');setMessage('');try{await adminService.designate({email,enabled,identity_checked:true,reason});setMessage(enabled?'Permiso de revisión académica registrado. La cuenta podrá abrir su panel de profesor.':'Permiso de revisión académica retirado.');}catch(e){setError(e instanceof Error?e.message:'No se pudo registrar.');}finally{setBusy(false);}}
 return <section className="ia-card ia-admin-section"><h2>Profesores y revisión académica</h2><p>Comprueba la identidad y responsabilidad docente de otra cuenta. Este permiso permite revisar evidencias; no acredita automáticamente a esa persona como tutor.</p>
  <div className="ia-admin-form"><label>Correo de una cuenta existente<input type="email" className="ia-input" value={email} onChange={e=>setEmail(e.target.value)}/></label><label>Justificación de la designación o retirada<textarea className="ia-input" minLength={30} maxLength={2000} value={reason} onChange={e=>setReason(e.target.value)}/></label>
   <label><input type="checkbox" checked={checked} onChange={e=>setChecked(e.target.checked)}/>Comprobé la identidad y la responsabilidad docente de esta cuenta.</label>
   <div className="ia-admin-row"><button className="ia-btn-primary" type="button" disabled={busy||!checked||!email.includes('@')||reason.trim().length<30} onClick={()=>void decide(true)}>Designar profesor</button><button className="ia-btn-secondary" type="button" disabled={busy||!checked||!email.includes('@')||reason.trim().length<30} onClick={()=>void decide(false)}>Retirar permiso de revisión</button></div>
   {message&&<p role="status">{message}</p>}{error&&<p role="alert">{error}</p>}
  </div></section>;
}

