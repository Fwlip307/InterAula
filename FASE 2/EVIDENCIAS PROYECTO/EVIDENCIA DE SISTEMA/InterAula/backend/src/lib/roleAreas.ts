import type {AuthenticatedUser} from '../types/index.js';
import {accountAccessService} from './accountAccess.js';
import {getAuthenticatedSupabase,getAdminSupabase} from './supabase.js';
import {HttpError,requireDatabaseResult} from './httpError.js';

export async function requireAreaRole(user:AuthenticatedUser,role:'user'|'professor'|'admin'){
 user.platformAccess??=await accountAccessService.resolve(user);
 if(user.platformAccess.role!==role)throw new HttpError(403,role==='user'?'Esta acción corresponde al espacio de estudiante y tutor.':'Esta acción requiere el rol '+role+'.');
}
export async function roleAreaPolicyReady(token:string):Promise<boolean>{
 const response=await (token?getAuthenticatedSupabase(token):getAdminSupabase()).rpc('role_area_policy_version');
 if(response.error&&['PGRST202','42883'].includes(String(response.error.code)))return false;
 const version=requireDatabaseResult(response,'No pudimos comprobar los permisos del área.');
 return Number(version)>=41;
}
export async function requireRoleAreaPolicy(token:string){
 if(!await roleAreaPolicyReady(token))throw new HttpError(503,'Esta función requiere habilitar la reorganización de roles en Supabase.','ROLE_AREAS_NOT_READY');
}
export async function requireNoteWrite(user:AuthenticatedUser,token:string,visibility='public'){
 user.platformAccess??=await accountAccessService.resolve(user);
 if(user.platformAccess.role==='admin'&&visibility!=='private')throw new HttpError(403,'La publicación de apuntes corresponde a estudiantes, tutores y profesores.');
 if(user.platformAccess.role==='professor'&&visibility!=='private')await requireRoleAreaPolicy(token);
}
