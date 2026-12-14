import type {AuthenticatedUser} from '../types/index.js';
import {accountAccessService} from '../lib/accountAccess.js';
import {HttpError,requireDatabaseResult} from '../lib/httpError.js';
import {clientFor} from './remote/database.js';
const missing=(error:any)=>['PGRST202','PGRST204','PGRST205','42P01','42703','42883'].includes(String(error?.code));
function result(response:any):any{
 if(missing(response.error))throw new HttpError(503,'Los desafíos académicos están pendientes de habilitar.','FORUM_CHALLENGES_NOT_READY');
 if(response.error?.code==='23503')throw new HttpError(409,'Esta propuesta tiene una conversación asociada. Conserva sus aportes.');
 return requireDatabaseResult(response,'No se pudo registrar el cambio. Revisa el estado, el plazo, tus permisos y la versión del contenido.');
}
export const forumChallengeService={
 async context(token:string,user?:AuthenticatedUser){
  if(user)user.platformAccess??=await accountAccessService.resolve(user);
  const response=await clientFor(token).rpc('forum_access_context');
  if(missing(response.error))return {ready:false,canPublishChallenges:false,canParticipate:false};
  const context=result(response);
  return user?.platformAccess?.role==='admin'?{...context,canPublishChallenges:false,canParticipate:false}:context;
 },
 async assertPublisher(token:string){
  const context=await this.context(token);if(!context.ready)throw new HttpError(503,'Los desafíos todavía requieren habilitación.','FORUM_CHALLENGES_NOT_READY');
  if(!context.canPublishChallenges)throw new HttpError(403,'Necesitas autorización para publicar desafíos académicos.');
 },
 async state(token:string,id:string,body:{expected_version:number;state:string;feedback:string}){
  return result(await clientFor(token).rpc('set_forum_challenge_state',{p_post:id,p_version:body.expected_version,p_state:body.state,p_feedback:body.feedback}));
 },
 async review(token:string,id:string,body:{expected_version:number;featured:boolean;feedback:string}){
  return result(await clientFor(token).rpc('review_forum_solution',{p_reply:id,p_version:body.expected_version,p_featured:body.featured,p_feedback:body.feedback}));
 },
};

