import type {AuthenticatedUser} from '../types/index.js';
import {accountAccessService} from './accountAccess.js';
import {HttpError} from './httpError.js';
export async function assertForumParticipation(user:AuthenticatedUser){
 user.platformAccess??=await accountAccessService.resolve(user);
 if(user.platformAccess.role==='admin')throw new HttpError(403,'El administrador solo revisa y retira contenido del foro. La participación académica corresponde a profesores y comunidad.','FORUM_MODERATION_ONLY');
}
