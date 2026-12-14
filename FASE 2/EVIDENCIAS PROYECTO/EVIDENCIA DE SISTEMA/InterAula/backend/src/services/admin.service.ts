import {realCatalogName} from '../lib/catalogNames.js';
import {z} from 'zod';
import {academicService} from './academic.service.js';
import type {AuthenticatedUser} from '../types/index.js';
import {getAdminSupabase} from '../lib/supabase.js';
import {HttpError,requireDatabaseResult} from '../lib/httpError.js';
import {moderationService} from './moderation.service.js';
import {canManageCatalog,requireCatalogAdmin} from '../lib/administrationPermissions.js';
import {governanceService} from './governance.service.js';
import {accountAccessService} from '../lib/accountAccess.js';
export {canManageCatalog,requireCatalogAdmin} from '../lib/administrationPermissions.js';

export const catalogQuerySchema=z.object({kind:z.enum(['subjects','topics']).default('subjects'),search:z.string().trim().max(100).default(''),page:z.coerce.number().int().min(1).max(10000).default(1)}).strict();
export const usersQuerySchema=z.object({search:z.string().trim().max(254).default(''),page:z.coerce.number().int().min(1).max(10000).default(1),role:z.enum(['all','user','professor','admin','tutor']).optional()}).strict();
export const accountLookupSchema=z.object({email:z.string().trim().email().max(254)}).strict();
export const auditQuerySchema=z.object({search:z.string().trim().max(100).default(''),kind:z.enum(['all','account','account_role','academic_validator','account_restriction','word_rule','subjects','topics','catalog_proposal','forum_post','forum_reply','data_cleanup']).default('all'),page:z.coerce.number().int().min(1).max(10000).default(1),from:z.iso.datetime().optional(),to:z.iso.datetime().optional()}).strict().refine(value=>!value.from||!value.to||Date.parse(value.from)<Date.parse(value.to),{message:'Revisa el intervalo de fechas.'});
export const catalogDocumentSchema=z.object({id:z.string().max(80).optional(),name:z.string().trim().min(2).max(200).refine(realCatalogName,'Usa el nombre real del catálogo; las entradas DEMO o PRUEBA están retiradas.'),category:z.string().trim().max(120).nullable(),aliases:z.array(z.string().trim().min(1).max(120)).max(30).optional(),expected_version:z.number().int().positive().optional(),reason:z.string().trim().min(15).max(2000)}).strict();
export const validatorDesignationSchema=z.object({email:z.string().trim().email().max(254),enabled:z.boolean(),identity_checked:z.literal(true),reason:z.string().trim().min(30).max(2000)}).strict();
export const accountRoleSchema=z.object({email:z.string().trim().email().max(254),role:z.enum(['user','professor','admin']),expected_role:z.enum(['user','professor','admin'])}).strict();
const missingSchemaCodes=['42P01','42883','PGRST202','PGRST204','PGRST205','42703'];
const notReady=()=>new HttpError(503,'Activa la administración en Supabase antes de modificar el catálogo.','ADMIN_NOT_READY');
function database(response:any):any {
 if(missingSchemaCodes.includes(String(response.error?.code)))throw notReady();
 if(response.error?.code==='42501')throw new HttpError(403,'No puedes cambiar tu propia cuenta, una cuenta suspendida ni responsabilidades sin autorización.');
 if(response.error?.code==='P0002')throw new HttpError(404,'No encontramos una cuenta registrada con ese correo.');
 if(response.error?.code==='40001')throw new HttpError(409,'Otro responsable modificó este registro. Actualiza y revisa antes de guardar.');
 if(response.error?.code==='23505')throw new HttpError(409,'Ya existe ese nombre o identificador. Revisa el catálogo antes de crear otro.');
 if(response.error?.code==='23514')throw new HttpError(400,'Revisa los datos. Una materia acreditada o un tema ya seleccionado conserva su identidad; crea otro registro para un significado distinto.');
 return requireDatabaseResult(response,'No pudimos completar la operación administrativa.');
}
const profileColumns='id,display_name,first_name,last_name,email,institution,career,created_at';
async function verifiedOffers(ids:string[]){
 const rows:any[]=[];
 for(let offset=0;;offset+=500){
  const page=database(await getAdminSupabase().from('profile_offered_subjects').select('profile_id').in('profile_id',ids).eq('is_verified',true).range(offset,offset+499)) as any[];
  rows.push(...page);if(page.length<500)break;
 }
 return {data:rows,error:null};
}
async function managedAccounts(user:AuthenticatedUser,rows:any[]){
 const db=getAdminSupabase(),ids=rows.map(row=>row.id);
 const centralized=user.platformAccess?.source==='centralized';
 const [access,offers]=ids.length?await Promise.all([
  centralized?db.from('user_access').select('user_id,role').in('user_id',ids):db.from('academic_validators').select('profile_id').in('profile_id',ids),
  verifiedOffers(ids),
 ]):[{data:[],error:null},{data:[],error:null}];
 const roles=new Map((database(access) as any[]).map(row=>[centralized?row.user_id:row.profile_id,centralized?row.role:'professor']));
 const verified=new Map<string,number>();for(const offer of database(offers) as any[])verified.set(offer.profile_id,(verified.get(offer.profile_id)||0)+1);
 const governance=await governanceService.state(user,ids),states=new Map(governance.accounts.map(account=>[account.id,account]));
 const items=rows.map(({access:_access,verified:_verified,...row})=>{
  if(centralized&&!roles.has(row.id))throw new HttpError(503,'No pudimos comprobar el rol de una cuenta. Actualiza el directorio.');
  const role=centralized?roles.get(row.id):states.get(row.id)?.isAdmin?'admin':roles.get(row.id)||'user';
  return {...row,role,isProfessor:role==='professor',isAdmin:role==='admin',isTutor:verified.has(row.id),verifiedSubjects:verified.get(row.id)||0,...(governance.ready?{restrictions:states.get(row.id)?.restrictions??[]}: {})};
 });
 return {items,governanceReady:governance.ready};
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
  await requireCatalogAdmin(user);const db=getAdminSupabase(),now=new Date().toISOString(),soon=new Date(Date.now()+7*86400000).toISOString();
  const active=()=>db.from('moderation_measures').select('id',{count:'exact',head:true}).eq('scope','account').is('revoked_at',null).lte('starts_at',now).or('ends_at.is.null,ends_at.gt.'+now);
  const specs=[
   ['users',db.from('profiles').select('id',{count:'exact',head:true})],
   ['professors',db.from('academic_validators').select('profile_id',{count:'exact',head:true})],
   ['administrators',db.from('user_access').select('user_id',{count:'exact',head:true}).eq('role','admin')],
   ['subjects',db.from('subjects').select('id',{count:'exact',head:true})],
   ['openReports',db.from('community_incidents').select('id',{count:'exact',head:true}).in('status',['open','under_review','awaiting_reply'])],
   ['appeals',db.from('community_incidents').select('id',{count:'exact',head:true}).eq('status','appealed')],
   ['activeSuspensions',active()],
   ['expiringSuspensions',active().gt('ends_at',now).lte('ends_at',soon)],
   ['wordRules',db.from('platform_word_rules').select('id',{count:'exact',head:true}).eq('enabled',true)],
  ] as const;
  const entries=await Promise.all(specs.map(async([key,query])=>{const response=await query;
   if(missingSchemaCodes.includes(String(response.error?.code)))return [key,null] as const;
   database(response);return [key,response.count??0] as const;
  }));
  const totals=Object.fromEntries(entries) as Record<typeof specs[number][0],number|null>;
  return {...totals,rolesReady:user.platformAccess?.source==='centralized'};
 },
 async catalog(user:AuthenticatedUser,query:z.infer<typeof catalogQuerySchema>){
  return academicService.catalog(user,'',query);
 },
 async users(user:AuthenticatedUser,query:z.infer<typeof usersQuerySchema>){
  await requireCatalogAdmin(user);const db=getAdminSupabase();
  const filtered=query.role&&query.role!=='all';
  if(filtered&&user.platformAccess?.source!=='centralized')throw new HttpError(503,'Los filtros por rol requieren la gestión central de roles.','ACCESS_NOT_READY');
  let q=db.from('profiles').select(profileColumns+(filtered?',access:user_access!user_access_user_id_fkey!inner(role)':'')+(query.role==='tutor'?',verified:profile_offered_subjects!profile_offered_subjects_profile_id_fkey!inner(is_verified)':''),{count:'exact'}).order('created_at',{ascending:false}).order('id');
  if(filtered)q=q.eq('access.role',query.role==='tutor'?'user':query.role);
  if(query.role==='tutor')q=q.eq('verified.is_verified',true);
  if(query.search){
   const literal='"%'+query.search.replace(/[\\%_"]/g,'\\$&')+'%"';
   q=q.or(['display_name','first_name','last_name','email'].map(column=>column+'.ilike.'+literal).join(','));
  }
  const response=await q.range((query.page-1)*20,query.page*20-1);
  return {...await managedAccounts(user,database(response) as any[]),total:response.count||0,page:query.page,pageSize:20};
 },
 async lookupAccount(user:AuthenticatedUser,email:string){
  await requireCatalogAdmin(user);const db=getAdminSupabase();
  const response=await db.from('profiles').select(profileColumns).ilike('email',email.replace(/[\\%_]/g,'\\$&')).maybeSingle();
  const profile=database(response);if(!profile)throw new HttpError(404,'No encontramos una cuenta registrada con ese correo.');
  const auth=await db.auth.admin.getUserById(profile.id);
  if(auth.error||!auth.data.user)throw new HttpError(503,'No pudimos comprobar la identidad de la cuenta. Vuelve a consultar.');
  const actual=auth.data.user;
  if(actual.email?.toLowerCase()!==email.toLowerCase())throw new HttpError(409,'El correo de la cuenta cambió. Actualiza el directorio antes de asignar permisos.');
  const data=await managedAccounts(user,[{...profile,email:actual.email}]);
  return {account:{...data.items[0],emailConfirmed:Boolean(actual.email_confirmed_at)},rolesReady:user.platformAccess?.source==='centralized',governanceReady:data.governanceReady};
 },
 async save(user:AuthenticatedUser,kind:'subjects'|'topics',document:z.infer<typeof catalogDocumentSchema>){
  return academicService.save(user,'',kind,document);
 },
 async designate(user:AuthenticatedUser,document:z.infer<typeof validatorDesignationSchema>){
  await requireCatalogAdmin(user);
  return database(await getAdminSupabase().rpc('admin_set_academic_validator',{p_actor:user.id,p_email:document.email,p_enabled:document.enabled,p_reason:document.reason}));
 },
 async assignRole(user:AuthenticatedUser,document:z.infer<typeof accountRoleSchema>){
  await requireCatalogAdmin(user);
  if(user.platformAccess?.source!=='centralized')throw new HttpError(503,'La gestión central de roles está pendiente de habilitar.','ACCESS_NOT_READY');
  if(document.role===document.expected_role)throw new HttpError(400,'Selecciona un rol diferente del actual.');
  const reason='Cambio de rol desde Usuarios: '+document.expected_role+' → '+document.role+'. Seleccionado por un administrador autenticado.';
  const response=await getAdminSupabase().rpc('admin_set_account_role',{p_actor:user.id,p_email:document.email,p_role:document.role,p_expected_role:document.expected_role,p_reason:reason});
  if(response.error?.code==='23514')throw new HttpError(400,'La cuenta debe tener su correo confirmado para cambiar de rol.');
  if(response.error?.code==='40001')throw new HttpError(409,'El rol cambió. Se actualizará la cuenta; vuelve a elegir el rol.');
  return database(response);
 },
 async history(user:AuthenticatedUser,query:z.infer<typeof auditQuerySchema>){
  await requireCatalogAdmin(user);const db=getAdminSupabase();
  let q=db.from('catalog_admin_audit').select('id,actor_id,action,entity_kind,entity_id,reason,created_at,before_value,after_value',{count:'exact'}).in('entity_kind',['account','account_role','academic_validator','account_restriction','word_rule','subjects','topics','catalog_proposal','forum_post','forum_reply','data_cleanup']).order('created_at',{ascending:false}).order('id');
  if(query.kind!=='all')q=q.eq('entity_kind',query.kind);
  if(query.search)q=q.ilike('reason','%'+query.search.replace(/[\\%_]/g,'\\$&')+'%');
  if(query.from)q=q.gte('created_at',query.from);
  if(query.to)q=q.lt('created_at',query.to);
  const response=await q.range((query.page-1)*20,query.page*20-1),rows=database(response) as any[];
  const ids=[...new Set(rows.flatMap(row=>[row.actor_id,...(row.entity_kind==='account_role'?[row.entity_id]:[])]).filter(value=>typeof value==='string'&&z.string().guid().safeParse(value).success))];
  const profiles=ids.length?database(await db.from('profiles').select('id,display_name,first_name,last_name,email').in('id',ids)):[];
  const people=new Map<string,any>(profiles.map((row:any)=>[row.id,{name:row.display_name||[row.first_name,row.last_name].filter(Boolean).join(' ')||row.email,email:row.email}]));
  return {items:rows.map(({before_value,after_value,...row})=>({...row,actor:people.get(row.actor_id)||null,target:row.entity_kind==='account_role'?people.get(row.entity_id)||null:null,beforeRole:row.entity_kind==='account_role'?before_value?.role:null,afterRole:row.entity_kind==='account_role'?after_value?.role:null})),total:response.count||0,page:query.page,pageSize:20};
 },
 async audit(user:AuthenticatedUser){
  return (await this.history(user,{search:'',kind:'all',page:1})).items;
 },
};
