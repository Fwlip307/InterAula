import {apiClient} from '../lib/apiClient';
export interface AdminContext {canManageCatalog:boolean;canReviewTutors:boolean;schemaReady:boolean;accountRestricted?:boolean;role?:'user'|'professor'|'admin';roleSource?:'centralized'|'legacy';canReviewIncidents?:boolean}
export interface CatalogEntry {id:string;name:string;category:string|null;aliases?:string[];catalog_version:number}
export interface CatalogPage {items:CatalogEntry[];total:number;page:number;pageSize:number}
export interface AccountRestriction {id:string;caseId:string;reason:string;startsAt:string;endsAt:string|null;canRevoke:boolean;appealed?:boolean}
export interface ManagedUser {id:string;display_name:string|null;first_name:string|null;last_name:string|null;email:string;institution:string|null;career:string|null;created_at:string;isProfessor:boolean;isTutor:boolean;isAdmin?:boolean;restrictions?:AccountRestriction[]}
export interface ManagedUserPage {items:ManagedUser[];total:number;page:number;pageSize:number;governanceReady?:boolean}
export interface WordRule {id:string;term:string;enabled:boolean;version:number;created_at:string;updated_at:string}
export interface WordRulePage {items:WordRule[];total:number;page:number;pageSize:number}
export const adminService={
 context:()=>apiClient.get<AdminContext>('/admin/context'),
 assignRole:(document:{email:string;role:'user'|'professor'|'admin';expected_role:'user'|'professor'|'admin';identity_checked:true;reason:string})=>apiClient.post('/admin/roles',document),
 overview:()=>apiClient.get<Record<string,number>>('/admin/overview'),
 users:(search='',page=1)=>apiClient.get<ManagedUserPage>('/admin/users',{params:{search,page}}),
 governance:()=>apiClient.get<{ready:boolean}>('/admin/governance'),
 suspend:(id:string,document:{days:number;reason:string;confirmed:true})=>apiClient.post('/admin/users/'+encodeURIComponent(id)+'/restrictions',document),
 restore:(id:string,document:{reason:string;confirmed:true})=>apiClient.post('/admin/restrictions/'+encodeURIComponent(id)+'/revoke',document),
 wordRules:(search='',page=1)=>apiClient.get<WordRulePage>('/admin/word-rules',{params:{search,page}}),
 saveWordRule:(document:{id?:string;term:string;enabled:boolean;expected_version?:number;reason:string})=>apiClient.post<WordRule>('/admin/word-rules',document),
 catalog:(kind:'subjects'|'topics',search='',page=1)=>apiClient.get<CatalogPage>('/admin/catalog',{params:{kind,search,page}}),
 save:(kind:'subjects'|'topics',document:{id?:string;name:string;category:string|null;aliases?:string[];expected_version?:number;reason:string})=>apiClient.post<CatalogEntry>('/admin/catalog/'+kind,document),
 designate:(document:{email:string;enabled:boolean;identity_checked:true;reason:string})=>apiClient.post('/admin/validators',document),
 audit:()=>apiClient.get<{id:string;actor_id:string|null;action:string;entity_kind:string;entity_id:string;reason:string;created_at:string}[]>('/admin/audit'),
};
