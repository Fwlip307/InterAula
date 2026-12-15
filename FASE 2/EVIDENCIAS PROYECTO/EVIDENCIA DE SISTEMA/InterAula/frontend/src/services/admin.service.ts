import { apiClient } from '../lib/apiClient';
export interface AdminContext { canManageCatalog: boolean; canReviewTutors: boolean; schemaReady: boolean; accountRestricted?: boolean; role?: 'user' | 'professor' | 'admin'; roleSource?: 'centralized' | 'legacy'; canReviewIncidents?: boolean }
export interface CatalogEntry { id: string; name: string; category: string | null; aliases?: string[]; catalog_version: number }
export interface CatalogPage { items: CatalogEntry[]; total: number; page: number; pageSize: number }
export interface AccountRestriction { id: string; caseId: string; reason: string; startsAt: string; endsAt: string | null; canRevoke: boolean; appealed?: boolean; appealMessage?: string | null }
export interface ManagedUser { id: string; display_name: string | null; first_name: string | null; last_name: string | null; email: string; institution: string | null; career: string | null; created_at: string; role?: 'user' | 'professor' | 'admin'; emailConfirmed?: boolean; verifiedSubjects?: number; isProfessor: boolean; isTutor: boolean; isAdmin?: boolean; restrictions?: AccountRestriction[] }
export interface ManagedUserPage { items: ManagedUser[]; total: number; page: number; pageSize: number; governanceReady?: boolean }
export interface WordRule { id: string; term: string; enabled: boolean; version: number; created_at: string; updated_at: string }
export interface WordRulePage { items: WordRule[]; total: number; page: number; pageSize: number }
export interface AdminOverview { users: number | null; professors: number | null; administrators: number | null; subjects: number | null; openReports: number | null; appeals: number | null; activeSuspensions: number | null; expiringSuspensions: number | null; wordRules: number | null; rolesReady: boolean }
export interface AdminAuditEntry { id: string; actor_id: string | null; action: string; entity_kind: string; entity_id: string; reason: string; created_at: string; actor: { name: string; email: string } | null; target: { name: string; email: string } | null; beforeRole: string | null; afterRole: string | null }
export interface AdminHistoryQuery { search?: string; kind?: string; page?: number; from?: string; to?: string }
export interface AdminHistoryPage { items: AdminAuditEntry[]; total: number; page: number; pageSize: number }
export const adminService = {
    deletionContext: () => apiClient.get<{ ready: boolean }>('/admin/deletions/context'),
    deleteAccount: (id: string, document: { email: string; expected_role: 'user' | 'professor' | 'admin'; reason: string; confirmed: true }) => apiClient.delete<{ deleted: boolean; id: string }>('/admin/users/' + encodeURIComponent(id), { body: document }),
    deleteSubject: (id: string, document: { expected_version: number; reason: string; confirmed: true }) => apiClient.delete<{ deleted: boolean; id: string }>('/admin/catalog/subjects/' + encodeURIComponent(id), { body: document }),
    forumContext: () => apiClient.get<{ ready: boolean }>('/admin/forum/context'),
    removeForumContent: (document: { kind: 'post' | 'reply'; id: string; expected_updated_at: string; reason: string; confirmed: true }) => apiClient.post<{ removed: boolean; id: string; kind: 'post' | 'reply'; parentPostId: string; affectedReplies: number }>('/admin/forum/remove', document),
    lookupAccount: (email: string) => apiClient.get<{ account: ManagedUser; rolesReady: boolean; governanceReady: boolean }>('/admin/accounts/lookup', { params: { email } }),
    history: (query: AdminHistoryQuery = {}) => apiClient.get<AdminHistoryPage>('/admin/history', { params: query }),
    context: () => apiClient.get<AdminContext>('/admin/context', { cache: 'no-store' }),
    sessionAccess: () => apiClient.get<{ role: 'user' | 'professor' | 'admin' }>('/session/access', { cache: 'no-store' }),
    assignRole: (document: { email: string; role: 'user' | 'professor' | 'admin'; expected_role: 'user' | 'professor' | 'admin' }) => apiClient.post<{ profile_id: string; role: 'user' | 'professor' | 'admin' }>('/admin/roles', document),
    overview: () => apiClient.get<AdminOverview>('/admin/overview'),
    users: (search = '', page = 1, role = 'all') => apiClient.get<ManagedUserPage>('/admin/users', { params: { search, page, role } }),
    governance: () => apiClient.get<{ ready: boolean }>('/admin/governance'),
    suspend: (id: string, document: { days: number; reason: string; confirmed: true }) => apiClient.post('/admin/users/' + encodeURIComponent(id) + '/restrictions', document),
    restore: (id: string, document: { reason: string; confirmed: true }) => apiClient.post('/admin/restrictions/' + encodeURIComponent(id) + '/revoke', document),
    wordRules: (search = '', page = 1) => apiClient.get<WordRulePage>('/admin/word-rules', { params: { search, page } }),
    saveWordRule: (document: { id?: string; term: string; enabled: boolean; expected_version?: number; reason: string }) => apiClient.post<WordRule>('/admin/word-rules', document),
    catalog: (kind: 'subjects' | 'topics', search = '', page = 1) => apiClient.get<CatalogPage>('/admin/catalog', { params: { kind, search, page } }),
    save: (kind: 'subjects' | 'topics', document: { id?: string; name: string; category: string | null; aliases?: string[]; expected_version?: number; reason: string }) => apiClient.post<CatalogEntry>('/admin/catalog/' + kind, document),
    designate: (document: { email: string; enabled: boolean; identity_checked: true; reason: string }) => apiClient.post('/admin/validators', document),
    audit: () => apiClient.get<{ id: string; actor_id: string | null; action: string; entity_kind: string; entity_id: string; reason: string; created_at: string }[]>('/admin/audit'),
};
