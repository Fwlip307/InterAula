import {apiClient} from '../lib/apiClient';
import type {CatalogEntry,CatalogPage} from './admin.service';
export type CatalogKind='subjects'|'topics';
export type ProposalStatus='pending'|'changes_requested'|'approved'|'rejected';
export interface CatalogProposal {id:string;owner_id:string;kind:CatalogKind;name:string;category:string|null;aliases:string[];reason:string;status:ProposalStatus;version:number;reviewer_feedback:string|null;reviewed_at:string|null;catalog_entry_id:string|null;created_at:string;updated_at:string;owner?:{display_name?:string;first_name?:string;last_name?:string}}
export interface ProposalDocument {id?:string;expected_version?:number;kind:CatalogKind;name:string;category:string|null;aliases:string[];reason:string}
export const PROPOSAL_LABELS:Record<ProposalStatus,string>={pending:'En revisión',changes_requested:'Con orientación para mejorar',approved:'Incorporada al catálogo',rejected:'No incorporada'};
export const academicService={
 context:()=>apiClient.get<{ready:boolean}>('/academic/context'),
 catalog:(kind:CatalogKind,search='',page=1)=>apiClient.get<CatalogPage>('/academic/catalog',{params:{kind,search,page}}),
 save:(kind:CatalogKind,document:{id?:string;name:string;category:string|null;aliases?:string[];expected_version?:number;reason:string})=>apiClient.post<CatalogEntry>('/academic/catalog/'+kind,document),
 contributionStatus:()=>apiClient.get<{ready:boolean;canPropose:boolean}>('/academic/contribution-status'),
 mine:()=>apiClient.get<CatalogProposal[]>('/academic/proposals/mine'),
 submit:(document:ProposalDocument)=>apiClient.post<CatalogProposal>('/academic/proposals',document),
 proposals:(status:ProposalStatus|'all'='pending',page=1)=>apiClient.get<{items:CatalogProposal[];total:number;page:number;pageSize:number}>('/academic/proposals',{params:{status,page}}),
 review:(id:string,expected_version:number,decision:Exclude<ProposalStatus,'pending'>,feedback:string)=>apiClient.post<CatalogProposal>('/academic/proposals/'+encodeURIComponent(id)+'/review',{expected_version,decision,feedback}),
 history:()=>apiClient.get<{id:string;actor_id:string|null;action:string;entity_kind:string;entity_id:string;reason:string;created_at:string}[]>('/academic/history'),
};
