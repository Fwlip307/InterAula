import { getAdminSupabase } from '../lib/supabase.js';
import { COURSE_ID } from '../data/adaptiveCurriculum.js';
import { MODULE_QA_SET, MODULE_QA_SUBJECTS, moduleQaId } from './moduleQaData.js';

type QaKind = 'tutor' | 'alumno1' | 'alumno2' | 'profesor';

const QA_EMAILS: Record<QaKind, string> = {
  tutor: 'qa.tutor@interaula.example.invalid',
  alumno1: 'qa.alumno1@interaula.example.invalid',
  alumno2: 'qa.alumno2@interaula.example.invalid',
  profesor: 'qa.profesor@interaula.example.invalid',
};

const QA_BATCH = 'qa-modulos-2026-12-15';
const MIN_COMPLETION_MS = 15 * 60_000;

function assertOk(response: { data?: any; error?: { code?: string; message?: string } | null }, label: string): any {
  if (response.error) {
    throw new Error(`${label}: ${response.error.code || 'ERR'} — ${response.error.message || 'Unknown error'}`);
  }
  return response.data;
}

async function resolveQaAccounts() {
  const db = getAdminSupabase();
  const listRes = await db.auth.admin.listUsers({ perPage: 200 });
  if (listRes.error) {
    throw new Error(`LIST_USERS: ${listRes.error.code || 'ERR'} — ${listRes.error.message || 'Unknown error'}`);
  }
  const users = listRes.data?.users || [];

  const accounts = {} as Record<QaKind, string>;
  for (const [kind, email] of Object.entries(QA_EMAILS) as [QaKind, string][]) {
    const found = users.find(
      (u) => u.email?.toLowerCase() === email && u.app_metadata?.qa_batch === QA_BATCH
    );
    if (!found) {
      throw new Error(`No se encontró la cuenta QA verificada para ${kind} (${email}).`);
    }
    accounts[kind] = found.id;
  }
  return accounts;
}

function buildComplementPlan(accounts: Record<QaKind, string>) {
  // 1) Las 3 sesiones QA aceptadas (1 por materia), listas para completar y valorar cuando cumplan los 15 min reales
  const sessionCompletions = MODULE_QA_SUBJECTS.map((subject, idx) => {
    const sessionId = moduleQaId(`session:${subject.key}:1`);
    const reviewId = moduleQaId(`review:${subject.key}:1`);
    const prefix = `[PRUEBA ${subject.key.toUpperCase()}]`;
    const reviewSpec = [
      { comm: 10, know: 10, punct: 9, comment: `${prefix} Valoración simulada: explicó ${subject.units[1].toLowerCase()} con ejemplos claros y respetó el ritmo paso a paso.` },
      { comm: 9, know: 10, punct: 10, comment: `${prefix} Valoración simulada: resolvimos casos borde de ${subject.units[1].toLowerCase()} y quedó todo comprobado.` },
      { comm: 10, know: 9, punct: 10, comment: `${prefix} Valoración simulada: excelente apoyo práctico en ${subject.units[1].toLowerCase()} con ejercicios reproducibles.` },
    ][idx];

    return {
      subjectKey: subject.key,
      subjectName: subject.name,
      sessionId,
      reviewId,
      reviewSpec,
    };
  });

  // 2) 3 metas adaptativas en Cálculo (piloto adaptativo BKT)
  const adaptiveGoals = [
    { user_id: accounts.alumno1, course_id: COURSE_ID, goal_skill_id: 'chain' },
    { user_id: accounts.alumno2, course_id: COURSE_ID, goal_skill_id: 'power-rule' },
    { user_id: accounts.tutor, course_id: COURSE_ID, goal_skill_id: 'optimization' },
  ];

  // 3) Perfiles completos + avatares genéricos de InterAula para las 4 cuentas QA
  const profilePatches: { id: string; kind: QaKind; patch: Record<string, any> }[] = [
    {
      id: accounts.tutor,
      kind: 'tutor',
      patch: {
        avatar_url: '/avatars/preset-1.svg',
        profile_completed: true,
        location: 'SEDE PLAZA VESPUCIO',
        bio: '[PRUEBA] Tutor de pruebas acreditado en Cálculo Diferencial, Programación de Algoritmos y Programación de Base de Datos.',
        available_for_tutoring: true,
        available_for_projects: true,
      },
    },
    {
      id: accounts.alumno1,
      kind: 'alumno1',
      patch: {
        avatar_url: '/avatars/preset-2.svg',
        profile_completed: true,
        location: 'SEDE PLAZA VESPUCIO',
        bio: '[PRUEBA] Alumna de pruebas recorriendo rutas de aprendizaje, tutorías, talleres y proyectos en 3 materias.',
        available_for_projects: true,
      },
    },
    {
      id: accounts.alumno2,
      kind: 'alumno2',
      patch: {
        avatar_url: '/avatars/preset-4.svg',
        profile_completed: true,
        location: 'SEDE ANTONIO VARAS',
        bio: '[PRUEBA] Alumno de pruebas participando en foro, proyectos colaborativos y postulando a acreditación como tutor.',
        available_for_projects: true,
      },
    },
    {
      id: accounts.profesor,
      kind: 'profesor',
      patch: {
        avatar_url: '/avatars/preset-5.svg',
        profile_completed: true,
        location: 'SEDE ANTONIO VARAS',
        bio: '[PRUEBA] Profesor validador académico para revisar acreditaciones, desafíos del foro y talleres en vivo.',
      },
    },
  ];

  return { sessionCompletions, adaptiveGoals, profilePatches };
}

