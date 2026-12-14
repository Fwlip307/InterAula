import {z} from 'zod';
import type {AuthenticatedUser} from '../types/index.js';
import {requireCatalogAdmin} from '../lib/administrationPermissions.js';
import {getAdminSupabase} from '../lib/supabase.js';
import {HttpError,requireDatabaseResult} from '../lib/httpError.js';
const missing=(error:any)=>['PGRST202','42883'].includes(String(error?.code));
export const forumRemovalSchema=z.object({kind:z.enum(['post','reply']),id:z.string().guid(),expected_updated_at:z.iso.datetime({offset:true}),reason:z.string().trim().min(30).max(2000),confirmed:z.literal(true)}).strict();
export const forumModerationService={
 async context(user:AuthenticatedUser){
  await requireCatalogAdmin(user);
  const response=await getAdminSupabase().rpc('forum_moderation_policy_version');
  if(missing(response.error))return {ready:false};
  return {ready:Number(requireDatabaseResult(response,'No pudimos comprobar la moderación del foro.'))>=42};
 },
 async remove(user:AuthenticatedUser,document:z.infer<typeof forumRemovalSchema>){
  await requireCatalogAdmin(user);
  if(!await this.context(user).then(value=>value.ready))throw new HttpError(503,'La retirada de contenido está pendiente de habilitar en Supabase.','FORUM_MODERATION_NOT_READY');
  const response=await getAdminSupabase().rpc('admin_remove_forum_content',{p_actor:user.id,p_kind:document.kind,p_id:document.id,p_expected_updated_at:document.expected_updated_at,p_reason:document.reason});
  if(response.error?.code==='40001'||response.error?.code==='40P01')throw new HttpError(409,'El contenido cambió. Actualiza la conversación y revisa de nuevo antes de retirarlo.');
  if(response.error?.code==='P0002')throw new HttpError(404,'Este contenido ya no está disponible.');
  return requireDatabaseResult(response,'No pudimos retirar el contenido. Comprueba tus permisos y vuelve a intentarlo.');
 },
};
