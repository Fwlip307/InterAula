import { supabase } from '../lib/supabase';
import {tutoringReviewPayload} from '../utils/tutoringReview';
import { apiClient } from '../lib/apiClient';
import { API_ENDPOINTS } from '../constants/apiEndpoints';
import type { Profile, OfferedSubject, Subject } from '../types/profile';
import type {
  TutoringSession,
  CreateTutoringSessionDTO,
  TutoringReview,
  CreateTutoringReviewDTO,
  TutorStatistics,
  UserBadge,
  SessionStatus,
  SessionAttendanceResult,
  SessionPrepDTO,
  ClassroomSignalRecord,
  ClassroomSignalState,
} from '../types/tutoring';
import { workshopService } from './workshop.service';
import type {TutorPriority,TutorMatch,TutorModelMetadata,TutorDemo} from '../types/tutorRecommendations';

/**
 * Tutor disponible con materias ofrecidas, estadísticas e insignias.
 */
export interface AvailableTutor {
  profile: Profile;
  offeredSubjects: OfferedSubject[];
  statistics: TutorStatistics | null;
  badges: UserBadge[];
  inclusiveAccredited?: boolean;
  recommendation?:TutorMatch|null;
}

export const tutoringService = {
  getReputation:(id:string)=>apiClient.get<import('../types/reputation').ReputationResult>(API_ENDPOINTS.TUTORING.REPUTATION(id)),
  confirmCompletion:(id:string)=>apiClient.post<TutoringSession>(API_ENDPOINTS.TUTORING.CONFIRM_COMPLETION(id),{}),
  async getTutorRecommendations(filters?:{subjectId?:string;search?:string;onlyVerified?:boolean;onlyInclusive?:boolean;priority?:TutorPriority}):Promise<{tutors:AvailableTutor[];model:TutorModelMetadata;availableSubjects?:Subject[]}>{
    const data=await apiClient.get<{tutors:any[];model:TutorModelMetadata;availableSubjects?:Subject[]}>(API_ENDPOINTS.TUTORING.RECOMMENDED_TUTORS,{params:filters});
    const ids=data.tutors.map(t=>t.id),byId=new Map<string,UserBadge[]>();
    if(ids.length){
      const {data:badges}=await supabase.from('user_badges').select('*, badge:badges(*)').in('profile_id',ids);
      for(const badge of badges||[]){const rows=byId.get(badge.profile_id)||[];rows.push(badge as UserBadge);byId.set(badge.profile_id,rows);}
    }
    return {model:data.model,availableSubjects:data.availableSubjects,tutors:data.tutors.map(t=>({profile:t as Profile,offeredSubjects:t.profile_offered_subjects||[],
      statistics:t.statistics||null,badges:byId.get(t.id)||[],inclusiveAccredited:Boolean(t.inclusive_accredited),recommendation:t.recommendation||null}))};
  },
  getTutorDemo(priority:TutorPriority):Promise<TutorDemo>{return apiClient.get(API_ENDPOINTS.TUTORING.TUTOR_DEMO,{params:{priority}});},
  /**
   * Obtiene la lista de tutores disponibles (available_for_tutoring = true)
   * que ofrezcan al menos una materia, con filtros opcionales de materia y búsqueda.
   */
  async getAvailableTutors(filters?: {
    subjectId?: string;
    search?: string;
    onlyVerified?: boolean;
    onlyInclusive?: boolean;
  }): Promise<AvailableTutor[]> {
    try {
      const profilesData = await apiClient.get<any[]>(API_ENDPOINTS.TUTORING.TUTORS, { params: filters });

      // 2. Filtrar solo los que tienen al menos una materia ofrecida válida
      let filtered = (profilesData || []).filter((p: any) => {
        const offered = (p.profile_offered_subjects || []) as OfferedSubject[];
        if (offered.length === 0) return false;

        // Si hay filtro por materia específica
        if (filters?.subjectId && filters.subjectId !== 'all') {
          const teachesSubject = offered.some((o) => o.subject_id === filters.subjectId);
          if (!teachesSubject) return false;
        }

        // Si hay filtro de tutores verificados
        if (filters?.onlyVerified) {
          const hasVerified = offered.some((o) =>
            o.is_verified === true && (!filters.subjectId || filters.subjectId === 'all' || o.subject_id === filters.subjectId)
          );
          if (!hasVerified) return false;
        }

        // Si hay filtro de texto por nombre o materia
        if (filters?.search && filters.search.trim() !== '') {
          const term = filters.search.toLowerCase().trim();
          const fullName = `${p.first_name || ''} ${p.last_name || ''} ${p.display_name || ''}`.toLowerCase();
          const matchesSubject = offered.some((o) =>
            o.subject?.name?.toLowerCase().includes(term) || o.subject?.category?.toLowerCase().includes(term)
          );
          if (!fullName.includes(term) && !matchesSubject) return false;
        }

        return true;
      });

      const profileIds = filtered.map((p: any) => p.id);
      const statsMap = new Map<string, TutorStatistics>();
      const badgesMap = new Map<string, UserBadge[]>();

      if (profileIds.length > 0) {
        // 3. Consultar estadísticas de los tutores desde la vista tutor_statistics_view
        const { data: statsData } = await supabase
          .from('tutor_statistics_view')
          .select('*')
          .in('profile_id', profileIds);

        if (statsData) {
          statsData.forEach((s: any) => statsMap.set(s.profile_id, s as TutorStatistics));
        }

        // 4. Consultar insignias obtenidas
        const { data: badgesData } = await supabase
          .from('user_badges')
          .select('*, badge:badges(*)')
          .in('profile_id', profileIds);

        if (badgesData) {
          badgesData.forEach((ub: any) => {
            const list = badgesMap.get(ub.profile_id) || [];
            list.push(ub as UserBadge);
            badgesMap.set(ub.profile_id, list);
          });
        }
      }

      // 5. Ensamblar estructura limpia
      const results: AvailableTutor[] = filtered.map((p: any) => ({
        profile: p as Profile,
        offeredSubjects: (p.profile_offered_subjects || []) as OfferedSubject[],
        statistics: statsMap.get(p.id) || null,
        badges: badgesMap.get(p.id) || [],
        inclusiveAccredited: Boolean(p.inclusive_accredited),
      }));

      return results;
    } catch (err: any) {
      console.error('[tutoringService] Error inesperado en getAvailableTutors:', err);
      throw err;
    }
  },

  /**
   * Solicita una sesión de tutoría a un tutor disponible.
   * Maneja timezone UTC enviando fecha en ISO 8601 a través del backend propio.
   */
  async requestTutoring(dto: CreateTutoringSessionDTO): Promise<TutoringSession> {
    const scheduledDate = new Date(dto.scheduled_at);
    if (isNaN(scheduledDate.getTime())) {
      throw new Error('La fecha y hora indicada no es válida');
    }

    if (scheduledDate.getTime() <= Date.now()) {
      throw new Error('La fecha y hora de la tutoría debe ser futura');
    }

    const session = await apiClient.post<TutoringSession>(API_ENDPOINTS.TUTORING.SESSIONS, {
      tutor_id: dto.tutor_id,
      subject_id: dto.subject_id,
      scheduled_at: scheduledDate.toISOString(),
      duration_minutes: dto.duration_minutes || 60,
      modality: dto.modality || 'online',
      notes: dto.notes?.trim() || undefined,
    });
    return session;
  },

  /**
   * Obtiene las sesiones donde el usuario es el estudiante solicitante.
   */
  async getMySessionsAsStudent(): Promise<TutoringSession[]> {
    return apiClient.get(API_ENDPOINTS.TUTORING.MY_SESSIONS, { params: { role: 'student' } });
  },

  /**
   * Obtiene las solicitudes de tutoría donde el usuario es el tutor asignado.
   */
  async getMySessionsAsTutor(): Promise<TutoringSession[]> {
    return apiClient.get(API_ENDPOINTS.TUTORING.MY_SESSIONS, { params: { role: 'tutor' } });
  },

  /**
   * Actualiza el estado de una sesión (aceptar, rechazar, cancelar, completar).
   * La validación de negocio y roles la realiza el backend propio.
   */
  async updateSessionStatus(
    sessionId: string,
    newStatus: SessionStatus,
    cancellationReason?: string
  ): Promise<TutoringSession> {
    const updated = await apiClient.patch<TutoringSession>(API_ENDPOINTS.TUTORING.SESSION_STATUS(sessionId), {
      status: newStatus,
      cancellation_reason: cancellationReason?.trim() || undefined,
    });
    return updated;
  },

  /**
   * Envía una evaluación académica para una tutoría completada.
   */
  async submitReview(dto: CreateTutoringReviewDTO): Promise<TutoringReview> {
    const review = await apiClient.post<TutoringReview>(
      API_ENDPOINTS.TUTORING.SESSION_REVIEWS(dto.session_id),tutoringReviewPayload(dto)
    );
    return review;
  },

  /**
   * Obtiene las estadísticas agregadas reales de un tutor desde la vista SQL.
   */
  async getTutorStats(tutorId: string): Promise<TutorStatistics | null> {
    const { data, error } = await supabase
      .from('tutor_statistics_view')
      .select('*')
      .eq('profile_id', tutorId)
      .maybeSingle();

    if (error) {
      console.error('[tutoringService] Error en getTutorStats:', error.message);
      return null;
    }

    return data as TutorStatistics | null;
  },

  /**
   * Obtiene una sesión específica por su ID verificando permisos de participante.
   */
  async getSessionById(sessionId: string): Promise<TutoringSession> {
    return apiClient.get(API_ENDPOINTS.TUTORING.SESSION_BY_ID(sessionId));
  },

  /**
   * Registra y audita la asistencia y permanencia en el aula virtual.
   */
  async registerClassroomAttendance(sessionId: string, action: 'join' | 'heartbeat' | 'leave', _durationMinutes = 0): Promise<SessionAttendanceResult | null> {
    try { return await apiClient.post(API_ENDPOINTS.TUTORING.ATTENDANCE, { session_id: sessionId, action }); }
    catch (error) { console.error('[Asistencia] No se pudo registrar el evento:', error); return null; }
  },

  /**
   * Obtiene las insignias académicas otorgadas a un perfil.
   */
  async getUserBadges(profileId: string): Promise<UserBadge[]> {
    const { data, error } = await supabase
      .from('user_badges')
      .select('*, badge:badges(*)')
      .eq('profile_id', profileId)
      .order('awarded_at', { ascending: true });

    if (error) {
      console.error('[tutoringService] Error en getUserBadges:', error.message);
      return [];
    }

    return (data || []) as UserBadge[];
  },

  updateSessionPrep(sessionId: string, prep: SessionPrepDTO): Promise<TutoringSession> {
    return apiClient.patch(API_ENDPOINTS.TUTORING.SESSION_PREP(sessionId), prep);
  },

  getRoomSignals(roomId: string): Promise<ClassroomSignalRecord[]> {
    return apiClient.get(API_ENDPOINTS.TUTORING.ROOM_SIGNALS(roomId));
  },

  updateRoomSignal(roomId: string, signal: ClassroomSignalState): Promise<ClassroomSignalRecord> {
    return apiClient.put(API_ENDPOINTS.TUTORING.ROOM_SIGNALS(roomId), { signal });
  },

  // Delegación a workshopService para modularidad y persistencia en Supabase
  createWorkshop: workshopService.createWorkshop.bind(workshopService),
  getUpcomingWorkshops: workshopService.getUpcomingWorkshops.bind(workshopService),
  getWorkshopById: workshopService.getWorkshopById.bind(workshopService),
  enrollInWorkshop: workshopService.enrollInWorkshop.bind(workshopService),
  unenrollFromWorkshop: workshopService.unenrollFromWorkshop.bind(workshopService),
  updateWorkshopStatus: workshopService.updateWorkshopStatus.bind(workshopService),
  updateWorkshopPrep: workshopService.updateWorkshopPrep.bind(workshopService),
  deleteWorkshop: workshopService.deleteWorkshop.bind(workshopService),
  getMyWorkshopsAsStudent: workshopService.getMyWorkshopsAsStudent.bind(workshopService),
  getMyWorkshopsAsTutor: workshopService.getMyWorkshopsAsTutor.bind(workshopService),
};
