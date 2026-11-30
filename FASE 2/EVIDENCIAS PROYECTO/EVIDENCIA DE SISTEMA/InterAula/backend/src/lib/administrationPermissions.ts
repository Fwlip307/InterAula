import type {AuthenticatedUser} from '../types/index.js';
import {HttpError} from './httpError.js';

export function canManageCatalog(user:AuthenticatedUser):boolean {
 return Array.isArray(user.app_metadata?.interaula_permissions)&&user.app_metadata!.interaula_permissions.includes('catalog_admin')&&!user.app_metadata?.interaula_demo_set&&!user.user_metadata?.interaula_demo_set;
}
export function requireCatalogAdmin(user:AuthenticatedUser):void {
 if(!canManageCatalog(user))throw new HttpError(403,'Esta operación requiere administración de la plataforma.');
}
