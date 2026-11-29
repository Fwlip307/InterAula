import {apiClient} from '../lib/apiClient';
export interface AdminContext {canManageCatalog:boolean;canReviewTutors:boolean;schemaReady:boolean}
export interface CatalogEntry {id:string;name:string;category:string|null;aliases?:string[];catalog_version:number}
export interface CatalogPage {items:CatalogEntry[];total:number;page:number;pageSize:number}
export const adminService={
 context:()=>apiClient.get<AdminContext>('/admin/context'),
 overview:()=>apiClient.get<Record<string,number>>('/admin/overview'),
 catalog:(kind:'subjects'|'topics',search='',page=1)=>apiClient.get<CatalogPage>('/admin/catalog',{params:{kind,search,page}}),
 save:(kind:'subjects'|'topics',document:{id?:string;name:string;category:string|null;aliases?:string[];expected_version?:number;reason:string})=>apiClient.post<CatalogEntry>('/admin/catalog/'+kind,document),
 designate:(document:{email:string;enabled:boolean;identity_checked:true;reason:string})=>apiClient.post('/admin/validators',document),
 audit:()=>apiClient.get<{id:string;actor_id:string|null;action:string;entity_kind:string;entity_id:string;reason:string;created_at:string}[]>('/admin/audit'),
};
