import {z} from 'zod';
import {requireCatalogAdmin} from '../lib/administrationPermissions.js';
import {getAdminSupabase} from '../lib/supabase.js';
import {HttpError,requireDatabaseResult} from '../lib/httpError.js';
import type {AuthenticatedUser} from '../types/index.js';

const confirmation={reason:z.string().trim().min(30).max(2000),confirmed:z.literal(true)};
export const accountDeletionSchema=z.object({confirmed:z.literal(true),email:z.string().trim().email().max(254),expected_role:z.enum(['user','professor','admin'])}).strict();
export const subjectDeletionSchema=z.object({...confirmation,expected_version:z.number().int().positive()}).strict();
const missing=(error:any)=>['PGRST202','42883'].includes(String(error?.code));
function result(response:any,kind:'account'|'subject'){
 if(missing(response.error))throw new HttpError(503,'La eliminación está pendiente de habilitar en la base de datos.','ADMIN_DELETION_NOT_READY');
 if(['40001','40P01'].includes(String(response.error?.code)))throw new HttpError(409,'El registro cambió. Actualiza y revisa antes de eliminar.');
 if(response.error?.code==='23503')throw new HttpError(409,kind==='subject'?'Esta materia está en uso. Conserva las acreditaciones, el contenido y el historial asociados.':'La cuenta tiene archivos, actividades compartidas o registros que deben conservarse. Revisa esas dependencias antes de eliminarla.');
 if(response.error?.code==='42501')throw new HttpError(403,'No puedes eliminar tu propia cuenta ni realizar esta acción sin permisos de administrador.');
 return requireDatabaseResult(response,'No pudimos completar la eliminación.');
}
export const adminDeletionService={
 async context(user:AuthenticatedUser){
  await requireCatalogAdmin(user);
  const response=await getAdminSupabase().rpc('admin_deletion_policy_version');
  if(missing(response.error))return {ready:false};
  return {ready:Number(requireDatabaseResult(response,'No pudimos comprobar la eliminación administrativa.'))>=43};
 },
 async account(user:AuthenticatedUser,id:string,document:z.infer<typeof accountDeletionSchema>){
  await requireCatalogAdmin(user);
  if(document.confirmed!==true)throw new HttpError(400,'Confirma la eliminación permanente de la cuenta.');
  if(id===user.id)throw new HttpError(403,'No puedes eliminar tu propia cuenta.');
  if(user.platformAccess?.source!=='centralized')throw new HttpError(503,'La gestión central de roles está pendiente de habilitar.','ACCESS_NOT_READY');
  return result(await getAdminSupabase().rpc('admin_delete_account',{p_actor:user.id,p_target:id,p_email:document.email,p_expected_role:document.expected_role,p_reason:'Eliminación permanente de cuenta confirmada por un administrador desde la gestión de usuarios.'}),'account');
 },
 async subject(user:AuthenticatedUser,id:string,document:z.infer<typeof subjectDeletionSchema>){
  await requireCatalogAdmin(user);
  return result(await getAdminSupabase().rpc('admin_delete_subject',{p_actor:user.id,p_id:id,p_expected_version:document.expected_version,p_reason:document.reason}),'subject');
 },
};
