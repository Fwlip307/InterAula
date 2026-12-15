import { z } from 'zod';
import type { AuthenticatedUser } from '../types/index.js';
import { getAdminSupabase } from '../lib/supabase.js';
import { requireCatalogAdmin } from '../lib/administrationPermissions.js';
import { HttpError, requireDatabaseResult } from '../lib/httpError.js';

export const accountRestrictionSchema = z.object({ days: z.union([z.literal(0), z.literal(1), z.literal(7), z.literal(30)]), confirmed: z.literal(true) }).strict();
export const adminRestoreAccountSchema = z.object({ confirmed: z.literal(true), reason: z.string().trim().min(40).max(2000).optional() }).strict();
export const professorRestrictionSchema = z.object({ days: z.union([z.literal(1), z.literal(7)]), reason: z.string().trim().min(40).max(2000), confirmed: z.literal(true) }).strict();
export const professorUsersQuerySchema = z.object({ search: z.string().trim().max(120).default(''), page: z.coerce.number().int().min(1).max(10000).default(1) }).strict();
export const restoreAccountSchema = z.object({ reason: z.string().trim().min(40).max(2000), confirmed: z.literal(true) }).strict();
export const wordRuleSchema = z.object({ id: z.string().guid().optional(), term: z.string().trim().min(2).max(80), enabled: z.boolean(), expected_version: z.number().int().positive().optional(), reason: z.string().trim().min(15).max(2000) }).strict();
export const wordRuleQuery = z.object({ search: z.string().trim().max(80).default(''), page: z.coerce.number().int().min(1).max(10000).default(1) }).strict();
const missing = (code: unknown) => ['42P01', '42883', 'PGRST202', 'PGRST204', 'PGRST205', '42703'].includes(String(code));
function result(response: any): any {
    if (missing(response.error?.code)) throw new HttpError(503, 'Las suspensiones y el filtro de palabras todavía no están habilitados.', 'GOVERNANCE_NOT_READY');
    if (response.error?.code === '40001') throw new HttpError(409, 'El registro cambió o ya no está activo. Actualiza antes de continuar.');
    if (response.error?.code === '23505') throw new HttpError(409, 'Esta expresión ya está registrada. Edita la regla existente.');
    if (response.error?.code === '23514') throw new HttpError(400, 'Revisa los datos y los límites de la operación.');
    if (response.error?.code === '42501') throw new HttpError(403, 'No puedes realizar esta acción sobre esa cuenta o medida.');
    return requireDatabaseResult(response, 'No pudimos completar la operación administrativa.');
}
export const governanceService = {
    async state(user: AuthenticatedUser, ids: string[] = []): Promise<{ ready: boolean; accounts: any[] }> {
        await requireCatalogAdmin(user);
        const db = getAdminSupabase();
        const response = await db.rpc('admin_governance_state', { p_actor: user.id, p_ids: ids });
        if (missing(response.error?.code)) return { ready: false, accounts: [] };
        const data = result(response);
        if (!data || !Array.isArray(data.accounts)) throw new HttpError(503, 'No pudimos comprobar el estado de las cuentas.');
        const caseIds = [...new Set(data.accounts.flatMap((acc: any) => (acc.restrictions || []).map((r: any) => r.caseId)).filter(Boolean))];
        const appealMessages = new Map<string, string>();
        if (caseIds.length) {
            const evs = await db.from('community_incident_events').select('incident_id,body,created_at').in('incident_id', caseIds).eq('kind', 'appeal').order('created_at', { ascending: false });
            if (!evs.error && Array.isArray(evs.data)) {
                for (const ev of evs.data) {
                    if (ev.incident_id && !appealMessages.has(ev.incident_id)) appealMessages.set(ev.incident_id, ev.body);
                }
            }
        }
        const accounts = data.accounts.map((acc: any) => ({
            ...acc,
            restrictions: (acc.restrictions || []).map((r: any) => ({
                ...r,
                canRevoke: true,
                appealMessage: appealMessages.get(r.caseId) || null,
            })),
        }));
        return { ready: true, accounts };
    },
    async restrict(user: AuthenticatedUser, target: string, document: z.infer<typeof accountRestrictionSchema>) {
        await requireCatalogAdmin(user);
        if (document.confirmed !== true) throw new HttpError(400, 'Confirma la suspensión de la cuenta.');
        if (target === user.id) throw new HttpError(403, 'No puedes suspender tu propia cuenta.');
        return result(await getAdminSupabase().rpc('admin_restrict_account', { p_actor: user.id, p_target: target, p_days: document.days, p_reason: document.days === 0 ? 'Suspensión de cuenta sin vencimiento confirmada por un administrador desde la gestión de usuarios.' : 'Suspensión de cuenta por ' + document.days + ' días confirmada por un administrador desde la gestión de usuarios.' }));
    },
    async restore(user: AuthenticatedUser, id: string, document: z.infer<typeof adminRestoreAccountSchema>) {
        await requireCatalogAdmin(user);
        if (document.confirmed !== true) throw new HttpError(400, 'Confirma la retirada de la suspensión.');
        const reason = document.reason?.trim() || 'Retirada de suspensión confirmada por un administrador desde la gestión de usuarios.';
        const db = getAdminSupabase();
        const rpcRes = await db.rpc('admin_revoke_account_restriction', { p_actor: user.id, p_id: id, p_reason: reason });
        if (!rpcRes.error) return result(rpcRes);
        if (rpcRes.error.code !== '42501') return result(rpcRes);
        // Permite al administrador levantar cualquier suspensión de cuenta vigente (incluso si fue apelada o creada desde un expediente)
        const measure = result(await db.from('moderation_measures').select('id,incident_id,finding_id,subject_id,scope,ends_at,revoked_at').eq('id', id).eq('scope', 'account').maybeSingle());
        if (!measure) throw new HttpError(404, 'Suspensión no encontrada.');
        if (measure.revoked_at || (measure.ends_at && new Date(measure.ends_at).getTime() <= Date.now())) throw new HttpError(409, 'La suspensión ya no está activa.');
        const nowIso = new Date().toISOString();
        result(await db.from('moderation_measures').update({ revoked_at: nowIso, revoked_by: user.id, revocation_reason: reason }).eq('id', id));
        if (measure.finding_id) {
            await db.from('moderation_findings').update({ overturned_at: nowIso, overturned_by: user.id }).eq('id', measure.finding_id).is('overturned_at', null);
        }
        await db.from('community_incidents').update({ status: 'resolved', resolution: reason, resolved_by: user.id, updated_at: nowIso }).eq('id', measure.incident_id);
        result(await db.from('community_incident_events').insert({ incident_id: measure.incident_id, actor_id: user.id, kind: 'restriction_revoked', body: reason, audience: 'parties' }));
        result(await db.from('catalog_admin_audit').insert({
            actor_id: user.id,
            action: 'restore',
            entity_kind: 'account_restriction',
            entity_id: id,
            reason,
            before_value: { profile_id: measure.subject_id, active: true },
            after_value: { active: false, revoked_by_role: 'admin' },
        }));
        try {
            await db.rpc('enqueue_user_notice', { p_user: measure.subject_id, p_key: 'restriction-revoked:' + id, p_title: 'Suspensión retirada', p_body: 'La suspensión administrativa fue retirada. Ya puedes volver a acceder a InterAula.', p_href: '/support?case=' + measure.incident_id });
        } catch {
            // La revocación ya quedó registrada aunque el aviso sea opcional
        }
        return { id, revoked: true };
    },
    async rules(user: AuthenticatedUser, query: z.infer<typeof wordRuleQuery>) {
        await requireCatalogAdmin(user);
        let q = getAdminSupabase().from('platform_word_rules').select('id,term,enabled,version,created_at,updated_at', { count: 'exact' }).order('created_at', { ascending: false }).order('id');
        if (query.search) q = q.ilike('term', '%' + query.search.replace(/[\\%_]/g, '\\$&') + '%');
        const response = await q.range((query.page - 1) * 20, query.page * 20 - 1);
        return { items: result(response), total: response.count || 0, page: query.page, pageSize: 20 };
    },
    async saveRule(user: AuthenticatedUser, document: z.infer<typeof wordRuleSchema>) {
        await requireCatalogAdmin(user);
        return result(await getAdminSupabase().rpc('admin_save_word_rule', { p_actor: user.id, p_document: document }));
    },
    async professorUsers(user: AuthenticatedUser, query: z.infer<typeof professorUsersQuerySchema>) {
        if (user.platformAccess?.role !== 'professor') throw new HttpError(403, 'Esta vista corresponde únicamente al panel de profesor.');
        const db = getAdminSupabase();
        let q = db.from('profiles').select('id,display_name,first_name,last_name,email,career,created_at,access:user_access!user_access_user_id_fkey!inner(role)', { count: 'exact' }).eq('access.role', 'user').order('created_at', { ascending: false }).order('id');
        if (query.search) {
            const literal = '"%' + query.search.replace(/[\\%_"]/g, '\\$&') + '%"';
            q = q.or(['display_name', 'first_name', 'last_name', 'email'].map(column => column + '.ilike.' + literal).join(','));
        }
        const response = await q.range((query.page - 1) * 20, query.page * 20 - 1);
        const rows = result(response) as any[];
        const ids = rows.map(row => row.id);
        const now = new Date().toISOString();
        const activeMeasures = ids.length ? (result(await db.from('moderation_measures').select('id,incident_id,subject_id,issued_by,reason,starts_at,ends_at').in('subject_id', ids).eq('scope', 'account').is('revoked_at', null).lte('starts_at', now).or('ends_at.is.null,ends_at.gt.' + now).order('starts_at', { ascending: false })) as any[]) : [];
        const incidentIds = [...new Set(activeMeasures.map(m => m.incident_id).filter(Boolean))];
        const incidents = incidentIds.length ? (result(await db.from('community_incidents').select('id,appeal_used').in('id', incidentIds)) as any[]) : [];
        const appealedMap = new Map<string, boolean>(incidents.map(inc => [inc.id, Boolean(inc.appeal_used)]));
        const appealMessages = new Map<string, string>();
        if (incidentIds.length) {
            const evs = await db.from('community_incident_events').select('incident_id,body,created_at').in('incident_id', incidentIds).eq('kind', 'appeal').order('created_at', { ascending: false });
            if (!evs.error && Array.isArray(evs.data)) {
                for (const ev of evs.data) {
                    if (ev.incident_id && !appealMessages.has(ev.incident_id)) appealMessages.set(ev.incident_id, ev.body);
                }
            }
        }
        const restrictionsByUser = new Map<string, any[]>();
        for (const m of activeMeasures) {
            const appealed = appealedMap.get(m.incident_id) || false;
            const list = restrictionsByUser.get(m.subject_id) || [];
            list.push({
                id: m.id,
                caseId: m.incident_id,
                reason: m.reason,
                startsAt: m.starts_at,
                endsAt: m.ends_at,
                appealed,
                appealMessage: appealMessages.get(m.incident_id) || null,
                issuedByMe: m.issued_by === user.id,
                canRevoke: m.issued_by === user.id && m.ends_at !== null,
            });
            restrictionsByUser.set(m.subject_id, list);
        }
        return {
            items: rows.map(({ access: _access, ...row }) => ({
                ...row,
                restrictions: restrictionsByUser.get(row.id) || [],
            })),
            total: response.count || 0,
            page: query.page,
            pageSize: 20,
        };
    },
    async professorRestrict(user: AuthenticatedUser, target: string, document: z.infer<typeof professorRestrictionSchema>) {
        if (user.platformAccess?.role !== 'professor') throw new HttpError(403, 'Solo un profesor autorizado puede aplicar suspensiones temporales desde este panel.');
        if (document.confirmed !== true) throw new HttpError(400, 'Confirma la suspensión de la cuenta.');
        if (target === user.id) throw new HttpError(403, 'No puedes suspender tu propia cuenta.');
        if (document.days !== 1 && document.days !== 7) throw new HttpError(400, 'Un profesor solo puede aplicar suspensiones temporales de 1 día o hasta 1 semana (7 días).');
        const db = getAdminSupabase();
        const targetAccess = result(await db.from('user_access').select('user_id,role').eq('user_id', target).maybeSingle());
        if (!targetAccess) throw new HttpError(404, 'Cuenta no encontrada.');
        if (targetAccess.role !== 'user') throw new HttpError(403, 'Los profesores solo pueden suspender temporalmente cuentas de estudiantes o tutores.');
        const nowIso = new Date().toISOString();
        const existingActive = result(await db.from('moderation_measures').select('id').eq('subject_id', target).eq('scope', 'account').is('revoked_at', null).lte('starts_at', nowIso).or('ends_at.is.null,ends_at.gt.' + nowIso).limit(1)) as any[];
        if (existingActive.length > 0) throw new HttpError(409, 'La cuenta ya tiene una suspensión activa.');
        const reason = document.reason.trim();
        const endsAt = new Date(Date.now() + document.days * 86_400_000).toISOString();
        const incident = result(await db.from('community_incidents').insert({
            reporter_id: user.id,
            respondent_id: target,
            target_kind: 'profile',
            target_id: target,
            category: 'other',
            description: reason,
            status: 'resolved',
            shared_summary: reason,
            resolved_by: user.id,
            resolution: reason,
        }).select('id').single()) as { id: string };
        result(await db.from('community_incident_events').insert({ incident_id: incident.id, actor_id: user.id, kind: 'resolve', body: reason, audience: 'parties' }));
        const finding = result(await db.from('moderation_findings').insert({
            incident_id: incident.id,
            subject_id: target,
            reviewer_id: user.id,
            severity: 'serious',
            reason,
            fact_key: 'prof-case:' + incident.id,
        }).select('id').single()) as { id: string };
        const measure = result(await db.from('moderation_measures').insert({
            incident_id: incident.id,
            finding_id: finding.id,
            subject_id: target,
            issued_by: user.id,
            scope: 'account',
            reason,
            ends_at: endsAt,
        }).select('id,ends_at').single()) as { id: string; ends_at: string };
        // Cancelar reservas futuras afectadas sin borrar historial académico
        await db.from('tutoring_sessions').update({ status: 'cancelled', cancellation_reason: 'La sesión se canceló porque un participante no está disponible.' }).in('status', ['pending', 'accepted']).gt('scheduled_at', nowIso).or(`student_id.eq.${target},tutor_id.eq.${target}`);
        await db.from('tutoring_workshops').update({ status: 'cancelled' }).eq('tutor_id', target).eq('status', 'scheduled').gt('scheduled_at', nowIso);
        result(await db.from('catalog_admin_audit').insert({
            actor_id: user.id,
            action: 'suspend',
            entity_kind: 'account_restriction',
            entity_id: measure.id,
            reason,
            after_value: { profile_id: target, case_id: incident.id, ends_at: endsAt, days: document.days, issued_by_role: 'professor' },
        }));
        try {
            await db.rpc('enqueue_user_notice', { p_user: target, p_key: 'measure:' + measure.id, p_title: 'Tu cuenta tiene una suspensión temporal', p_body: 'Consulta el motivo, la duración y la opción de apelación.', p_href: '/support?case=' + incident.id });
        } catch {
            // La suspensión ya fue persistida aunque el aviso sea opcional
        }
        return { id: measure.id, caseId: incident.id, endsAt: measure.ends_at, days: document.days };
    },
    async professorRevoke(user: AuthenticatedUser, restrictionId: string, document: z.infer<typeof restoreAccountSchema>) {
        if (user.platformAccess?.role !== 'professor') throw new HttpError(403, 'Solo un profesor autorizado puede retirar sus suspensiones temporales.');
        const db = getAdminSupabase();
        const measure = result(await db.from('moderation_measures').select('id,incident_id,finding_id,subject_id,issued_by,scope,ends_at,revoked_at').eq('id', restrictionId).eq('scope', 'account').maybeSingle());
        if (!measure) throw new HttpError(404, 'Suspensión no encontrada.');
        if (measure.issued_by !== user.id || measure.ends_at === null) throw new HttpError(403, 'Solo puedes retirar suspensiones temporales emitidas por ti.');
        if (measure.revoked_at || new Date(measure.ends_at).getTime() <= Date.now()) throw new HttpError(409, 'La suspensión ya no está activa.');
        const reason = document.reason.trim();
        const nowIso = new Date().toISOString();
        result(await db.from('moderation_measures').update({ revoked_at: nowIso, revoked_by: user.id, revocation_reason: reason }).eq('id', restrictionId));
        if (measure.finding_id) {
            await db.from('moderation_findings').update({ overturned_at: nowIso, overturned_by: user.id }).eq('id', measure.finding_id).is('overturned_at', null);
        }
        await db.from('community_incidents').update({ status: 'resolved', resolution: reason, resolved_by: user.id, updated_at: nowIso }).eq('id', measure.incident_id);
        result(await db.from('community_incident_events').insert({ incident_id: measure.incident_id, actor_id: user.id, kind: 'restriction_revoked', body: reason, audience: 'parties' }));
        result(await db.from('catalog_admin_audit').insert({
            actor_id: user.id,
            action: 'restore',
            entity_kind: 'account_restriction',
            entity_id: restrictionId,
            reason,
            before_value: { profile_id: measure.subject_id, active: true },
            after_value: { active: false, revoked_by_role: 'professor' },
        }));
        try {
            await db.rpc('enqueue_user_notice', { p_user: measure.subject_id, p_key: 'restriction-revoked:' + restrictionId, p_title: 'Suspensión temporal retirada', p_body: 'Tu suspensión temporal fue levantada. Ya puedes volver a acceder a InterAula.', p_href: '/support?case=' + measure.incident_id });
        } catch {
            // La revocación ya quedó registrada aunque el aviso sea opcional
        }
        return { id: restrictionId, revoked: true };
    },
};