async function main() {
  const command = process.argv[2] || 'plan';
  const db = getAdminSupabase();
  const accounts = await resolveQaAccounts();
  const plan = buildComplementPlan(accounts);

  if (command === 'plan') {
    const existingSessions = assertOk(
      await db
        .from('tutoring_sessions')
        .select('id, subject_id, status, scheduled_at')
        .in(
          'id',
          plan.sessionCompletions.map((s) => s.sessionId)
        ),
      'PLAN_SESSIONS'
    ) || [];

    const nowMs = Date.now();
    const sessionReadiness = plan.sessionCompletions.map((item) => {
      const row = existingSessions.find((s: any) => s.id === item.sessionId);
      const scheduledMs = row ? Date.parse(row.scheduled_at) : Number.NaN;
      const eligibleAt = Number.isFinite(scheduledMs) ? new Date(scheduledMs + MIN_COMPLETION_MS).toISOString() : null;
      return {
        subject: item.subjectName,
        sessionId: item.sessionId,
        currentStatus: row?.status || 'missing',
        eligibleNow: row ? row.status === 'completed' || (row.status === 'accepted' && nowMs >= scheduledMs + MIN_COMPLETION_MS) : false,
        eligibleAt,
      };
    });

    console.log(
      JSON.stringify(
        {
          dryRun: true,
          dataset: `${MODULE_QA_SET}:complement`,
          qaAccounts: accounts,
          sessionReadiness,
          adaptiveGoals: plan.adaptiveGoals.length,
          profileUpdates: plan.profilePatches.length,
        },
        null,
        2
      )
    );
    return;
  }

  if (command === 'apply') {
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const sessionResults: Record<string, any>[] = [];

    // 1. Completar y valorar únicamente sesiones QA cuya ventana real de 15 min ya se cumplió (sin evadir triggers)
    for (const item of plan.sessionCompletions) {
      const row = assertOk(
        await db
          .from('tutoring_sessions')
          .select('id, tutor_id, student_id, status, scheduled_at, completion_verified_at')
          .eq('id', item.sessionId)
          .maybeSingle(),
        `FETCH_SESSION_${item.subjectKey}`
      );
      if (!row) {
        sessionResults.push({ subject: item.subjectName, status: 'missing' });
        continue;
      }

      const scheduledMs = Date.parse(row.scheduled_at);
      const eligibleAtMs = scheduledMs + MIN_COMPLETION_MS;
      if (row.status === 'accepted' && nowMs < eligibleAtMs) {
        sessionResults.push({
          subject: item.subjectName,
          sessionId: item.sessionId,
          status: 'deferred_by_15min_policy',
          eligibleAt: new Date(eligibleAtMs).toISOString(),
        });
        continue;
      }

      const joinedIso = new Date(scheduledMs).toISOString();
      const activeSeconds = Math.max(900, Math.min(2700, Math.floor((nowMs - scheduledMs) / 1000)));
      for (const participantId of [row.tutor_id, row.student_id]) {
        assertOk(
          await db.from('tutoring_attendance').upsert(
            {
              session_id: row.id,
              user_id: participantId,
              first_joined_at: joinedIso,
              last_seen_at: nowIso,
              left_at: nowIso,
              active_seconds: activeSeconds,
            },
            { onConflict: 'session_id,user_id' }
          ),
          `UPSERT_ATTENDANCE_${item.subjectKey}`
        );
      }

      if (row.status === 'accepted' || row.status === 'in_progress') {
        assertOk(
          await db
            .from('tutoring_sessions')
            .update({
              status: 'completed',
              student_joined_at: joinedIso,
              tutor_joined_at: joinedIso,
              both_connected_at: joinedIso,
              actual_duration_minutes: Math.max(15, Math.floor(activeSeconds / 60)),
              attendance_verified: true,
              completion_policy_version: 1,
              completion_method: 'both_confirmed',
              completion_verified_at: nowIso,
              tutor_completion_confirmed_at: nowIso,
              student_completion_confirmed_at: nowIso,
            })
            .eq('id', row.id),
          `COMPLETE_SESSION_${item.subjectKey}`
        );
      }

      const existingReview = assertOk(
        await db.from('tutoring_reviews').select('id').eq('session_id', row.id).maybeSingle(),
        `CHECK_REVIEW_${item.subjectKey}`
      );
      if (!existingReview) {
        assertOk(
          await db.from('tutoring_reviews').insert({
            id: item.reviewId,
            session_id: row.id,
            student_id: row.student_id,
            tutor_id: row.tutor_id,
            communication_score: item.reviewSpec.comm,
            knowledge_score: item.reviewSpec.know,
            punctuality_score: item.reviewSpec.punct,
            comment: item.reviewSpec.comment,
          }),
          `INSERT_REVIEW_${item.subjectKey}`
        );
      }

      sessionResults.push({
        subject: item.subjectName,
        sessionId: item.sessionId,
        status: 'completed_and_reviewed',
      });
    }

    // 2. Upsert de las 3 metas adaptativas en Cálculo
    for (const goal of plan.adaptiveGoals) {
      assertOk(
        await db
          .from('adaptive_learning_goals')
          .upsert({ ...goal, updated_at: nowIso }, { onConflict: 'user_id,course_id' }),
        `UPSERT_ADAPTIVE_GOAL_${goal.goal_skill_id}`
      );
    }

    // 3. Completar perfiles y asignar avatares genéricos de InterAula SOLO a las 4 cuentas QA
    for (const item of plan.profilePatches) {
      assertOk(
        await db.from('profiles').update(item.patch).eq('id', item.id),
        `UPDATE_QA_PROFILE_${item.kind}`
      );
    }

    console.log(
      JSON.stringify(
        {
          applied: true,
          dataset: `${MODULE_QA_SET}:complement`,
          sessionResults,
          adaptiveGoalsUpserted: plan.adaptiveGoals.length,
          qaProfilesUpdated: plan.profilePatches.length,
        },
        null,
        2
      )
    );
    return;
  }

  if (command === 'verify') {
    const [sessions, attendance, reviews, badges, goals, reputation, stats, profiles] = await Promise.all([
      db.from('tutoring_sessions').select('id, subject_id, status, scheduled_at, completion_verified_at, attendance_verified').eq('tutor_id', accounts.tutor),
      db.from('tutoring_attendance').select('session_id, user_id, active_seconds'),
      db.from('tutoring_reviews').select('id, session_id, student_id, communication_score, knowledge_score, punctuality_score, overall_score').eq('tutor_id', accounts.tutor),
      db.from('user_badges').select('id, profile_id, badge:badges(code, name)').eq('profile_id', accounts.tutor),
      db.from('adaptive_learning_goals').select('user_id, course_id, goal_skill_id'),
      db.from('tutor_reputation_public').select('*').eq('profile_id', accounts.tutor).maybeSingle(),
      db.from('tutor_statistics_view').select('*').eq('profile_id', accounts.tutor).maybeSingle(),
      db.from('profiles').select('id, display_name, avatar_url, profile_completed, location, bio').in('id', Object.values(accounts)),
    ]);

    const sRows = assertOk(sessions, 'VERIFY_SESSIONS') || [];
    const aRows = assertOk(attendance, 'VERIFY_ATTENDANCE') || [];
    const rRows = assertOk(reviews, 'VERIFY_REVIEWS') || [];
    const bRows = assertOk(badges, 'VERIFY_BADGES') || [];
    const gRows = assertOk(goals, 'VERIFY_GOALS') || [];
    const repRow = assertOk(reputation, 'VERIFY_REPUTATION');
    const statRow = assertOk(stats, 'VERIFY_STATS');
    const pRows = assertOk(profiles, 'VERIFY_PROFILES') || [];

    const completedCount = sRows.filter((s: any) => s.status === 'completed').length;
    const checks = [
      { name: 'Al menos 1 tutoría completada con evidencia real (regla 15 min respetada)', passed: completedCount >= 1 },
      { name: 'Asistencia registrada en tutoring_attendance', passed: aRows.length >= 2 },
      { name: 'Reseña registrada en tutoring_reviews', passed: rRows.length >= 1 },
      { name: 'Insignia tutoring_1 otorgada automáticamente por trigger SQL', passed: bRows.some((b: any) => b.badge?.code === 'tutoring_1') },
      { name: '3 metas adaptativas configuradas en Cálculo', passed: gRows.length >= 3 },
      { name: 'Vista tutor_reputation_public refleja sesiones válidas y reseñas', passed: Number(repRow?.valid_sessions || 0) >= 1 && Number(repRow?.recent_reviews || 0) >= 1 },
      { name: 'Vista tutor_statistics_view refleja promedio y completadas', passed: Number(statRow?.total_completed_tutorings || 0) >= 1 && Number(statRow?.total_reviews_received || 0) >= 1 },
      { name: '4 perfiles QA completos con avatares genéricos de InterAula', passed: pRows.length === 4 && pRows.every((p: any) => p.profile_completed === true && typeof p.avatar_url === 'string' && p.avatar_url.startsWith('/avatars/preset-')) },
    ];

    const allPassed = checks.every((c) => c.passed);
    console.log(
      JSON.stringify(
        {
          verified: allPassed,
          sessionStates: sRows.reduce((acc: Record<string, number>, row: any) => {
            acc[row.status] = (acc[row.status] || 0) + 1;
            return acc;
          }, {}),
          reputation: repRow,
          statistics: statRow,
          badges: bRows,
          adaptiveGoals: gRows,
          qaProfiles: pRows.map((p: any) => ({
            display_name: p.display_name,
            avatar_url: p.avatar_url,
            profile_completed: p.profile_completed,
            location: p.location,
          })),
          checks,
        },
        null,
        2
      )
    );
    if (!allPassed) {
      process.exitCode = 1;
    }
    return;
  }

  throw new Error('Usa plan, apply o verify.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
