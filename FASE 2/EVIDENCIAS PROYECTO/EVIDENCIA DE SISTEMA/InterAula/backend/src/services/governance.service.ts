import {z} from 'zod';
import type {AuthenticatedUser} from '../types/index.js';
import {getAdminSupabase} from '../lib/supabase.js';
import {requireCatalogAdmin} from '../lib/administrationPermissions.js';
import {HttpError,requireDatabaseResult} from '../lib/httpError.js';

export const accountRestrictionSchema=z.object({days:z.union([z.literal(0),z.literal(1),z.literal(7),z.literal(30)]),reason:z.string().trim().min(40).max(2000),confirmed:z.literal(true)}).strict();
export const restoreAccountSchema=z.object({reason:z.string().trim().min(40).max(2000),confirmed:z.literal(true)}).strict();
export const wordRuleSchema=z.object({id:z.string().guid().optional(),term:z.string().trim().min(2).max(80),enabled:z.boolean(),expected_version:z.number().int().positive().optional(),reason:z.string().trim().min(15).max(2000)}).strict();
export const wordRuleQuery=z.object({search:z.string().trim().max(80).default(''),page:z.coerce.number().int().min(1).max(10000).default(1)}).strict();
const missing=(code:unknown)=>['42P01','42883','PGRST202','PGRST204','PGRST205','42703'].includes(String(code));
function result(response:any):any {
 if(missing(response.error?.code))throw new HttpError(503,'Las suspensiones y el filtro de palabras todavía no están habilitados.','GOVERNANCE_NOT_READY');
 if(response.error?.code==='40001')throw new HttpError(409,'El registro cambió o ya no está activo. Actualiza antes de continuar.');
 if(response.error?.code==='23505')throw new HttpError(409,'Esta expresión ya está registrada. Edita la regla existente.');
 if(response.error?.code==='23514')throw new HttpError(400,'Revisa el motivo, la duración y los límites de la operación.');
 if(response.error?.code==='42501')throw new HttpError(403,'No puedes realizar esta acción sobre esa cuenta o medida.');
 return requireDatabaseResult(response,'No pudimos completar la operación administrativa.');
}
export const governanceService={
 async state(user:AuthenticatedUser,ids:string[]=[]):Promise<{ready:boolean;accounts:any[]}>{
  await requireCatalogAdmin(user);
  const response=await getAdminSupabase().rpc('admin_governance_state',{p_actor:user.id,p_ids:ids});
  if(missing(response.error?.code))return {ready:false,accounts:[]};
  const data=result(response);
  if(!data||!Array.isArray(data.accounts))throw new HttpError(503,'No pudimos comprobar el estado de las cuentas.');
  return {ready:true,accounts:data.accounts};
 },
 async restrict(user:AuthenticatedUser,target:string,document:z.infer<typeof accountRestrictionSchema>){
  await requireCatalogAdmin(user);
  if(target===user.id)throw new HttpError(403,'No puedes suspender tu propia cuenta.');
  return result(await getAdminSupabase().rpc('admin_restrict_account',{p_actor:user.id,p_target:target,p_days:document.days,p_reason:document.reason}));
 },
 async restore(user:AuthenticatedUser,id:string,document:z.infer<typeof restoreAccountSchema>){
  await requireCatalogAdmin(user);
  return result(await getAdminSupabase().rpc('admin_revoke_account_restriction',{p_actor:user.id,p_id:id,p_reason:document.reason}));
 },
 async rules(user:AuthenticatedUser,query:z.infer<typeof wordRuleQuery>){
  await requireCatalogAdmin(user);
  let q=getAdminSupabase().from('platform_word_rules').select('id,term,enabled,version,created_at,updated_at',{count:'exact'}).order('created_at',{ascending:false}).order('id');
  if(query.search)q=q.ilike('term','%'+query.search.replace(/[\\%_]/g,'\\$&')+'%');
  const response=await q.range((query.page-1)*20,query.page*20-1);
  return {items:result(response),total:response.count||0,page:query.page,pageSize:20};
 },
 async saveRule(user:AuthenticatedUser,document:z.infer<typeof wordRuleSchema>){
  await requireCatalogAdmin(user);
  return result(await getAdminSupabase().rpc('admin_save_word_rule',{p_actor:user.id,p_document:document}));
 },
};
