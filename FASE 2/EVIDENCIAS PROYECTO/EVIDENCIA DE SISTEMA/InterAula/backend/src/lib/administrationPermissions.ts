import type {AuthenticatedUser} from '../types/index.js';
import {HttpError} from './httpError.js';
import {accountAccessService} from './accountAccess.js';

export function canManageCatalog(user:AuthenticatedUser):boolean {
 return user.platformAccess?.role==='admin';
}
export async function requireCatalogAdmin(user:AuthenticatedUser):Promise<void> {
 user.platformAccess??=await accountAccessService.resolve(user);
 if(!canManageCatalog(user))throw new HttpError(403,'Esta operación requiere administración de la plataforma.');
}
