import {z} from 'zod';
import type {AuthenticatedUser} from '../types/index.js';
import {getAdminSupabase} from '../lib/supabase.js';
import {HttpError,requireDatabaseResult} from '../lib/httpError.js';
import {clientFor} from './remote/database.js';

export const catalogQuerySchema=z.object({kind:z.enum(['subjects','topics']).default('subjects'),search:z.string().trim().max(100).default(''),page:z.coerce.number().int().min(1).max(10000).default(1)}).strict();
export const catalogDocumentSchema=z.object({id:z.string().max(80).optional(),name:z.string().trim().min(2).max(200),category:z.string().trim().max(120).nullable(),aliases:z.array(z.string().trim().min(1).max(120)).max(30).optional(),expected_version:z.number().int().positive().optional(),reason:z.string().trim().min(15).max(2000)}).strict();
export const validatorDesignationSchema=z.object({email:z.string().trim().email().max(254),enabled:z.boolean(),identity_checked:z.literal(true),reason:z.string().trim().min(30).max(2000)}).strict();
export function canManageCatalog(user:AuthenticatedUser):boolean {
 return Array.isArray(user.app_metadata?.interaula_permissions)&&user.app_metadata!.interaula_permissions.includes('catalog_admin')&&!user.app_metadata?.interaula_demo_set&&!user.user_metadata?.interaula_demo_set;
}
export function requireCatalogAdmin(user:AuthenticatedUser):void {
 if(!canManageCatalog(user))throw new HttpError(403,'Esta operación requiere administración del catálogo.');
}
const missingSchemaCodes=['42P01','42883','PGRST202','PGRST204','PGRST205','42703'];
const notReady=()=>new HttpError(503,'Activa la administración en Supabase antes de modificar el catálogo.','ADMIN_NOT_READY');
function database(response:any):any {
 if(missingSchemaCodes.includes(String(response.error?.code)))throw notReady();
 if(response.error?.code==='40001')throw new HttpError(409,'Otro responsable modificó este registro. Actualiza y revisa antes de guardar.');
 if(response.error?.code==='23505')throw new HttpError(409,'Ya existe ese nombre o identificador. Revisa el catálogo antes de crear otro.');
 if(response.error?.code==='23514')throw new HttpError(400,'Revisa los datos. Una materia acreditada o un tema ya seleccionado conserva su identidad; crea otro registro para un significado distinto.');
 return requireDatabaseResult(response,'No pudimos completar la operación administrativa.');
}
export const adminService={
 async context(user:AuthenticatedUser,token:string){
  const canReviewTutors=Boolean(database(await clientFor(token).rpc('is_academic_validator',{p_user_id:user.id})));
  let schemaReady=false;
  if(canManageCatalog(user)){
   const db=getAdminSupabase();
   const results=await Promise.all([
    db.from('catalog_admin_audit').select('id').limit(0),
    db.from('subjects').select('catalog_version').limit(0),
    db.from('recommendation_topics').select('catalog_version').limit(0),
    db.rpc('assert_catalog_administrator',{p_actor:user.id}),
   ]);
   for(const result of results)if(result.error&&!missingSchemaCodes.includes(String(result.error.code)))database(result);
   schemaReady=results.every(result=>!result.error);
  }
  return {canManageCatalog:canManageCatalog(user),canReviewTutors,schemaReady};
 },
 async overview(user:AuthenticatedUser){
  requireCatalogAdmin(user);const db=getAdminSupabase();
  const specs=[['subjects','subjects'],['topics','recommendation_topics'],['verifiedOffers','profile_offered_subjects'],['pendingRequests','tutor_verification_requests']] as const;
  const entries=await Promise.all(specs.map(async([key,table])=>{let q=db.from(table).select('*',{count:'exact',head:true});if(key==='verifiedOffers')q=q.eq('is_verified',true);if(key==='pendingRequests')q=q.in('status',['pending','practical_evaluation','under_review','requires_reevaluation']);const result=await q;database(result);return [key,result.count||0] as const;}));
  return Object.fromEntries(entries);
 },
 async catalog(user:AuthenticatedUser,query:z.infer<typeof catalogQuerySchema>){
  requireCatalogAdmin(user);let q=getAdminSupabase().from(query.kind==='topics'?'recommendation_topics':'subjects').select(query.kind==='topics'?'id,name,category,aliases,catalog_version':'id,name,category,catalog_version',{count:'exact'}).order('name');
  if(query.search)q=q.ilike('name','%'+query.search.replace(/[\\%_]/g,'\\$&')+'%');
  const result=await q.range((query.page-1)*20,query.page*20-1);
  return {items:database(result),total:result.count||0,page:query.page,pageSize:20};
 },
 async save(user:AuthenticatedUser,kind:'subjects'|'topics',document:z.infer<typeof catalogDocumentSchema>){
  requireCatalogAdmin(user);
  if(kind==='subjects'&&document.id&&!z.string().guid().safeParse(document.id).success)throw new HttpError(400,'Identificador de materia inválido.');
  if(kind==='topics'&&(!/^[a-z][a-z0-9-]{1,49}$/.test(document.id||'')||!document.category||!document.aliases))throw new HttpError(400,'El tema necesita identificador, categoría y alias válidos.');
  return database(await getAdminSupabase().rpc('admin_save_catalog_entry',{p_actor:user.id,p_kind:kind,p_document:document}));
 },
 async designate(user:AuthenticatedUser,document:z.infer<typeof validatorDesignationSchema>){
  requireCatalogAdmin(user);
  return database(await getAdminSupabase().rpc('admin_set_academic_validator',{p_actor:user.id,p_email:document.email,p_enabled:document.enabled,p_reason:document.reason}));
 },
 async audit(user:AuthenticatedUser){
  requireCatalogAdmin(user);return database(await getAdminSupabase().from('catalog_admin_audit').select('id,actor_id,action,entity_kind,entity_id,reason,created_at').order('created_at',{ascending:false}).limit(30));
 },
};
