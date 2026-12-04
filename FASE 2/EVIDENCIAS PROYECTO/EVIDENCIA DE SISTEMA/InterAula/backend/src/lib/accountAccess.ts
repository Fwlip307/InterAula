import type {AuthenticatedUser} from '../types/index.js';
import {getAdminSupabase} from './supabase.js';
import {HttpError} from './httpError.js';
export type AccountAccess={role:'user'|'professor'|'admin';source:'centralized'|'legacy'};
const unavailable=()=>new HttpError(503,'No pudimos comprobar los permisos de la cuenta. Vuelve a intentarlo.','ACCESS_UNAVAILABLE');
/** The legacy branch exists only until migration 037 is installed; errors never trigger fallback. */
export async function resolveAccountAccess(user:AuthenticatedUser):Promise<AccountAccess>{
 const db=getAdminSupabase();
 const response=await db.rpc('resolve_account_access',{p_user:user.id});
 if(!response.error){
  const role=response.data?.role;
  if(!['user','professor','admin'].includes(role))throw unavailable();
  return {role,source:'centralized'};
 }
 if(!['PGRST202','42883'].includes(String(response.error.code)))throw unavailable();
 const demo=user.app_metadata?.interaula_demo_set||user.user_metadata?.interaula_demo_set;
 if(!demo&&Array.isArray(user.app_metadata?.interaula_permissions)&&user.app_metadata.interaula_permissions.includes('catalog_admin'))return {role:'admin',source:'legacy'};
 const professor=await db.from('academic_validators').select('profile_id').eq('profile_id',user.id).maybeSingle();
 if(professor.error)throw unavailable();
 return {role:!demo&&professor.data?'professor':'user',source:'legacy'};
}
export const accountAccessService={resolve:resolveAccountAccess};

