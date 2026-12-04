import crypto from 'node:crypto';
import {z} from 'zod';
import type {AuthenticatedUser} from '../types/index.js';
import {canManageCatalog} from '../lib/administrationPermissions.js';
import {accountAccessService} from '../lib/accountAccess.js';
import {getAdminSupabase} from '../lib/supabase.js';
import {HttpError,requireDatabaseResult} from '../lib/httpError.js';
import {clientFor,attachProfiles} from './remote/database.js';
import {catalogDocumentSchema,catalogQuerySchema} from './admin.service.js';

export const proposalSchema=z.object({id:z.string().guid().optional(),expected_version:z.number().int().positive().optional(),kind:z.enum(['subjects','topics']),name:z.string().trim().min(2).max(200),category:z.string().trim().max(120).nullable(),aliases:z.array(z.string().trim().min(1).max(120)).max(30).default([]),reason:z.string().trim().min(20).max(2000)}).strict();
export const proposalQuery=z.object({status:z.enum(['all','pending','changes_requested','approved','rejected']).default('pending'),page:z.coerce.number().int().min(1).max(10000).default(1)}).strict();
export const proposalReview=z.object({expected_version:z.number().int().positive(),decision:z.enum(['approved','changes_requested','rejected']),feedback:z.string().trim().min(20).max(2000)}).strict();
const missing=(code:unknown)=>['PGRST202','PGRST204','PGRST205','42P01','42703','42883'].includes(String(code));
function result(response:any):any{
 if(missing(response.error?.code))throw new HttpError(503,'La gestión académica y las propuestas todavía requieren habilitación.','ACADEMIC_NOT_READY');
 if(response.error?.code==='40001')throw new HttpError(409,'El registro cambió. Actualiza antes de continuar.');
 if(response.error?.code==='23505')throw new HttpError(409,'Ya existe ese nombre o una propuesta abierta. Revisa el catálogo y las propuestas.');
 if(response.error?.code==='23514')throw new HttpError(400,'Revisa la información. Conserva la identidad de los contenidos ya acreditados o seleccionados.');
 if(response.error?.code==='42501')throw new HttpError(403,'Esta acción requiere el permiso académico correspondiente. No puedes revisar tu propia propuesta.');
 return requireDatabaseResult(response,'No pudimos completar la operación académica.');
}
async function professor(user:AuthenticatedUser,token:string){
 user.platformAccess??=await accountAccessService.resolve(user);
 if(canManageCatalog(user))throw new HttpError(403,'La cuenta administradora gestiona usuarios y convivencia. El catálogo corresponde al profesor.');
 if(!result(await clientFor(token).rpc('is_academic_validator',{p_user_id:user.id})))throw new HttpError(403,'La gestión académica requiere un profesor autorizado.');
}
export const academicService={
 async context(user:AuthenticatedUser,token:string){
  await professor(user,token);
  const response=await getAdminSupabase().rpc('assert_academic_catalog_editor',{p_actor:user.id});
  if(missing(response.error?.code))return {ready:false};
  result(response);
  const probe=await getAdminSupabase().from('academic_catalog_proposals').select('id').limit(0);
  if(missing(probe.error?.code))return {ready:false};result(probe);
  return {ready:true};
 },
 async catalog(user:AuthenticatedUser,token:string,query:z.infer<typeof catalogQuerySchema>){
  await professor(user,token);
  let q=getAdminSupabase().from(query.kind==='topics'?'recommendation_topics':'subjects').select(query.kind==='topics'?'id,name,category,aliases,catalog_version':'id,name,category,catalog_version',{count:'exact'}).order('name').order('id');
  if(query.search)q=q.ilike('name','%'+query.search.replace(/[\\%_]/g,'\\$&')+'%');
  const response=await q.range((query.page-1)*20,query.page*20-1);
  return {items:result(response),total:response.count||0,page:query.page,pageSize:20};
 },
 async save(user:AuthenticatedUser,token:string,kind:'subjects'|'topics',document:z.infer<typeof catalogDocumentSchema>){
  await professor(user,token);
  if(kind==='subjects'&&document.id&&!z.string().guid().safeParse(document.id).success)throw new HttpError(400,'Identificador de materia inválido.');
  const payload={...document};
  if(kind==='topics'){
   if(!payload.id){let slug=document.name.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,35);if(!/^[a-z]/.test(slug))slug='tema-'+slug;payload.id=slug+'-'+crypto.randomUUID().slice(0,8);}
   if(!/^[a-z][a-z0-9-]{1,49}$/.test(payload.id)||!payload.category)throw new HttpError(400,'Indica un nombre y una categoría válidos para el tema.');
   payload.aliases=payload.aliases||[];
  }
  return result(await getAdminSupabase().rpc('academic_save_catalog_entry',{p_actor:user.id,p_kind:kind,p_document:payload}));
 },
 async contributionStatus(token:string){
  const response=await clientFor(token).rpc('can_propose_academic_catalog');
  if(missing(response.error?.code))return {ready:false,canPropose:false};
  return {ready:true,canPropose:Boolean(result(response))};
 },
 async mine(user:AuthenticatedUser,token:string){
  return result(await clientFor(token).from('academic_catalog_proposals').select('*').eq('owner_id',user.id).order('updated_at',{ascending:false}).limit(50));
 },
 async submit(token:string,document:z.infer<typeof proposalSchema>){
  return result(await clientFor(token).rpc('submit_academic_catalog_proposal',{p_document:document}));
 },
 async proposals(user:AuthenticatedUser,token:string,query:z.infer<typeof proposalQuery>){
  await professor(user,token);
  let q=clientFor(token).from('academic_catalog_proposals').select('*',{count:'exact'}).order('created_at').order('id');
  if(query.status!=='all')q=q.eq('status',query.status);
  const response=await q.range((query.page-1)*20,query.page*20-1);
  return {items:await attachProfiles(result(response),'owner_id','owner',token),total:response.count||0,page:query.page,pageSize:20};
 },
 async review(user:AuthenticatedUser,token:string,id:string,document:z.infer<typeof proposalReview>){
  await professor(user,token);
  return result(await getAdminSupabase().rpc('review_academic_catalog_proposal',{p_actor:user.id,p_id:id,p_version:document.expected_version,p_decision:document.decision,p_feedback:document.feedback}));
 },
 async history(user:AuthenticatedUser,token:string){
  await professor(user,token);
  return result(await getAdminSupabase().from('catalog_admin_audit').select('id,actor_id,action,entity_kind,entity_id,reason,created_at').in('entity_kind',['subjects','topics','catalog_proposal']).order('created_at',{ascending:false}).limit(50));
 },
};
