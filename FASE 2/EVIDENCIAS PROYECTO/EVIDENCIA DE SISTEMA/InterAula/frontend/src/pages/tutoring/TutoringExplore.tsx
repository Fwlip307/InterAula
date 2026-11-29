import {useInventoryRevision} from '../../hooks/useInventoryRevision';
import TutorRecommendationPanel from './components/TutorRecommendationPanel';
import type {TutorPriority,TutorModelMetadata} from '../../types/tutorRecommendations';
import {useLatestRequest} from '../../hooks/useLatestRequest';
import ModuleNavigation from '../../components/common/ModuleNavigation';
import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useModuleTab } from '../../hooks/useModuleTab';
import { useAuth } from '../../context/AuthContext';
import { profileService } from '../../services/profile.service';
import {notesService} from '../../services/notes.service';
import { tutoringService, type AvailableTutor } from '../../services/tutoring.service';
import type { Subject, OfferedSubject } from '../../types/profile';
import type { TutoringWorkshop } from '../../types/tutoring';
import {
  getUserDisplayName,
  getUserInitial,
  formatAcademicLevel,
} from '../../utils/formatters';
import {
  SearchIcon,
  StarIcon,
  AwardIcon,
  UsersIcon,
  AlertCircleIcon,
  CheckIcon,
  VideoIcon,
  ShieldCheckIcon,
  ExternalLinkIcon,
  BookOpenIcon,
} from '../../components/common/Icons';
import EmptyState from '../../components/common/EmptyState';
import RequestTutoringModal from './components/RequestTutoringModal';
import CreateWorkshopModal from './components/CreateWorkshopModal';
import WorkshopCard from './components/WorkshopCard';
import ReviewModal from './components/ReviewModal';
import LearningClassesTab from '../learning/components/LearningClassesTab';
import AdaptiveQuizHub from '../learning/components/AdaptiveQuizHub';
import ExploreMaterialsTab from './components/ExploreMaterialsTab';
import type { TutoringSession } from '../../types/tutoring';

