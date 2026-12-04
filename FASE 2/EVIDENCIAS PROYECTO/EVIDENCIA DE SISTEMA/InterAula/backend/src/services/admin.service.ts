import {z} from 'zod';
import type {AuthenticatedUser} from '../types/index.js';
import {getAdminSupabase} from '../lib/supabase.js';
import {HttpError,requireDatabaseResult} from '../lib/httpError.js';
import {moderationService} from './moderation.service.js';
import {canManageCatalog,requireCatalogAdmin} from '../lib/administrationPermissions.js';
import {governanceService} from './governance.service.js';
import {accountAccessService} from '../lib/accountAccess.js';
export {canManageCatalog,requireCatalogAdmin} from '../lib/administrationPermissions.js';

export const catalogQuerySchema=z.object({kind:z.enum(['subjects','topics']).default('subjects'),search:z.string().trim().max(100).default(''),page:z.coerce.number().int().min(1).max(10000).default(1)}).strict();
export const usersQuerySchema=z.object({search:z.string().trim().max(100).default(''),page:z.coerce.number().int().min(1).max(10000).default(1)}).strict();
export const catalogDocumentSchema=z.object({id:z.string().max(80).optional(),name:z.string().trim().min(2).max(200),category:z.string().trim().max(120).nullable(),aliases:z.array(z.string().trim().min(1).max(120)).max(30).optional(),expected_version:z.number().int().positive().optional(),reason:z.string().trim().min(15).max(2000)}).strict();
export const validatorDesignationSchema=z.object({email:z.string().trim().email().max(254),enabled:z.boolean(),identity_checked:z.literal(true),reason:z.string().trim().min(30).max(2000)}).strict();
export const accountRoleSchema=z.object({email:z.string().trim().email().max(254),role:z.enum(['user','professor','admin']),expected_role:z.enum(['user','professor','admin']),identity_checked:z.literal(true),reason:z.string().trim().min(30).max(2000)}).strict();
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
  user.platformAccess??=await accountAccessService.resolve(user);
  const canReviewTutors=user.platformAccess.role==='professor';
  let schemaReady=false;
  if(canManageCatalog(user)){
   const db=getAdminSupabase();
   const results=await Promise.all([
    db.from('catalog_admin_audit').select('id').limit(0),
    db.rpc('assert_catalog_administrator',{p_actor:user.id}),
   ]);
   for(const result of results)if(result.error&&!missingSchemaCodes.includes(String(result.error.code)))database(result);
   schemaReady=results.every(result=>!result.error);
  }
  const moderation=await moderationService.summary(token);
  return {canManageCatalog:canManageCatalog(user),canReviewTutors,schemaReady,role:user.platformAccess.role,roleSource:user.platformAccess.source,canReviewIncidents:canManageCatalog(user)&&user.platformAccess.source==='centralized',...(moderation.account?{accountRestricted:true}:{})};
 },
 async overview(user:AuthenticatedUser){
  await requireCatalogAdmin(user);const db=getAdminSupabase();
  const specs=[['users','profiles','id'],['professors','academic_validators','profile_id']] as const;
  const entries=await Promise.all(specs.map(async([key,table,column])=>{const response=await db.from(table).select(column,{count:'exact',head:true});database(response);return [key,response.count||0] as const;}));
  return Object.fromEntries(entries);
 },
 async catalog(user:AuthenticatedUser,query:z.infer<typeof catalogQuerySchema>){
  void user;void query;
  throw new HttpError(403,'El catálogo académico se gestiona desde el panel de profesor.');
 },
 async users(user:AuthenticatedUser,query:z.infer<typeof usersQuerySchema>){
  await requireCatalogAdmin(user);const db=getAdminSupabase();
  let q=db.from('profiles').select('id,display_name,first_name,last_name,email,institution,career,created_at',{count:'exact'}).order('created_at',{ascending:false}).order('id');
  if(query.search){
   const literal='"%'+query.search.replace(/[\\%_"]/g,'\\$&')+'%"';
   q=q.or(['display_name','first_name','last_name','email'].map(column=>column+'.ilike.'+literal).join(','));
  }
  const response=await q.range((query.page-1)*20,query.page*20-1),rows=database(response) as any[];
  const ids=rows.map(row=>row.id);
  const [validators,offers]=ids.length?await Promise.all([
   db.from('academic_validators').select('profile_id').in('profile_id',ids),
   db.from('profile_offered_subjects').select('profile_id').in('profile_id',ids).eq('is_verified',true),
  ]):[{data:[],error:null},{data:[],error:null}];
  const professors=new Set((database(validators) as any[]).map(row=>row.profile_id));
  const tutors=new Set((database(offers) as any[]).map(row=>row.profile_id));
  const governance=await governanceService.state(user,ids),states=new Map(governance.accounts.map(account=>[account.id,account]));
  return {items:rows.map(row=>({...row,isProfessor:professors.has(row.id),isTutor:tutors.has(row.id),...(governance.ready?{isAdmin:states.get(row.id)?.isAdmin??false,restrictions:states.get(row.id)?.restrictions??[]}: {})})),total:response.count||0,page:query.page,pageSize:20,governanceReady:governance.ready};
 },
 async save(user:AuthenticatedUser,kind:'subjects'|'topics',document:z.infer<typeof catalogDocumentSchema>){
  void user;void kind;void document;
  throw new HttpError(403,'Las materias y los temas se gestionan desde el panel de profesor.');
 },
 async designate(user:AuthenticatedUser,document:z.infer<typeof validatorDesignationSchema>){
  await requireCatalogAdmin(user);
  return database(await getAdminSupabase().rpc('admin_set_academic_validator',{p_actor:user.id,p_email:document.email,p_enabled:document.enabled,p_reason:document.reason}));
 },
 async assignRole(user:AuthenticatedUser,document:z.infer<typeof accountRoleSchema>){
  await requireCatalogAdmin(user);
  if(user.platformAccess?.source!=='centralized')throw new HttpError(503,'La gestión central de roles está pendiente de habilitar.','ACCESS_NOT_READY');
  return database(await getAdminSupabase().rpc('admin_set_account_role',{p_actor:user.id,p_email:document.email,p_role:document.role,p_expected_role:document.expected_role,p_reason:document.reason}));
 },
 async audit(user:AuthenticatedUser){
  await requireCatalogAdmin(user);return database(await getAdminSupabase().from('catalog_admin_audit').select('id,actor_id,action,entity_kind,entity_id,reason,created_at').in('entity_kind',['account_role','academic_validator','account_restriction','word_rule']).order('created_at',{ascending:false}).limit(30));
 },
};