export default function TutoringExplore() {
  const { user } = useAuth();
  const inventoryRevision=useInventoryRevision();
  const [recommendationParams] = useSearchParams();
  const recommendedWorkshopId = recommendationParams.get('workshop');
  const [activeTab,setActiveTab]=useModuleTab(['tutors','workshops','my_classes','quizzes','materials'] as const,'tutors');

  // Tutores 1 a 1
  const [tutors, setTutors] = useState<AvailableTutor[]>([]);
  const [priority,setPriority]=useState<TutorPriority>('balanced');
  const [matchingModel,setMatchingModel]=useState<TutorModelMetadata|null>(null);
  const [availableTutorSubjects,setAvailableTutorSubjects]=useState<Subject[]>([]);
  const [materialSubjects,setMaterialSubjects]=useState<Subject[]>([]);
  const [materialsLoaded,setMaterialsLoaded]=useState(false);
  const [userOfferedSubjects, setUserOfferedSubjects] = useState<OfferedSubject[]>([]);
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState<string>(()=>(recommendationParams.get('search')||'').slice(0,120));
  const [onlyCertified, setOnlyCertified] = useState<boolean>(()=>recommendationParams.get('verified')==='1');
  const [onlyInclusive, setOnlyInclusive] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [successMsg, setSuccessMsg] = useState<string>('');

  // Clases e Inscripciones del Estudiante
  const [studentSessions, setStudentSessions] = useState<TutoringSession[]>([]);
  const [enrolledWorkshops, setEnrolledWorkshops] = useState<TutoringWorkshop[]>([]);
  const [sessionToCancel, setSessionToCancel] = useState<string | null>(null);
  const [cancellationReason, setCancellationReason] = useState<string>('');
  const [selectedSessionForReview, setSelectedSessionForReview] = useState<TutoringSession | null>(null);
  const [isReviewModalOpen, setIsReviewModalOpen] = useState<boolean>(false);

  const isTutor = userOfferedSubjects.length > 0;

  // Tutor seleccionado para el modal de solicitud 1 a 1
  const [selectedTutorForModal, setSelectedTutorForModal] = useState<AvailableTutor | null>(null);
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);

  // Talleres y Clases Grupales
  const [workshopInventory, setWorkshops] = useState<TutoringWorkshop[]>([]);
  const availableWorkshops=React.useMemo(()=>workshopInventory.filter(w=>(w.status==='in_progress'||(w.status==='scheduled'&&Date.parse(w.scheduled_at)>Date.now()))&&(w.is_enrolled||Number(w.enrollments_count||0)<w.max_students)),[workshopInventory]);
  const workshops=React.useMemo(()=>availableWorkshops.filter(w=>(selectedSubjectId==='all'||w.subject_id===selectedSubjectId)&&(!searchTerm.trim()||[w.title,w.description,w.tutor?.display_name].join(' ').toLocaleLowerCase().includes(searchTerm.trim().toLocaleLowerCase()))),[availableWorkshops,selectedSubjectId,searchTerm]);
  const workshopSubjects=React.useMemo(()=>[...new Map(availableWorkshops.filter(w=>w.subject).map(w=>[w.subject_id,w.subject!] as const)).values()],[availableWorkshops]);
  const browseSubjects=activeTab==='workshops'?workshopSubjects:activeTab==='materials'?materialSubjects:availableTutorSubjects;
  const [workshopsLoading, setWorkshopsLoading] = useState<boolean>(false);
  const [isCreateWorkshopModalOpen, setIsCreateWorkshopModalOpen] = useState<boolean>(false);
  const [workshopActionLoading, setWorkshopActionLoading] = useState<boolean>(false);

  useEffect(() => {
    if (!recommendedWorkshopId || activeTab !== 'workshops' || workshopsLoading) return;
    const target = document.getElementById('workshop-' + recommendedWorkshopId);
    if (target) { target.scrollIntoView({ block: 'center' }); target.focus({ preventScroll: true }); }
  }, [recommendedWorkshopId,activeTab,workshopsLoading,workshops]);

  // Cargar catálogo de materias y asignaturas acreditadas del usuario
  useEffect(() => {
    async function loadCatalog() {
      try {
        const offered= user ? await profileService.getOfferedSubjects(user.id) : [];
        setUserOfferedSubjects(offered.filter(subject=>subject.is_verified===true));
      } catch (err) {
        console.error('[TutoringExplore] Error al cargar catálogo de materias:', err);
      }
    }
    loadCatalog();
  }, [user,inventoryRevision]);

  useEffect(()=>{
    let live=true;
    notesService.getNotes().then(notes=>{
      if(!live)return;
      const byName=new Map<string,Subject>();
      for(const note of notes.filter(n=>!n.isDraft&&n.subjectName))byName.set(note.subjectName,{id:note.subjectId||'material:'+note.subjectName,name:note.subjectName,category:null,created_at:note.createdAt});
      setMaterialSubjects([...byName.values()]);
      setMaterialsLoaded(true);
    }).catch(()=>{if(live)setErrorMsg('No pudimos cargar las materias con materiales disponibles. Reintenta recargando esta sección.');});
    return()=>{live=false;};
  },[inventoryRevision]);
  useEffect(()=>{setSelectedSubjectId('all');},[activeTab]);
  const sourceLoaded=activeTab==='materials'?materialsLoaded:activeTab==='workshops'?!workshopsLoading:!loading;
  useEffect(()=>{
    if(sourceLoaded&&selectedSubjectId!=='all'&&!browseSubjects.some(s=>s.id===selectedSubjectId))setSelectedSubjectId('all');
  },[sourceLoaded,selectedSubjectId,browseSubjects]);

  const beginTutorsRequest=useLatestRequest();
  const fetchTutors = React.useCallback(async () => {
    const isCurrent=beginTutorsRequest();
    setLoading(true);
    setErrorMsg('');
    try {
      const data = await tutoringService.getTutorRecommendations({
        subjectId: selectedSubjectId,
        search: searchTerm,
        onlyVerified: onlyCertified,
        onlyInclusive,
        priority,
      });
      if(!isCurrent())return;
      setTutors(data.tutors);
      setAvailableTutorSubjects(data.availableSubjects||[...new Map(data.tutors.flatMap(t=>t.offeredSubjects.filter(s=>s.is_verified&&s.subject).map(s=>[s.subject_id,s.subject!] as const))).values()]);
      setMatchingModel(data.model);
    } catch (err: any) {
      if(!isCurrent())return;
      console.error('[TutoringExplore] Error al cargar tutores:', err);
      setErrorMsg('No fue posible cargar la lista de tutores disponibles.');
    } finally {
      if(isCurrent())setLoading(false);
    }
  }, [selectedSubjectId, searchTerm, onlyCertified, onlyInclusive, priority, beginTutorsRequest, inventoryRevision]);

  const beginWorkshopRequest=useLatestRequest();
  const fetchWorkshops = React.useCallback(async () => {
    const isCurrent=beginWorkshopRequest();
    setWorkshopsLoading(true);
    try {
      const data = await tutoringService.getUpcomingWorkshops();
      if(!isCurrent())return;
      setWorkshops(data);
    } catch (err: any) {
      if(!isCurrent())return;
      console.error('[TutoringExplore] Error al cargar talleres:', err);
      setErrorMsg('No se pudieron cargar los talleres. Puedes reintentar desde esta sección.');
    } finally {
      if(isCurrent())setWorkshopsLoading(false);
    }
  }, [beginWorkshopRequest,inventoryRevision]);

  const liveWorkshops = React.useMemo(() => {
    return workshops.filter((w) => w.status === 'in_progress');
  }, [workshops]);

  const [copiedLiveLink, setCopiedLiveLink] = useState(false);

  const fetchStudentData = React.useCallback(async () => {
    if (!user) return;
    try {
      const [asStudent, studentWorkshops] = await Promise.all([
        tutoringService.getMySessionsAsStudent(),
        tutoringService.getMyWorkshopsAsStudent(),
      ]);
      setStudentSessions(asStudent);
      setEnrolledWorkshops(studentWorkshops);
    } catch (err) {
      console.error('[TutoringExplore] Error al cargar clases del estudiante:', err);
    }
  }, [user]);

  useEffect(()=>{
    const timer=setTimeout(()=>void fetchTutors(),250);
    return()=>clearTimeout(timer);
  },[fetchTutors]);

  useEffect(() => {
    fetchWorkshops();
    fetchStudentData();

    const onWorkshopsUpdated = () => {
      fetchWorkshops();
      fetchStudentData();
    };
    window.addEventListener('ia_workshops_updated', onWorkshopsUpdated);

    // Sincronización continua de estado de clases en vivo cada 6 segundos
    const syncTimer = setInterval(() => {
      fetchWorkshops();
    }, 6000);

    return () => {
      window.removeEventListener('ia_workshops_updated', onWorkshopsUpdated);
      clearInterval(syncTimer);
    };
  }, [fetchWorkshops, fetchStudentData]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchTutors();
    fetchWorkshops();
  };

  const handleOpenRequest = (tutor: AvailableTutor) => {
    const userEmail = user?.email?.toLowerCase();
    const tutorEmail = tutor.profile.email?.toLowerCase();
    const isSelf = Boolean(
      user &&
        (user.id === tutor.profile.id ||
          (userEmail && tutorEmail && userEmail === tutorEmail))
    );

    if (isSelf) {
      setErrorMsg('No puedes solicitar una sesión de tutoría a ti mismo.');
      setTimeout(() => setErrorMsg(''), 4000);
      return;
    }
    setSelectedTutorForModal(tutor);
    setIsModalOpen(true);
  };

  const handleSuccessRequest = () => {
    setSuccessMsg('¡Solicitud de tutoría enviada con éxito! Puedes revisarla en la pestaña "Mis Clases e Inscripciones".');
    setTimeout(() => setSuccessMsg(''), 6000);
    fetchStudentData();
  };

  // Acciones de Estudiante (Cancelar sesión y evaluar tutor)
  const handleCancelStudentSessionClick = (sessionId: string) => {
    setSessionToCancel(sessionId);
    setCancellationReason('');
  };

  const handleConfirmCancelStudentSession = async () => {
    if (!sessionToCancel) return;
    setWorkshopActionLoading(true);
    try {
      await tutoringService.updateSessionStatus(sessionToCancel, 'cancelled', cancellationReason);
      setSuccessMsg('Tu solicitud de tutoría ha sido cancelada.');
      setTimeout(() => setSuccessMsg(''), 5000);
      setSessionToCancel(null);
      setCancellationReason('');
      await fetchStudentData();
    } catch (err: any) {
      setErrorMsg(err.message || 'No fue posible cancelar la tutoría.');
    } finally {
      setWorkshopActionLoading(false);
    }
  };

  const handleOpenStudentReview = (session: TutoringSession) => {
    setSelectedSessionForReview(session);
    setIsReviewModalOpen(true);
  };

  const handleReviewSuccess = async () => {
    setSuccessMsg('¡Evaluación registrada exitosamente! Gracias por calificar la tutoría.');
    setTimeout(() => setSuccessMsg(''), 5000);
    await fetchStudentData();
  };

  const handleUnenrollFromClasses = async (workshopId: string) => {
    await handleUnenroll(workshopId);
    await fetchStudentData();
  };

  const handleEnroll = async (workshopId: string) => {
    setWorkshopActionLoading(true);
    setErrorMsg('');
    try {
      await tutoringService.enrollInWorkshop(workshopId);
      setSuccessMsg('¡Inscripción confirmada! Tu cupo en el taller grupal está asegurado.');
      setTimeout(() => setSuccessMsg(''), 5000);
      await fetchWorkshops();
    } catch (err: any) {
      console.error('[TutoringExplore] Error al inscribirse en taller:', err);
      setErrorMsg(err.message || 'No fue posible completar tu inscripción.');
    } finally {
      setWorkshopActionLoading(false);
    }
  };

  const handleConfirmStudentSession=async(sessionId:string)=>{
    setWorkshopActionLoading(true);setErrorMsg('');
    try{
      const updated=await tutoringService.confirmCompletion(sessionId);
      setSuccessMsg(updated.status==='completed'?'Sesión validada. Ya puedes valorar la tutoría.':'Tu confirmación quedó registrada. Falta la confirmación del tutor.');
      await fetchStudentData();
    }catch(error:any){setErrorMsg(error.message||'No pudimos registrar tu confirmación. Reintenta.');}
    finally{setWorkshopActionLoading(false);}
  };

  const handleUnenroll = async (workshopId: string) => {
    setWorkshopActionLoading(true);
    setErrorMsg('');
    try {
      await tutoringService.unenrollFromWorkshop(workshopId);
      setSuccessMsg('Has cancelado tu reserva en el taller.');
      setTimeout(() => setSuccessMsg(''), 5000);
      await fetchWorkshops();
    } catch (err: any) {
      console.error('[TutoringExplore] Error al cancelar reserva:', err);
      setErrorMsg(err.message || 'No fue posible cancelar la reserva.');
    } finally {
      setWorkshopActionLoading(false);
    }
  };

  const handleCancelWorkshop = async (workshopId: string) => {
    setWorkshopActionLoading(true);
    setErrorMsg('');
    try {
      await tutoringService.updateWorkshopStatus(workshopId, 'cancelled');
      setSuccessMsg('El taller ha sido cancelado.');
      setTimeout(() => setSuccessMsg(''), 5000);
      await fetchWorkshops();
    } catch (err: any) {
      console.error('[TutoringExplore] Error al cancelar taller:', err);
      setErrorMsg(err.message || 'No fue posible cancelar el taller.');
    } finally {
      setWorkshopActionLoading(false);
    }
  };

  const handleFinishWorkshop = async (workshopId: string) => {
    setWorkshopActionLoading(true);
    setErrorMsg('');
    try {
      await tutoringService.updateWorkshopStatus(workshopId, 'completed');
      setSuccessMsg('La clase en vivo ha sido finalizada con éxito.');
      setTimeout(() => setSuccessMsg(''), 5000);
      await fetchWorkshops();
    } catch (err: any) {
      console.error('[TutoringExplore] Error al finalizar clase:', err);
      setErrorMsg(err.message || 'No fue posible finalizar la clase.');
    } finally {
      setWorkshopActionLoading(false);
    }
  };

  const handleDeleteWorkshop = async (workshopId: string) => {
    setWorkshopActionLoading(true);
    setErrorMsg('');
    setWorkshops((prev) => prev.filter((w) => w.id !== workshopId && w.room_id !== workshopId));
    try {
      await tutoringService.deleteWorkshop(workshopId);
      setSuccessMsg('La clase o taller ha sido eliminado correctamente.');
      setTimeout(() => setSuccessMsg(''), 5000);
      await fetchWorkshops();
    } catch (err: any) {
      console.error('[TutoringExplore] Error al eliminar clase:', err);
      setErrorMsg(err.message || 'No fue posible eliminar la clase.');
      await fetchWorkshops();
    } finally {
      setWorkshopActionLoading(false);
    }
  };

  const handleCreateWorkshopSuccess = async () => {
    setSuccessMsg('¡Taller grupal en vivo programado exitosamente! Tus compañeros ya pueden inscribirse.');
    setTimeout(() => setSuccessMsg(''), 6000);
    setActiveTab('workshops');
    await fetchWorkshops();
  };

  return (
    <div>
      {/* Cabecera Académica - Centro de Aprendizaje */}
      <div className="ia-page-header" style={{ marginBottom: '20px' }}>
        <div>
          <h1 className="ia-page-title">Tutorías</h1>
          <p className="ia-page-subtitle">
            Busca tutores acreditados por asignatura, coordina sesiones 1 a 1 o participa en talleres.
          </p>
        </div>
        <div className="ia-page-actions">
          <Link to="/my-tutoring" className="ia-btn-secondary">
            <span>Mis tutorías</span>
          </Link>

          {!isTutor ? (
            <Link to="/profile?tab=tutoring" className="ia-btn-secondary">
              <ShieldCheckIcon size={16} />
              <span>Acreditación de tutor</span>
            </Link>
          ) : (
            <span className="ia-badge ia-badge-success" style={{ padding: '7px 12px', fontSize: '0.82rem' }}>
              <CheckIcon size={14} /> Tutor acreditado
            </span>
          )}

          {isTutor && (
            <button
              type="button"
              onClick={() => setIsCreateWorkshopModalOpen(true)}
              className="ia-btn-primary"
            >
              <VideoIcon size={16} color="#ffffff" />
              <span>Programar taller en vivo</span>
            </button>
          )}
        </div>
      </div>

      {/* Alerta de éxito si se agendó una tutoría */}
      {successMsg && (
        <div
          style={{
            background: 'var(--ia-success-bg, #f0fdf4)',
            border: '1px solid var(--ia-success-border, #bbf7d0)',
            color: 'var(--ia-success, #15803d)',
            padding: '14px 18px',
            borderRadius: '12px',
            marginBottom: '20px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <CheckIcon size={20} />
            <span style={{ fontSize: '0.9rem', fontWeight: 600 }}>{successMsg}</span>
          </div>
          <Link
            to="/my-tutoring"
            className="ia-btn-primary"
            style={{ padding: '6px 14px', fontSize: '0.82rem' }}
          >
            Ir a Mis Tutorías
          </Link>
        </div>
      )}

      {/* Banner Hero de Clase en Vivo Activa (Visible instantáneamente para todos los compañeros) */}
      {liveWorkshops.length > 0 && (
        <div
          className="ia-card"
          style={{
            background: 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 50%, #2e1065 100%)',
            border: '2px solid #818cf8',
            borderRadius: '16px',
            padding: '20px 24px',
            marginBottom: '24px',
            color: '#ffffff',
            boxShadow: '0 10px 25px -5px rgba(99, 102, 241, 0.35)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '16px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <div
              style={{
                width: '50px',
                height: '50px',
                borderRadius: '12px',
                backgroundColor: '#ef4444',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 0 18px rgba(239, 68, 68, 0.7)',
                flexShrink: 0,
              }}
            >
              <VideoIcon size={26} color="#ffffff" />
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                <span
                  style={{
                    backgroundColor: '#ef4444',
                    color: '#ffffff',
                    fontSize: '0.72rem',
                    fontWeight: 900,
                    padding: '3px 10px',
                    borderRadius: '20px',
                    letterSpacing: '0.05em',
                  }}
                >
                  TRANSMISIÓN EN VIVO AHORA
                </span>
                <span style={{ fontSize: '0.82rem', color: '#c7d2fe', fontWeight: 600 }}>
                  {liveWorkshops[0].subject?.name || 'Materia de Tutoría'}
                </span>
              </div>
              <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800, color: '#ffffff' }}>
                {liveWorkshops[0].title}
              </h3>
              <p style={{ margin: '4px 0 0', fontSize: '0.82rem', color: '#cbd5e1' }}>
                Impartido por <strong>{getUserDisplayName(liveWorkshops[0].tutor)}</strong> •{' '}
                {liveWorkshops[0].enrollments_count || 1} participante(s) en la sala
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => {
                const url = `${window.location.origin}/tutoring/room/${liveWorkshops[0].id}`;
                navigator.clipboard.writeText(url);
                setCopiedLiveLink(true);
                setTimeout(() => setCopiedLiveLink(false), 2500);
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '10px 16px',
                borderRadius: '10px',
                backgroundColor: 'rgba(255, 255, 255, 0.1)',
                color: '#ffffff',
                border: '1px solid rgba(255, 255, 255, 0.3)',
                fontSize: '0.85rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {copiedLiveLink ? <CheckIcon size={16} /> : <ExternalLinkIcon size={16} />}
              <span>{copiedLiveLink ? '¡Enlace Copiado!' : 'Copiar Enlace'}</span>
            </button>

            <Link
              to={`/tutoring/room/${liveWorkshops[0].id}`}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 22px',
                borderRadius: '10px',
                backgroundColor: '#4f46e5',
                color: '#ffffff',
                border: 'none',
                fontSize: '0.92rem',
                fontWeight: 800,
                textDecoration: 'none',
                boxShadow: '0 4px 14px rgba(79, 70, 229, 0.4)',
              }}
            >
              <VideoIcon size={18} />
              <span>Entrar a la Clase en Vivo</span>
            </Link>

            {Boolean(user) &&
              (liveWorkshops[0].tutor_id === user?.id ||
                liveWorkshops[0].tutor_id === 'live-host' ||
                isTutor) && (
                <button
                  type="button"
                  onClick={() => handleFinishWorkshop(liveWorkshops[0].id)}
                  disabled={workshopActionLoading}
                  title="Dar por terminada la clase en vivo para todos los compañeros"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '10px 18px',
                    borderRadius: '10px',
                    backgroundColor: '#dc2626',
                    color: '#ffffff',
                    border: 'none',
                    fontSize: '0.88rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                    boxShadow: '0 4px 12px rgba(220, 38, 38, 0.4)',
                  }}
                >
                  Finalizar Clase
                </button>
              )}
          </div>
        </div>
      )}

      <ModuleNavigation label="Secciones de tutorías" active={activeTab} onSelect={setActiveTab}
        primary={[{id:'tutors',label:'Buscar tutores'},{id:'my_classes',label:'Mis reservas'},{id:'workshops',label:'Talleres'}]}
        secondary={[{id:'quizzes',label:'Cuestionarios'},{id:'materials',label:'Materiales de estudio'}]} />

      {/* Barra de Filtros y Búsqueda */}
      {activeTab !== 'my_classes' && activeTab !== 'quizzes' && (
        <div className="ia-card ia-filter-bar-card" style={{ marginBottom: '22px', padding: '16px 20px' }}>
          <form onSubmit={handleSearchSubmit} className="ia-filter-primary-row">
            <div style={{ position: 'relative', flex: '1.8 1 240px' }}>
              <input
                type="text"
                className="ia-input"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                data-orientation="tutor-search"
                aria-label="Buscar por tutor o materia"
                placeholder="Buscar por tutor o materia (ej: Programación, Cálculo)..."
                style={{ paddingLeft: '38px', width: '100%' }}
              />
              <div style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--ia-text-muted)' }}>
                <SearchIcon size={17} />
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: '1.2 1 210px' }}>
              <select
                className="ia-select"
                aria-label="Filtrar por materia"
                value={selectedSubjectId}
                disabled={browseSubjects.length===0}
                onChange={(e) => setSelectedSubjectId(e.target.value)}
                style={{ width: '100%' }}
              >
                <option value="all">Todas las materias disponibles ({browseSubjects.length})</option>
                {browseSubjects.map(sub=><option key={sub.id} value={sub.id}>{sub.name}</option>)}
              </select>
            </div>

            <button type="submit" className="ia-btn-primary">
              <span>Buscar</span>
            </button>
          </form>

          {activeTab==='tutors'&&(availableTutorSubjects.length>0||onlyInclusive||onlyCertified)&&(<details
            className="ia-filter-disclosure"
            open={onlyCertified || onlyInclusive || priority !== 'balanced'}
          >
            <summary>
              <span>Filtros de acreditación, ramos rápidos y orden de recomendación</span>
              {(onlyCertified || onlyInclusive || priority !== 'balanced') && (
                <span className="ia-badge ia-badge-blue">Personalizado</span>
              )}
            </summary>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', paddingTop: '6px' }}>
              <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => setOnlyCertified(!onlyCertified)}
                  className={onlyCertified ? 'ia-btn-primary' : 'ia-btn-secondary'}
                  style={{ padding: '6px 13px', fontSize: '0.8rem', borderRadius: '999px' }}
                >
                  <ShieldCheckIcon size={15} />
                  <span>Solo tutores certificados</span>
                </button>

                <button
                  type="button"
                  onClick={() => setOnlyInclusive(!onlyInclusive)}
                  className={onlyInclusive ? 'ia-btn-primary' : 'ia-btn-secondary'}
                  style={{ padding: '6px 13px', fontSize: '0.8rem', borderRadius: '999px' }}
                >
                  <span>Formación en acompañamiento inclusivo</span>
                </button>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '0.76rem', color: 'var(--ia-text-muted)', fontWeight: 600 }}>Ramos rápidos:</span>
                {browseSubjects.slice(0,6).map((matchedSub) => {
                  const subName=matchedSub.name;
                  const isSelected = Boolean(matchedSub && selectedSubjectId === matchedSub.id);

                  return (
                    <button
                      key={subName}
                      type="button"
                      onClick={() => {
                        if (isSelected) {
                          setSelectedSubjectId('all');
                        } else if (matchedSub) {
                          setSelectedSubjectId(matchedSub.id);
                        } else {
                          setSearchTerm(subName);
                        }
                      }}
                      style={{
                        padding: '4px 10px',
                        borderRadius: '999px',
                        fontSize: '0.74rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                        border: isSelected ? '1px solid var(--ia-primary)' : '1px solid var(--ia-border)',
                        backgroundColor: isSelected ? 'var(--ia-primary)' : 'var(--ia-bg-subtle)',
                        color: isSelected ? '#ffffff' : 'var(--ia-text-body)',
                      }}
                    >
                      {subName}
                    </button>
                  );
                })}
              </div>

              {activeTab === 'tutors' && (
                <TutorRecommendationPanel
                  priority={priority}
                  onChange={setPriority}
                  model={matchingModel}
                  loading={loading}
                />
              )}
            </div>
          </details>)}
        </div>
      )}

      {/* Contenido Principal: Grilla de Tutores */}
      {activeTab === 'tutors' && (
        <div data-orientation="tutor-results">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginBottom: '16px' }}>
            <h2 style={{ fontSize: '1.18rem', fontWeight: 800, margin: 0, color: 'var(--ia-text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <UsersIcon size={19} color="var(--ia-primary)" />
              Tutores disponibles ({tutors.length})
            </h2>
            <span style={{ fontSize: '0.84rem', color: 'var(--ia-text-muted)' }}>
              Estudiantes con disponibilidad activa para enseñar
            </span>
          </div>

          {errorMsg && (
            <div
              style={{
                background: 'var(--ia-danger-bg)',
                border: '1px solid var(--ia-danger-border)',
                color: 'var(--ia-danger)',
                padding: '14px',
                borderRadius: '12px',
                marginBottom: '20px',
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
              }}
            >
              <AlertCircleIcon size={20} color="currentColor" />
              <span>{errorMsg}</span>
            </div>
          )}

          {loading ? (
            <div className="ia-card" style={{ padding: '48px 20px', textAlign: 'center' }}>
              <p style={{ color: 'var(--ia-text-muted)', fontSize: '0.95rem', margin: 0 }}>Cargando tutores disponibles...</p>
            </div>
          ) : tutors.length === 0 ? (
            <div className="ia-card">
              <EmptyState
                style={{ padding: '48px 20px' }}
                icon={<UsersIcon size={32} color="var(--ia-primary)" />}
                title="No se encontraron tutores disponibles"
                description={
                  selectedSubjectId !== 'all' || searchTerm
                    ? 'No hay tutores disponibles que coincidan con los criterios seleccionados. Prueba buscando otra materia o quitando los filtros.'
                    : 'Aún no hay estudiantes con disponibilidad activa y materias ofrecidas en la plataforma.'
                }
                action={
                  selectedSubjectId !== 'all' || searchTerm ? (
                    <button
                      type="button"
                      className="ia-btn-secondary"
                      onClick={() => {
                        setSelectedSubjectId('all');
                        setSearchTerm('');
                      }}
                    >
                      Restablecer filtros
                    </button>
                  ) : (
                    <Link to="/profile?tab=tutoring" className="ia-btn-primary">
                      Ofrecer mis materias en mi perfil
                    </Link>
                  )
                }
              />
            </div>
          ) : (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 310px), 1fr))',
                gap: '18px',
              }}
            >
              {tutors.map((tutor) => {
                const p = tutor.profile;
                const name = getUserDisplayName(p);
                const initial = getUserInitial(name);
                const userEmail = user?.email?.toLowerCase();
                const profileEmail = p.email?.toLowerCase();
                const isCurrentUser = Boolean(
                  user &&
                    (user.id === p.id ||
                      (userEmail && profileEmail && userEmail === profileEmail))
                );
                const hasReviews = Boolean(tutor.statistics && tutor.statistics.total_reviews_received > 0);
                const isCertifiedTutor = tutor.offeredSubjects.some((o) => o.is_verified);
                const primarySubjects = tutor.offeredSubjects.slice(0, 3);
                const extraSubjects = tutor.offeredSubjects.slice(3);

                return (
                  <div
                    key={p.id}
                    className="ia-card"
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      padding: '20px',
                      marginBottom: 0,
                      borderColor: isCertifiedTutor ? 'var(--ia-primary-border)' : undefined,
                    }}
                  >
                    <div>
                      {tutor.recommendation && (
                        <p className="ia-tutor-match-reason">{tutor.recommendation.reason}</p>
                      )}
                      {/* Cabecera del tutor */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '12px' }}>
                        {p.avatar_url ? (
                          <img
                            src={p.avatar_url}
                            alt={name}
                            style={{
                              width: '50px',
                              height: '50px',
                              borderRadius: '12px',
                              objectFit: 'cover',
                              border: `2px solid ${isCertifiedTutor ? 'var(--ia-primary)' : 'var(--ia-border)'}`,
                              flexShrink: 0,
                            }}
                          />
                        ) : (
                          <div
                            style={{
                              width: '50px',
                              height: '50px',
                              borderRadius: '12px',
                              background: 'var(--ia-primary)',
                              color: '#ffffff',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontWeight: 800,
                              fontSize: '1.15rem',
                              flexShrink: 0,
                            }}
                          >
                            {initial}
                          </div>
                        )}

                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                            <Link
                              to={`/profile/${p.id}`}
                              style={{
                                fontSize: '1.02rem',
                                fontWeight: 800,
                                color: 'var(--ia-text-main)',
                                textDecoration: 'none',
                              }}
                            >
                              {name}
                            </Link>
                            {isCurrentUser && (
                              <span className="ia-badge ia-badge-blue">Tú</span>
                            )}
                            {isCertifiedTutor && (
                              <span
                                className="ia-badge ia-badge-success"
                                title="Materia acreditada mediante evaluación o revisión de respaldo académico"
                              >
                                <ShieldCheckIcon size={12} /> Acreditado
                              </span>
                            )}
                          </div>

                          <div style={{ fontSize: '0.8rem', color: 'var(--ia-text-muted)', marginTop: '2px' }}>
                            {p.career || 'Carrera no especificada'}
                            {p.institution ? ` · ${p.institution}` : ''}
                          </div>
                        </div>
                      </div>

                      {/* Resumen compacto de reputación */}
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          flexWrap: 'wrap',
                          gap: '6px',
                          background: 'var(--ia-bg-subtle)',
                          padding: '7px 11px',
                          borderRadius: '8px',
                          border: '1px solid var(--ia-border)',
                          marginBottom: '12px',
                          fontSize: '0.8rem',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                          <StarIcon size={15} color={hasReviews ? '#eab308' : 'var(--ia-text-light)'} />
                          <span style={{ fontWeight: 700, color: hasReviews ? 'var(--ia-text-main)' : 'var(--ia-text-muted)' }}>
                            {hasReviews && tutor.statistics
                              ? `${Number(tutor.statistics.overall_rating).toFixed(1)} / 10`
                              : 'Nuevo tutor'}
                          </span>
                          {hasReviews && tutor.statistics && (
                            <span style={{ color: 'var(--ia-text-muted)', fontSize: '0.74rem' }}>
                              ({tutor.statistics.total_reviews_received})
                            </span>
                          )}
                        </div>

                        {tutor.inclusiveAccredited ? (
                          <span className="ia-badge ia-badge-success" style={{ fontSize: '0.7rem' }}>
                            Acompañamiento inclusivo
                          </span>
                        ) : tutor.badges.length > 0 ? (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: 'var(--ia-primary)', fontWeight: 600 }}>
                            <AwardIcon size={13} color="currentColor" />
                            <span>{tutor.badges.length}</span>
                          </span>
                        ) : null}
                      </div>

                      {/* Materias ofrecidas (hasta 3 visibles + resto bajo demanda) */}
                      <div style={{ marginBottom: '12px' }}>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                          {primarySubjects.map((item) => (
                            <span
                              key={item.subject_id}
                              style={{
                                background: item.is_verified ? 'var(--ia-success-bg)' : 'var(--ia-primary-subtle)',
                                border: `1px solid ${item.is_verified ? 'var(--ia-success-border)' : 'var(--ia-primary-border)'}`,
                                borderRadius: '6px',
                                padding: '4px 8px',
                                fontSize: '0.76rem',
                                color: item.is_verified ? 'var(--ia-success)' : 'var(--ia-primary)',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '5px',
                                fontWeight: 600,
                              }}
                            >
                              {item.is_verified && <ShieldCheckIcon size={12} color="currentColor" />}
                              <span>{item.subject?.name}</span>
                              <span style={{ opacity: 0.82, fontWeight: 500, fontSize: '0.7rem' }}>
                                · {formatAcademicLevel(item.level)}
                              </span>
                            </span>
                          ))}
                        </div>

                        {extraSubjects.length > 0 && (
                          <details style={{ marginTop: '6px' }}>
                            <summary style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--ia-primary)', cursor: 'pointer' }}>
                              Ver {extraSubjects.length} {extraSubjects.length === 1 ? 'materia más' : 'materias más'}
                            </summary>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginTop: '6px' }}>
                              {extraSubjects.map((item) => (
                                <span
                                  key={item.subject_id}
                                  className="ia-badge ia-badge-neutral"
                                >
                                  {item.subject?.name} ({formatAcademicLevel(item.level)})
                                </span>
                              ))}
                            </div>
                          </details>
                        )}
                      </div>

                      {p.bio && (
                        <p
                          style={{
                            fontSize: '0.82rem',
                            color: 'var(--ia-text-body)',
                            margin: '0 0 12px 0',
                            lineHeight: 1.45,
                            display: '-webkit-box',
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: 'vertical',
                            overflow: 'hidden',
                          }}
                        >
                          {p.bio}
                        </p>
                      )}
                    </div>

                    {/* Acción principal */}
                    <div style={{ borderTop: '1px solid var(--ia-border)', paddingTop: '12px', marginTop: '6px' }}>
                      {isCurrentUser ? (
                        <Link
                          to="/profile?tab=tutoring"
                          className="ia-btn-secondary"
                          style={{ width: '100%', justifyContent: 'center' }}
                        >
                          <BookOpenIcon size={14} />
                          <span>Gestionar mis materias</span>
                        </Link>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleOpenRequest(tutor)}
                          className="ia-btn-primary"
                          style={{ width: '100%', justifyContent: 'center' }}
                        >
                          Solicitar tutoría
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 2. SECCIÓN: TALLERES Y CLASES EN VIVO */}
      {activeTab === 'workshops' && (
        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '16px', flexWrap: 'wrap', gap: '8px' }}>
            <div>
              <h2 style={{ fontSize: '1.18rem', fontWeight: 800, margin: 0, color: 'var(--ia-text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <VideoIcon size={19} color="var(--ia-primary)" />
                Talleres y clases grupales ({workshops.length})
              </h2>
              <span style={{ fontSize: '0.84rem', color: 'var(--ia-text-muted)' }}>
                Sesiones programadas con enlace al Aula Virtual integrado.
              </span>
            </div>
          </div>

          {errorMsg && (
            <div
              style={{
                background: 'var(--ia-danger-bg)',
                border: '1px solid var(--ia-danger-border)',
                color: 'var(--ia-danger)',
                padding: '14px',
                borderRadius: '12px',
                marginBottom: '20px',
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
              }}
            >
              <AlertCircleIcon size={20} color="currentColor" />
              <span>{errorMsg}</span>
            </div>
          )}

          {workshopsLoading ? (
            <div className="ia-card" style={{ padding: '48px 20px', textAlign: 'center' }}>
              <p style={{ color: 'var(--ia-text-muted)', fontSize: '0.95rem', margin: 0 }}>Cargando talleres y clases grupales en vivo...</p>
            </div>
          ) : workshops.length === 0 ? (
            <div className="ia-card">
              <EmptyState
                style={{ padding: '48px 20px' }}
                icon={<VideoIcon size={32} color="#7c3aed" />}
                title="No hay talleres programados en este momento"
                description={
                  selectedSubjectId !== 'all' || searchTerm
                    ? 'No encontramos talleres que coincidan con tus filtros. Prueba seleccionando otra asignatura o quitando los filtros de búsqueda.'
                    : 'Aún no hay talleres en vivo programados. Si dominas alguna materia clave, ¡anímate a impartir una clase abierta para tus compañeros!'
                }
                action={
                  selectedSubjectId !== 'all' || searchTerm ? (
                    <button
                      type="button"
                      className="ia-btn-secondary"
                      onClick={() => {
                        setSelectedSubjectId('all');
                        setSearchTerm('');
                      }}
                    >
                      Restablecer filtros
                    </button>
                  ) : isTutor ? (
                    <button
                      type="button"
                      className="ia-btn-primary"
                      style={{ background: 'linear-gradient(135deg, #7c3aed 0%, #6d28d9 100%)', borderColor: '#7c3aed' }}
                      onClick={() => setIsCreateWorkshopModalOpen(true)}
                    >
                      + Programar el Primer Taller
                    </button>
                  ) : (
                    <Link
                      to="/profile?tab=tutoring"
                      className="ia-btn-secondary"
                      style={{ textDecoration: 'none' }}
                    >
                      Habilitarme como Tutor para Dictar Talleres
                    </Link>
                  )
                }
              />
            </div>
          ) : (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 340px), 1fr))',
                gap: '20px',
              }}
            >
              {workshops.map((w) => (
                <div key={w.id} id={'workshop-' + w.id} tabIndex={-1}>
                <WorkshopCard
                  workshop={w}
                  currentUserId={user?.id}
                  onEnroll={handleEnroll}
                  onUnenroll={handleUnenroll}
                  onCancelWorkshop={handleCancelWorkshop}
                  onFinishWorkshop={handleFinishWorkshop}
                  onDeleteWorkshop={handleDeleteWorkshop}
                  actionLoading={workshopActionLoading}
                />
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 3. SECCIÓN: APUNTES Y RECURSOS DE ESTUDIO */}
      {activeTab === 'materials' && (
        <ExploreMaterialsTab
          searchTerm={searchTerm}
          selectedSubjectId={selectedSubjectId}
          subjects={materialSubjects}
          onDownload={(title) => {
            setSuccessMsg(`Descargando apunte "${title}". Documento disponible en tu dispositivo.`);
            setTimeout(() => setSuccessMsg(''), 5000);
          }}
        />
      )}

      {/* 4. SECCIÓN: QUIZZES Y RETOS IA ADAPTATIVOS POR INTERESES */}
      {activeTab === 'quizzes' && (
        <div style={{ marginTop: '12px' }}>
          <AdaptiveQuizHub />
        </div>
      )}

      {/* Pestaña: Mis Clases e Inscripciones (Rol Estudiante) */}
      {activeTab === 'my_classes' && (
        <div style={{ marginTop: '12px' }}>
          <LearningClassesTab
            studentSessions={studentSessions}
            enrolledWorkshops={enrolledWorkshops}
            currentUserId={user?.id}
            onCancelSession={handleCancelStudentSessionClick}
            onReviewSession={handleOpenStudentReview}
            onConfirmSession={handleConfirmStudentSession}
            onUnenrollWorkshop={handleUnenrollFromClasses}
            actionLoading={workshopActionLoading}
          />
        </div>
      )}

      {/* Modal de Solicitud de Tutoría 1 a 1 */}
      <RequestTutoringModal
        tutor={selectedTutorForModal}
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSuccess={handleSuccessRequest}
      />

      {/* Modal para Programar Nuevo Taller Grupal */}
      <CreateWorkshopModal
        isOpen={isCreateWorkshopModalOpen}
        onClose={() => setIsCreateWorkshopModalOpen(false)}
        onSuccess={handleCreateWorkshopSuccess}
        availableSubjects={
          userOfferedSubjects
            .map((o) => o.subject)
            .filter((s): s is Subject => Boolean(s))
        }
      />

      {/* Modal de Cancelación para Estudiante */}
      {sessionToCancel && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 100,
            padding: '16px',
          }}
        >
          <div className="ia-card" style={{ maxWidth: '440px', width: '100%', padding: '24px' }}>
            <h3 style={{ fontSize: '1.15rem', fontWeight: 800, margin: '0 0 10px 0', color: '#0f172a' }}>
              Cancelar Solicitud de Tutoría
            </h3>
            <p style={{ fontSize: '0.86rem', color: '#64748b', margin: '0 0 16px 0' }}>
              Indica el motivo de cancelación para liberar el horario del tutor.
            </p>
            <textarea
              rows={3}
              value={cancellationReason}
              onChange={(e) => setCancellationReason(e.target.value)}
              placeholder="Ej: Ya resolví la duda con el docente o cambio de horario..."
              style={{
                width: '100%',
                padding: '8px 12px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                fontSize: '0.88rem',
                marginBottom: '16px',
                outline: 'none',
              }}
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button
                type="button"
                onClick={() => setSessionToCancel(null)}
                className="ia-btn-secondary"
                style={{ padding: '7px 14px', fontSize: '0.85rem' }}
              >
                Volver
              </button>
              <button
                type="button"
                onClick={handleConfirmCancelStudentSession}
                disabled={workshopActionLoading}
                className="ia-btn-primary"
                style={{ background: '#dc2626', borderColor: '#b91c1c', padding: '7px 16px', fontSize: '0.85rem' }}
              >
                {workshopActionLoading ? 'Cancelando...' : 'Confirmar Cancelación'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Evaluación para Estudiante */}
      {selectedSessionForReview && (
        <ReviewModal
          isOpen={isReviewModalOpen}
          onClose={() => {
            setIsReviewModalOpen(false);
            setSelectedSessionForReview(null);
          }}
          session={selectedSessionForReview}
          onSuccess={handleReviewSuccess}
        />
      )}
    </div>
  );
}
