import {useInventoryRevision} from '../../hooks/useInventoryRevision';
import {useLatestRequest} from '../../hooks/useLatestRequest';
import {availableValues,availableSelection} from '../../utils/availableOptions';
import ReportLink from '../../components/common/ReportLink';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useSearchParams, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import {
  forumService,
  type ForumQuestion,
  type ForumReply,
  type ForumPostType,
} from '../../services/forum.service';
import { BUSINESS_RULES } from '../../constants/businessRules';
import {
  SearchIcon,
  PlusIcon,
  CheckIcon,
  BookOpenIcon,
  AwardIcon,
  EditIcon,
  TrashIcon,
  AlertCircleIcon,
} from '../../components/common/Icons';
import ReadAloudControls from '../../components/common/ReadAloudControls';
import VoiceDictationButton from '../../components/common/VoiceDictationButton';
import {useWorkspaceAccess} from '../../context/WorkspaceAccessContext';
import ChallengeFields,{emptyChallenge,type ChallengeFormValue} from './components/ChallengeFields';
import ChallengeThread,{ChallengeOverview} from './components/ChallengeThread';
import {CHALLENGE_STATES} from '../../services/forum.service';
import '../../styles/forumChallenges.css';

const CATEGORIES = [
  'Todas',
  'Programación',
  'Bases de Datos',
  'Matemáticas',
  'Arquitectura',
  'Redes y Seguridad',
  'General',
];

const POST_TYPE_LABELS: Record<ForumPostType, { label: string; badgeClass: string }> = {
  pregunta: { label: 'Pregunta', badgeClass: 'ia-badge-blue' },
  duda: { label: 'Duda puntual', badgeClass: 'ia-badge-amber' },
  discusion: { label: 'Debate académico', badgeClass: 'ia-badge-purple' },
  recurso: { label: 'Aporte / Recurso', badgeClass: 'ia-badge-success' },
  desafio:{label:'Desafío académico',badgeClass:'ia-badge-purple'},
};

export default function Forum({embedded=false}:{embedded?:boolean}={}) {
  const { user } = useAuth();
  const {access}=useWorkspaceAccess();
  const inventoryRevision=useInventoryRevision();
  const [forumContext,setForumContext]=useState<Awaited<ReturnType<typeof forumService.context>>|null>(null),[contextError,setContextError]=useState('');
  useEffect(()=>{let active=true;forumService.context().then(value=>{if(active){setForumContext(value);setContextError('');}}).catch(()=>{if(active){setForumContext(null);setContextError('No pudimos comprobar tus permisos de participación. Actualiza la página para volver a intentarlo.');}});return()=>{active=false;};},[user?.id,inventoryRevision]);
  const personal=!access?.canManageCatalog&&!access?.canReviewTutors;
  const canParticipate=!access?.canManageCatalog&&!contextError&&(forumContext?.ready?forumContext.canParticipate:!!forumContext&&personal);
  const canPublish=!access?.canManageCatalog&&!!forumContext?.ready&&forumContext.canPublishChallenges;
  const [challengeForm,setChallengeForm]=useState<ChallengeFormValue>(emptyChallenge);
  const [recommendationParams,setRecommendationParams] = useSearchParams();
  const recommendedPostId = recommendationParams.get('post');
  const navigationLocation=useLocation();

  const [questions, setQuestions] = useState<ForumQuestion[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Todas');
  const [selectedPostType, setSelectedPostType] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<'all' | 'open' | 'solved' | 'under_review' | 'closed'>('all');
  const [sortBy, setSortBy] = useState<'recent' | 'popular' | 'activity'>('recent');
  const [visibleCount, setVisibleCount] = useState<number>(BUSINESS_RULES.FORUM.PAGE_SIZE);

  // Mensajes de feedback
  const [feedbackMsg, setFeedbackMsg] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string>('');

  // Modal de creación / edición de publicación
  const [showPostModal, setShowPostModal] = useState(false);
  const editorHeading=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{if(showPostModal)editorHeading.current?.focus();},[showPostModal]);
  const [editingPost, setEditingPost] = useState<ForumQuestion | null>(null);
  const [postTitle, setPostTitle] = useState('');
  const [postCategory, setPostCategory] = useState('Programación');
  const [postType, setPostType] = useState<ForumPostType>('pregunta');
  const [postDescription, setPostDescription] = useState('');
  const [postTags, setPostTags] = useState('');
  const [submittingPost, setSubmittingPost] = useState(false);

  // Confirmación de eliminación de publicación
  const [postToDelete, setPostToDelete] = useState<ForumQuestion | null>(null);
  const [deletingPost, setDeletingPost] = useState(false);

  // Vista detallada de conversación y respuestas
  const [selectedPost, setSelectedPost] = useState<ForumQuestion | null>(null);
  const [replies, setReplies] = useState<ForumReply[]>([]);
  const [loadingThread, setLoadingThread] = useState(false);
  const [newReplyContent, setNewReplyContent] = useState('');
  const [submittingReply, setSubmittingReply] = useState(false);

  // Edición y eliminación de respuestas
  const [editingReplyId, setEditingReplyId] = useState<string | null>(null);
  const [editingReplyContent, setEditingReplyContent] = useState('');
  const [replyToDeleteId, setReplyToDeleteId] = useState<string | null>(null);

  const showToast = (msg: string, isError = false) => {
    if (isError) {
      setErrorMsg(msg);
      setTimeout(() => setErrorMsg(''), 5000);
    } else {
      setFeedbackMsg(msg);
      setTimeout(() => setFeedbackMsg(''), 4000);
    }
  };

  const beginPostsRequest=useLatestRequest();
  const beginThreadRequest=useLatestRequest();
  const loadPosts = useCallback(async () => {
    const isCurrent=beginPostsRequest();
    setLoading(true);
    setErrorMsg('');
    try {
      const data = await forumService.getPosts();
      if(!isCurrent())return;
      setQuestions(data);
    } catch (err) {
      if(!isCurrent())return;
      console.error('[Forum] Error cargando publicaciones:', err);
      setErrorMsg('No se pudieron cargar las publicaciones. Reintenta en unos instantes.');
    } finally {
      if(isCurrent())setLoading(false);
    }
  }, [beginPostsRequest, inventoryRevision]);

  useEffect(() => {
    loadPosts();
  }, [loadPosts]);

  const openThread = async (post: ForumQuestion) => {
    const isCurrent=beginThreadRequest();
    setSelectedPost(post);
    setLoadingThread(true);
    setEditingReplyId(null);
    try {
      const detail = await forumService.getPostById(post.id);
      if(!isCurrent())return;
      if (detail) {
        setSelectedPost(detail);
        setReplies(detail.replies || []);
      } else {
        const fetchedReplies = await forumService.getReplies(post.id);
        if(!isCurrent())return;
        setReplies(fetchedReplies);
      }
    } catch {
      if(!isCurrent())return;
      setErrorMsg('No se pudo abrir esta conversación. Vuelve al foro e inténtalo nuevamente.');
    } finally {
      if(isCurrent())setLoadingThread(false);
    }
  };

  useEffect(() => {
    if (!recommendedPostId) return;
    const isCurrent=beginThreadRequest();
    let live = true; setLoadingThread(true);
    forumService.getPostById(recommendedPostId).then(post => {
      if (!live||!isCurrent()) return;
      if (!post) { setErrorMsg('Esta publicación ya no está disponible.'); return; }
      setSelectedPost(post); setReplies(post.replies || []);
    }).catch(() => { if (live&&isCurrent()) setErrorMsg('No se pudo abrir la publicación sugerida. Intenta nuevamente.'); })
      .finally(() => { if (live&&isCurrent()) setLoadingThread(false); });
    return () => { live = false; };
  }, [recommendedPostId,beginThreadRequest]);

  useEffect(()=>{
    if(!recommendedPostId){setSelectedPost(null);setReplies([]);}
  },[navigationLocation.key,recommendedPostId]);

  const openCreateModal = () => {
    if(!canParticipate||submittingPost)return;
    setPostToDelete(null);setErrorMsg('');
    setChallengeForm(emptyChallenge());
    setEditingPost(null);
    setPostTitle('');
    setPostCategory('Programación');
    setPostType('pregunta');
    setPostDescription('');
    setPostTags('');
    setShowPostModal(true);
  };

  const openEditModal = (post: ForumQuestion, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if(!canParticipate||post.authorId!==user?.id||submittingPost||post.postType==='desafio'&&post.challengeState==='closed')return;
    setPostToDelete(null);setErrorMsg('');
    setEditingPost(post);
    const deadline=post.challengeDeadline?new Date(post.challengeDeadline):null;
    setChallengeForm({difficulty:post.challengeDifficulty||'intermediate',subjectId:post.subjectId||'',deadline:deadline?new Date(deadline.getTime()-deadline.getTimezoneOffset()*60000).toISOString().slice(0,16):'',resources:post.challengeResources||[]});
    setPostTitle(post.title);
    setPostCategory(post.category || 'General');
    setPostType(post.postType || 'pregunta');
    setPostDescription(post.description);
    setPostTags((post.tags || []).join(', '));
    setShowPostModal(true);
  };

  const handleSavePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canParticipate || !postTitle.trim() || !postDescription.trim() || submittingPost) return;

    setSubmittingPost(true);
    setErrorMsg('');
    if(postType==='desafio'&&!canPublish){setSubmittingPost(false);showToast('Necesitas autorización para publicar desafíos.',true);return;}
    const previousDeadline=editingPost?.challengeDeadline?new Date(editingPost.challengeDeadline):null;
    const previousLocal=previousDeadline?new Date(previousDeadline.getTime()-previousDeadline.getTimezoneOffset()*60000).toISOString().slice(0,16):'';
    const deadline=editingPost&&previousLocal===challengeForm.deadline?editingPost.challengeDeadline:challengeForm.deadline?new Date(challengeForm.deadline).toISOString():null;
    const challengePayload=postType==='desafio'?{subject_id:challengeForm.subjectId,challenge_difficulty:challengeForm.difficulty,challenge_deadline:deadline||null,challenge_resources:challengeForm.resources}:{};

    const parsedTags = postTags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    if (editingPost) {
      const res = await forumService.updatePost(editingPost.id, {
        ...challengePayload,
        title: postTitle.trim(),
        description: postDescription.trim(),
        category: postCategory,
        post_type: postType,
        tags: parsedTags.length > 0 ? parsedTags : [postCategory],
      });

      setSubmittingPost(false);
      if (res.success && res.post) {
        setQuestions((prev) => prev.map((q) => (q.id === editingPost.id ? { ...q, ...res.post } : q)));
        if (selectedPost?.id === editingPost.id) {
          setSelectedPost((prev) => (prev?.id===editingPost.id ? { ...prev, ...res.post } : prev));
        }
        setShowPostModal(false);
        showToast('Publicación actualizada correctamente.');
      } else {
        showToast(res.error || 'No se pudo actualizar la publicación.', true);
      }
      return;
    }

    const res = await forumService.createPost({
      ...challengePayload,
      title: postTitle.trim(),
      description: postDescription.trim(),
      category: postCategory,
      post_type: postType,
      tags: parsedTags.length > 0 ? parsedTags : [postCategory],
    });

    setSubmittingPost(false);
    if (res.success && res.post) {
      setQuestions((prev) => [res.post!, ...prev.filter(post=>post.id!==res.post!.id)]);
      beginThreadRequest();setSelectedPost(null);setReplies([]);setLoadingThread(false);
      setSearchTerm('');setSelectedCategory('Todas');setSelectedPostType(postType==='desafio'?'desafio':'general');setSelectedStatus('all');setSortBy('recent');setVisibleCount(BUSINESS_RULES.FORUM.PAGE_SIZE);
      if(recommendationParams.has('post')){const next=new URLSearchParams(recommendationParams);next.delete('post');setRecommendationParams(next,{replace:true});}
      setShowPostModal(false);
      showToast('Publicación creada correctamente.');
    } else {
      showToast(res.error || 'No fue posible crear la publicación.', true);
    }
  };

  const handleConfirmDeletePost = async () => {
    if (!canParticipate || !postToDelete || postToDelete.authorId!==user?.id || deletingPost) return;
    setDeletingPost(true);
    const res = await forumService.deletePost(postToDelete.id);
    setDeletingPost(false);

    if (res.success) {
      setQuestions((prev) => prev.filter((q) => q.id !== postToDelete.id));
      if (selectedPost?.id === postToDelete.id) {
        beginThreadRequest();setSelectedPost(null);setReplies([]);setLoadingThread(false);
        if(recommendationParams.has('post')){const next=new URLSearchParams(recommendationParams);next.delete('post');setRecommendationParams(next,{replace:true});}
      }
      setPostToDelete(null);
      showToast('Publicación eliminada correctamente.');
    } else {
      showToast(res.error || 'No se pudo eliminar la publicación.', true);
    }
  };

  const handleVote = async (question: ForumQuestion, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const res = await forumService.upvotePost(question.id, question.votesCount);
    if (res.success) {
      const nextVotes = res.votesCount ?? question.votesCount + 1;
      setQuestions((prev) =>
        prev.map((q) =>
          q.id === question.id
            ? { ...q, votesCount: nextVotes, hasVoted: res.hasVoted ?? !q.hasVoted }
            : q
        )
      );
      if (selectedPost?.id === question.id) {
        setSelectedPost((prev) =>
          prev
            ? { ...prev, votesCount: nextVotes, hasVoted: res.hasVoted ?? !prev.hasVoted }
            : prev
        );
      }
    }
  };

  const handleToggleSolved = async (post: ForumQuestion, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const ok = await forumService.toggleSolved(post.id, post.isSolved);
    if (ok) {
      const nextSolved = !post.isSolved;
      setQuestions((prev) =>
        prev.map((q) => (q.id === post.id ? { ...q, isSolved: nextSolved } : q))
      );
      if (selectedPost?.id === post.id) {
        setSelectedPost((prev) => (prev ? { ...prev, isSolved: nextSolved } : prev));
      }
      showToast(nextSolved ? 'Consulta marcada como resuelta.' : 'Consulta reabierta.');
    }
  };

  const handleCreateReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPost || !newReplyContent.trim() || submittingReply) return;

    setSubmittingReply(true);
    const res = await forumService.createReply(selectedPost.id, newReplyContent.trim());
    setSubmittingReply(false);

    if (res.success && res.reply) {
      setReplies((prev) => [...prev, res.reply!]);
      setNewReplyContent('');
      setQuestions((prev) =>
        prev.map((q) =>
          q.id === selectedPost.id ? { ...q, repliesCount: (q.repliesCount || 0) + 1 } : q
        )
      );
      setSelectedPost((prev) =>
        prev ? { ...prev, repliesCount: (prev.repliesCount || 0) + 1 } : prev
      );
      showToast('Respuesta publicada.');
    } else {
      showToast(res.error || 'Error al publicar respuesta.', true);
    }
  };

  const handleSaveEditReply = async (replyId: string) => {
    if (!editingReplyContent.trim()) return;
    const res = await forumService.updateReply(replyId, editingReplyContent.trim());
    if (res.success && res.reply) {
      setReplies((prev) => prev.map((r) => (r.id === replyId ? { ...r, ...res.reply } : r)));
      setEditingReplyId(null);
      setEditingReplyContent('');
      showToast('Respuesta actualizada.');
    } else {
      showToast(res.error || 'No se pudo editar la respuesta.', true);
    }
  };

  const handleDeleteReply = async (replyId: string) => {
    if (!selectedPost) return;
    const res = await forumService.deleteReply(replyId);
    if (res.success) {
      setReplies((prev) => prev.filter((r) => r.id !== replyId));
      setReplyToDeleteId(null);
      setQuestions((prev) =>
        prev.map((q) =>
          q.id === selectedPost.id
            ? { ...q, repliesCount: Math.max(0, (q.repliesCount || 1) - 1) }
            : q
        )
      );
      setSelectedPost((prev) =>
        prev ? { ...prev, repliesCount: Math.max(0, (prev.repliesCount || 1) - 1) } : prev
      );
      showToast('Respuesta eliminada.');
    } else {
      showToast(res.error || 'No se pudo eliminar la respuesta.', true);
    }
  };

  const handleMarkSolution = async (replyId: string) => {
    if (!selectedPost) return;
    const res = await forumService.markReplyAsSolution(selectedPost.id, replyId);
    if (res.success) {
      setReplies((prev) =>
        prev.map((r) => ({
          ...r,
          isAccepted: r.id === replyId,
        }))
      );
      setSelectedPost((prev) =>
        prev ? { ...prev, isSolved: true, acceptedReplyId: replyId } : prev
      );
      setQuestions((prev) =>
        prev.map((q) =>
          q.id === selectedPost.id ? { ...q, isSolved: true, acceptedReplyId: replyId } : q
        )
      );
      showToast('Respuesta marcada como solución aceptada.');
    } else {
      showToast(res.error || 'No se pudo marcar como solución.', true);
    }
  };

  const availableCategories=availableValues(questions,q=>q.category);
  const availableTypes=availableValues(questions,q=>q.postType||'pregunta');
  const postStatus=(q:ForumQuestion)=>q.postType==='desafio'?(q.challengeState==='resolved'?'solved':q.challengeState||'open'):q.isSolved?'solved':'open';
  const availableStatuses=availableValues(questions,postStatus);
  const activeCategory=availableSelection(selectedCategory,availableCategories,'Todas');
  const activeType=['desafio','general'].includes(selectedPostType)?selectedPostType:availableSelection(selectedPostType,availableTypes);
  const activeStatus=availableSelection(selectedStatus,availableStatuses);
  const filteredQuestions=questions.filter(q=>{
    if(activeCategory!=='Todas'&&q.category!==activeCategory)return false;
    if(activeType==='general'&&q.postType==='desafio')return false;
    if(!['all','general'].includes(activeType)&&(q.postType||'pregunta')!==activeType)return false;
    if(activeStatus!=='all'&&postStatus(q)!==activeStatus)return false;
    const query=searchTerm.trim().toLocaleLowerCase();
    return !query||[q.title,q.description,q.author,...(q.tags||[])].join(' ').toLocaleLowerCase().includes(query);
  }).sort((a,b)=>sortBy==='popular'?b.votesCount-a.votesCount:Date.parse((sortBy==='activity'?b.updatedAt:b.createdAt)||'')-Date.parse((sortBy==='activity'?a.updatedAt:a.createdAt)||''));
  const visibleQuestions = filteredQuestions.slice(0, visibleCount);
  const refreshThread=async()=>{if(!selectedPost)return;const isCurrent=beginThreadRequest();const detail=await forumService.getPostById(selectedPost.id);if(detail&&isCurrent()){setSelectedPost(detail);setReplies(detail.replies||[]);setQuestions(items=>items.map(item=>item.id===detail.id?detail:item));}};

  return (
    <div className={'ia-forum'+(embedded?' ia-forum-embedded':'')}>
      {/* Cabecera del Foro */}
      <div className="ia-page-header">
        <div>
          <h1 className="ia-page-title">Foro de InterAula</h1>
          <p className="ia-page-subtitle">
            Pregunta, debate y resuelve desafíos con estudiantes, tutores y profesores.
          </p>
        </div>
        <div className="ia-page-actions">
          {selectedPost && (
            <button
              type="button"
              className="ia-btn-secondary"
              onClick={() => {beginThreadRequest();setSelectedPost(null);setReplies([]);setLoadingThread(false);}}
            >
              <span>Volver al listado</span>
            </button>
          )}
          <button
            type="button"
            className="ia-btn-primary"
            disabled={!canParticipate||showPostModal||submittingPost}
            aria-expanded={showPostModal}
            aria-controls="forum-post-editor"
            onClick={openCreateModal}
          >
            <PlusIcon size={16} color="#ffffff" />
            <span>Crear</span>
          </button>
        </div>
      </div>
      {contextError&&<p role="alert" className="ia-card">{contextError}</p>}
      {forumContext&&!forumContext.ready&&<p className="ia-card" role="status">Los desafíos académicos y la participación del personal están pendientes de habilitar. Puedes consultar las conversaciones existentes.</p>}
      {forumContext?.ready&&!canParticipate&&<p className="ia-card" role="status">Tu participación en el foro está restringida. Puedes consultar los contenidos y revisar tus medidas desde ayuda.</p>}
      {!selectedPost&&<nav className="ia-forum-sections" aria-label="Explorar el foro">{[['all','Todo el foro'],['general','Preguntas y debates'],['desafio','Desafíos académicos']].map(([id,label])=><button key={id} type="button" className={activeType===id?'ia-btn-primary':'ia-btn-secondary'} aria-pressed={activeType===id} onClick={()=>{setSelectedPostType(id);setVisibleCount(BUSINESS_RULES.FORUM.PAGE_SIZE);}}>{label}</button>)}</nav>}

      {/* Mensajes de estado */}
      {feedbackMsg && (
        <div
          style={{
            padding: '12px 16px',
            marginBottom: '16px',
            borderRadius: '10px',
            background: 'var(--ia-success-bg)',
            border: '1px solid var(--ia-success-border)',
            color: 'var(--ia-success)',
            fontSize: '0.86rem',
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <CheckIcon size={16} color="currentColor" />
          <span>{feedbackMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div
          style={{
            padding: '12px 16px',
            marginBottom: '16px',
            borderRadius: '10px',
            background: 'var(--ia-danger-bg)',
            border: '1px solid var(--ia-danger-border)',
            color: 'var(--ia-danger)',
            fontSize: '0.86rem',
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <AlertCircleIcon size={16} color="currentColor" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Modal Crear / Editar Publicación */}
      {showPostModal && (
        <div id="forum-post-editor" role="region" aria-labelledby="forum-post-editor-title" className="ia-card" style={{ marginBottom: '22px', border: '1px solid var(--ia-primary-border)' }}>
          <div className="ia-card-header">
            <h2 id="forum-post-editor-title" ref={editorHeading} tabIndex={-1} className="ia-card-title">
              {editingPost ? 'Editar publicación' : 'Crear publicación'}
            </h2>
            <button
              type="button"
              className="ia-btn-secondary"
              disabled={submittingPost}
              onClick={() => setShowPostModal(false)}
              style={{ padding: '4px 10px', fontSize: '0.8rem' }}
            >
              Cancelar
            </button>
          </div>
          <p>Elige qué quieres compartir con la comunidad.</p>
          <form onSubmit={handleSavePost}>
            <fieldset className="ia-form-grid ia-forum-editor-fields" disabled={submittingPost}>
              <div className="ia-form-group">
                <label className="ia-label" htmlFor="forum-post-type">
                  Tipo de publicación
                </label>
                <select
                  id="forum-post-type"
                  className="ia-select"
                  value={postType}
                  disabled={submittingPost||editingPost?.postType==='desafio'}
                  onChange={(e) => setPostType(e.target.value as ForumPostType)}
                >
                  <option value="pregunta">Pregunta técnica</option>
                  <option value="duda">Duda puntual de ramo</option>
                  <option value="discusion">Debate / Discusión académica</option>
                  <option value="recurso">Aporte / Tip de estudio</option>
                  {canPublish&&(!editingPost||editingPost.postType==='desafio')&&<option value="desafio">Desafío académico</option>}
                </select>
              </div>

              <div className="ia-form-group">
                <label className="ia-label" htmlFor="forum-post-category">
                  Categoría / Área
                </label>
                <select
                  id="forum-post-category"
                  className="ia-select"
                  value={postCategory}
                  onChange={(e) => setPostCategory(e.target.value)}
                >
                  {CATEGORIES.filter((c) => c !== 'Todas').map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="ia-form-group full">
                <label className="ia-label" htmlFor="forum-post-title">
                  Título de la publicación *
                </label>
                <input
                  id="forum-post-title"
                  type="text"
                  className="ia-input"
                  placeholder="Ej: ¿Cómo optimizar una consulta con múltiples JOINs en PostgreSQL?"
                  value={postTitle}
                  onChange={(e) => setPostTitle(e.target.value)}
                  minLength={BUSINESS_RULES.FORUM.MIN_TITLE_LENGTH}
                  maxLength={BUSINESS_RULES.FORUM.MAX_TITLE_LENGTH}
                  required
                />
              </div>

              <div className="ia-form-group full">
                <label className="ia-label" htmlFor="forum-post-tags">
                  Etiquetas (separadas por coma)
                </label>
                <input
                  id="forum-post-tags"
                  type="text"
                  className="ia-input"
                  placeholder="Ej: SQL, Índices, Base de Datos, Certamen 2"
                  value={postTags}
                  onChange={(e) => setPostTags(e.target.value)}
                />
              </div>
              {postType==='desafio'&&<div className="ia-form-group full"><ChallengeFields value={challengeForm} onChange={setChallengeForm}/></div>}

              <div className="ia-form-group full">
                <label className="ia-label" htmlFor="forum-post-desc">
                  {postType==='desafio'?'Contexto y problemática a resolver *':'Detalle de tu duda o planteamiento *'}
                </label>
                <textarea
                  id="forum-post-desc"
                  className="ia-textarea"
                  rows={5}
                  placeholder="Describe qué intentaste hacer, qué error obtienes o qué concepto necesitas comprender..."
                  value={postDescription}
                  onChange={(e) => setPostDescription(e.target.value)}
                  minLength={BUSINESS_RULES.FORUM.MIN_DESCRIPTION_LENGTH}
                  maxLength={BUSINESS_RULES.FORUM.MAX_DESCRIPTION_LENGTH}
                  required
                />
              </div>
            </fieldset>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '14px' }}>
              <button type="button" className="ia-btn-secondary" disabled={submittingPost}
              onClick={() => setShowPostModal(false)}>
                Cancelar
              </button>
              <button type="submit" className="ia-btn-primary" disabled={submittingPost}>
                {submittingPost
                  ? 'Guardando...'
                  : editingPost
                  ? 'Guardar cambios'
                  : 'Publicar'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirmación para eliminar publicación */}
      {postToDelete && (
        <div
          className="ia-card"
          style={{
            marginBottom: '20px',
            border: '1px solid var(--ia-danger-border)',
            background: 'var(--ia-danger-bg)',
          }}
        >
          <h3 style={{ margin: '0 0 6px 0', fontSize: '0.98rem', color: 'var(--ia-danger)' }}>
            ¿Eliminar esta publicación del foro?
          </h3>
          <p style={{ margin: '0 0 12px 0', fontSize: '0.86rem', color: 'var(--ia-text-body)' }}>
            Se eliminará permanentemente <strong>"{postToDelete.title}"</strong> y todas sus respuestas asociadas.
          </p>
          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              type="button"
              className="ia-btn-primary"
              style={{ background: 'var(--ia-danger)' }}
              onClick={handleConfirmDeletePost}
              disabled={!canParticipate||deletingPost}
            >
              {deletingPost ? 'Eliminando...' : 'Sí, eliminar publicación'}
            </button>
            <button
              type="button"
              className="ia-btn-secondary"
              onClick={() => setPostToDelete(null)}
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {/* VISTA DETALLADA DE CONVERSACIÓN */}
      {selectedPost ? (
        <div>
          <div className="ia-card" style={{ padding: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '14px', flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                {selectedPost.postType && POST_TYPE_LABELS[selectedPost.postType] && (
                  <span className={`ia-badge ${POST_TYPE_LABELS[selectedPost.postType].badgeClass}`}>
                    {POST_TYPE_LABELS[selectedPost.postType].label}
                  </span>
                )}
                <span className="ia-badge ia-badge-blue">{selectedPost.category}</span>
                {selectedPost.postType==='desafio'?<span className="ia-badge ia-badge-purple">{CHALLENGE_STATES[selectedPost.challengeState||'open']}</span>:selectedPost.isSolved ? (
                  <span className="ia-badge ia-badge-success">
                    <CheckIcon size={12} /> Resuelta
                  </span>
                ) : (
                  <span className="ia-badge ia-badge-amber">Abierta a respuestas</span>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className={selectedPost.hasVoted ? 'ia-btn-primary' : 'ia-btn-secondary'}
                  disabled={!canParticipate}
                  onClick={() => handleVote(selectedPost)}
                  style={{ padding: '6px 12px', fontSize: '0.82rem' }}
                >
                  ▲ Útil ({selectedPost.votesCount})
                </button>

                {canParticipate && user?.id && selectedPost.authorId === user.id && (
                  <>
                    {selectedPost.postType!=='desafio'&&<button
                      type="button"
                      className="ia-btn-secondary"
                      onClick={() => handleToggleSolved(selectedPost)}
                      style={{ padding: '6px 12px', fontSize: '0.82rem' }}
                    >
                      {selectedPost.isSolved ? 'Reabrir consulta' : 'Marcar como resuelta'}
                    </button>}
                    <button
                      type="button"
                      className="ia-btn-secondary"
                      onClick={(e) => openEditModal(selectedPost, e)}
                      disabled={selectedPost.postType==='desafio'&&selectedPost.challengeState==='closed'}
                      title={selectedPost.postType==='desafio'&&selectedPost.challengeState==='closed'?'Reabre el desafío desde su seguimiento antes de editarlo.':'Editar publicación'}
                      aria-label={'Editar publicación: '+selectedPost.title}
                      style={{ padding: '6px 12px', fontSize: '0.82rem' }}
                    >
                      <EditIcon size={14} /> Editar
                    </button>
                    <button
                      type="button"
                      className="ia-btn-secondary ia-forum-delete"
                      disabled={selectedPost.postType==='desafio'&&selectedPost.repliesCount>0}
                      onClick={() => setPostToDelete(selectedPost)}
                      title={selectedPost.postType==='desafio'&&selectedPost.repliesCount>0?'Este desafío tiene aportes: puedes cerrarlo desde su seguimiento.':'Eliminar publicación'}
                      aria-label={'Eliminar publicación: '+selectedPost.title}
                    >
                      <TrashIcon size={15} /> Eliminar
                    </button>
                  </>
                )}
              </div>
            </div>

            <h2 style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--ia-text-main)', margin: '14px 0 10px 0' }}>
              {selectedPost.title}
            </h2>
            {personal&&selectedPost.authorId!==user?.id&&<ReportLink kind="post" targetId={selectedPost.id}/>}
            {selectedPost.postType==='desafio'&&<ChallengeOverview post={selectedPost}/>}
            {canParticipate&&selectedPost.authorId===user?.id&&selectedPost.postType==='desafio'&&selectedPost.repliesCount>0&&<p className="ia-challenge-note">Este desafío tiene aportes de la comunidad. Puedes cerrar la participación desde el seguimiento para conservarlos.</p>}

            <div style={{ marginBottom: '12px' }}>
              <ReadAloudControls
                text={`${selectedPost.title}. ${selectedPost.description}`}
                label="Escuchar consulta"
                compact
              />
            </div>

            <p style={{ fontSize: '0.94rem', color: 'var(--ia-text-body)', lineHeight: 1.65, whiteSpace: 'pre-wrap', margin: '0 0 16px 0' }}>
              {selectedPost.description}
            </p>

            {selectedPost.tags && selectedPost.tags.length > 0 && (
              <div className="ia-tags-cloud" style={{ marginBottom: '16px' }}>
                {selectedPost.tags.map((tag) => (
                  <span key={tag} className="ia-tag" style={{ cursor: 'default' }}>
                    #{tag}
                  </span>
                ))}
              </div>
            )}

            <div
              style={{
                borderTop: '1px solid var(--ia-border)',
                paddingTop: '12px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '10px',
                fontSize: '0.82rem',
                color: 'var(--ia-text-muted)',
              }}
            >
              <div>
                Publicado por{' '}
                {selectedPost.authorId&&personal ? (
                  <Link
                    to={`/profile/${selectedPost.authorId}`}
                    style={{ color: 'var(--ia-primary)', fontWeight: 600, textDecoration: 'none' }}
                  >
                    {selectedPost.author}
                  </Link>
                ) : (
                  <strong style={{ color: 'var(--ia-text-body)' }}>{selectedPost.author}</strong>
                )}{' '}
                · {selectedPost.authorInstitution}
              </div>
              <span>{selectedPost.timeAgo}</span>
            </div>
          </div>

          {/* Lista de respuestas */}
          {selectedPost.postType==='desafio'?<ChallengeThread key={selectedPost.id} post={selectedPost} replies={replies} userId={user?.id||''} manager={!!canParticipate&&!!(selectedPost.authorId===user?.id&&canPublish)} enabled={!!canParticipate} onRefresh={refreshThread}/>:<div className="ia-card">
            <div className="ia-card-header">
              <h3 className="ia-card-title">
                Respuestas de la Comunidad ({replies.length})
              </h3>
            </div>

            {loadingThread ? (
              <p style={{ fontSize: '0.88rem', color: 'var(--ia-text-muted)' }}>Cargando respuestas...</p>
            ) : replies.length === 0 ? (
              <div className="ia-empty-box" style={{ padding: '24px' }}>
                <p className="ia-empty-title">Aún no hay respuestas en esta consulta</p>
                <p className="ia-empty-desc">
                  Sé el primero en aportar una explicación, código de ejemplo o referencia académica.
                </p>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {replies.map((reply) => {
                  const isReplyOwner = Boolean(user?.id && reply.authorId === user.id);
                  const isPostOwner = Boolean(user?.id && selectedPost.authorId === user.id);

                  return (
                    <div
                      key={reply.id}
                      style={{
                        padding: '16px',
                        borderRadius: '10px',
                        border: reply.isAccepted
                          ? '2px solid var(--ia-success)'
                          : '1px solid var(--ia-border)',
                        background: reply.isAccepted ? 'var(--ia-success-bg)' : 'var(--ia-bg-body)',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap', gap: '8px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          {reply.authorId&&personal ? (
                            <Link
                              to={`/profile/${reply.authorId}`}
                              style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--ia-primary)', textDecoration: 'none' }}
                            >
                              {reply.authorName}
                            </Link>
                          ) : (
                            <strong style={{ fontSize: '0.88rem' }}>{reply.authorName}</strong>
                          )}
                          <span style={{ fontSize: '0.78rem', color: 'var(--ia-text-muted)' }}>
                            · {reply.authorInstitution} · {reply.timeAgo || 'Reciente'}
                          </span>
                          {reply.isAccepted && (
                            <span className="ia-badge ia-badge-success">
                              <CheckIcon size={12} /> Solución Aceptada
                            </span>
                          )}
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          {isPostOwner && !reply.isAccepted && (
                            <button
                              type="button"
                              className="ia-btn-secondary"
                              onClick={() => handleMarkSolution(reply.id)}
                              style={{ padding: '4px 10px', fontSize: '0.76rem' }}
                            >
                              <CheckIcon size={12} /> Marcar como solución
                            </button>
                          )}
                          {isReplyOwner && editingReplyId !== reply.id && (
                            <>
                              <button
                                type="button"
                                className="ia-btn-secondary"
                                onClick={() => {
                                  setEditingReplyId(reply.id);
                                  setEditingReplyContent(reply.content);
                                }}
                                style={{ padding: '4px 8px', fontSize: '0.76rem' }}
                              >
                                <EditIcon size={13} /> Editar
                              </button>
                              <button
                                type="button"
                                className="ia-btn-icon-danger"
                                onClick={() => setReplyToDeleteId(reply.id)}
                                title="Eliminar respuesta"
                              >
                                <TrashIcon size={14} />
                              </button>
                            </>
                          )}
                        </div>
                      </div>

                      {editingReplyId === reply.id ? (
                        <div style={{ marginTop: '8px' }}>
                          <textarea
                            className="ia-textarea"
                            rows={3}
                            value={editingReplyContent}
                            onChange={(e) => setEditingReplyContent(e.target.value)}
                          />
                          <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
                            <button
                              type="button"
                              className="ia-btn-primary"
                              onClick={() => handleSaveEditReply(reply.id)}
                              style={{ padding: '5px 12px', fontSize: '0.8rem' }}
                            >
                              Guardar respuesta
                            </button>
                            <button
                              type="button"
                              className="ia-btn-secondary"
                              onClick={() => setEditingReplyId(null)}
                              style={{ padding: '5px 12px', fontSize: '0.8rem' }}
                            >
                              Cancelar
                            </button>
                          </div>
                        </div>
                      ) : (
                        <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--ia-text-main)', lineHeight: 1.55, whiteSpace: 'pre-wrap' }}>
                          {reply.content}
                        </p>
                      )}

                      {replyToDeleteId === reply.id && (
                        <div style={{ marginTop: '10px', padding: '10px', borderRadius: '8px', background: 'var(--ia-danger-bg)', border: '1px solid var(--ia-danger-border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
                          <span style={{ fontSize: '0.8rem', color: 'var(--ia-danger)', fontWeight: 600 }}>
                            ¿Confirmas eliminar tu respuesta?
                          </span>
                          <div style={{ display: 'flex', gap: '6px' }}>
                            <button
                              type="button"
                              className="ia-btn-primary"
                              style={{ background: 'var(--ia-danger)', padding: '4px 10px', fontSize: '0.76rem' }}
                              onClick={() => handleDeleteReply(reply.id)}
                            >
                              Confirmar
                            </button>
                            <button
                              type="button"
                              className="ia-btn-secondary"
                              style={{ padding: '4px 10px', fontSize: '0.76rem' }}
                              onClick={() => setReplyToDeleteId(null)}
                            >
                              Cancelar
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Formulario para publicar nueva respuesta */}
            <form onSubmit={handleCreateReply} style={{ marginTop: '20px', borderTop: '1px solid var(--ia-border)', paddingTop: '16px' }}>
              <label className="ia-label" htmlFor="forum-new-reply">
                Tu respuesta o aporte académico
              </label>
              <textarea
                id="forum-new-reply"
                className="ia-textarea"
                rows={4}
                placeholder="Escribe una respuesta clara, paso a paso o comparte un ejemplo..."
                value={newReplyContent}
                onChange={(e) => setNewReplyContent(e.target.value)}
                minLength={BUSINESS_RULES.FORUM.MIN_REPLY_LENGTH}
                maxLength={BUSINESS_RULES.FORUM.MAX_REPLY_LENGTH}
                required
              />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginTop: '10px' }}>
                <VoiceDictationButton
                  buttonLabel="Dictar respuesta"
                  onInsertText={(text: string) =>
                    setNewReplyContent((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text))
                  }
                />
                <button type="submit" className="ia-btn-primary" disabled={submittingReply||!canParticipate}>
                  {submittingReply ? 'Publicando...' : 'Responder Consulta'}
                </button>
              </div>
            </form>
          </div>}
        </div>
      ) : (
        /* VISTA LISTADO Y FILTROS */
        <>
          <div className="ia-card ia-filter-bar-card" style={{ padding: '16px 20px', marginBottom: '20px' }}>
            <div className="ia-filter-primary-row">
              <div style={{ position: 'relative', flex: '1 1 260px' }}>
                <span style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--ia-text-muted)' }}>
                  <SearchIcon size={16} />
                </span>
                <input
                  type="text"
                  className="ia-input"
                  style={{ paddingLeft: '36px' }}
                  placeholder="Buscar por tema, lenguaje, error o etiqueta..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>

              <select
                aria-label="Filtrar por categoría"
                className="ia-select"
                style={{ flex: '0 1 190px', minWidth: '155px' }}
                value={activeCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
              >
                {['Todas',...availableCategories].map((cat) => (
                  <option key={cat} value={cat}>
                    {cat === 'Todas' ? 'Todas las categorías' : cat}
                  </option>
                ))}
              </select>

              <select
                aria-label="Ordenar publicaciones"
                className="ia-select"
                style={{ flex: '0 1 175px', minWidth: '150px' }}
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'recent' | 'popular' | 'activity')}
              >
                <option value="recent">Más recientes</option>
                <option value="activity">Actividad reciente</option>
                <option value="popular">Más votadas</option>
              </select>
            </div>

            <details
              className="ia-filter-disclosure"
              open={selectedPostType !== 'all' || selectedStatus !== 'all'}
            >
              <summary>
                <span>Filtrar por tipo y estado</span>
                {(selectedPostType !== 'all' || selectedStatus !== 'all') && (
                  <span className="ia-badge ia-badge-blue">Activos</span>
                )}
              </summary>
              <div className="ia-filter-secondary-row">
                <select
                  aria-label="Filtrar por tipo de publicación"
                  className="ia-select"
                  value={activeType}
                  onChange={(e) => setSelectedPostType(e.target.value)}
                >
                  <option value="all">Todos los tipos</option>
                  <option value="general">Preguntas y debates</option>
                  {availableTypes.map(type=><option key={type} value={type}>{POST_TYPE_LABELS[type as ForumPostType]?.label||type}</option>)}
                </select>

                <select
                  aria-label="Filtrar por estado"
                  className="ia-select"
                  value={activeStatus}
                  onChange={(e) => setSelectedStatus(e.target.value as typeof selectedStatus)}
                >
                  <option value="all">Estado: Todas</option>
                  {availableStatuses.includes('open')&&<option value="open">Abiertas</option>}
                  {availableStatuses.includes('solved')&&<option value="solved">Resueltas</option>}
                  {availableStatuses.includes('under_review')&&<option value="under_review">En revisión</option>}
                  {availableStatuses.includes('closed')&&<option value="closed">Cerradas</option>}
                </select>
              </div>
            </details>
          </div>

          <div className="ia-content-grid">
            <section>
              {loading ? (
                <div className="ia-card" style={{ textAlign: 'center', padding: '32px' }}>
                  <p style={{ color: 'var(--ia-text-muted)', margin: 0 }}>Cargando publicaciones del foro...</p>
                </div>
              ) : visibleQuestions.length === 0 ? (
                <div className="ia-empty-box">
                  <div className="ia-empty-icon">
                    <BookOpenIcon size={20} />
                  </div>
                  <p className="ia-empty-title">No hay publicaciones que coincidan con tu búsqueda</p>
                  <p className="ia-empty-desc">
                    Usa Crear para agregar una publicación o ajusta los filtros para explorar otros contenidos.
                  </p>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  {visibleQuestions.map((q) => {
                    const isOwner = Boolean(canParticipate && user?.id && q.authorId === user.id);
                    const typeMeta = q.postType ? POST_TYPE_LABELS[q.postType] : null;

                    return (
                      <article
                        key={q.id}
                        className={'ia-card'+(q.postType==='desafio'?' ia-challenge-card':'')}
                        tabIndex={0}
                        onKeyDown={event=>{if(event.target===event.currentTarget&&['Enter',' '].includes(event.key)){event.preventDefault();void openThread(q);}}}
                        style={{ marginBottom: 0, cursor: 'pointer', transition: 'border-color 0.15s ease' }}
                        onClick={() => openThread(q)}
                      >
                        <div style={{ display: 'flex', gap: '16px', alignItems: 'flex-start' }}>
                          {/* Columna de votos */}
                          <button
                            type="button"
                            disabled={!canParticipate}
                            onClick={(e) => handleVote(q, e)}
                            style={{
                              display: 'flex',
                              flexDirection: 'column',
                              alignItems: 'center',
                              justifyContent: 'center',
                              minWidth: '54px',
                              padding: '8px 6px',
                              borderRadius: '10px',
                              border: q.hasVoted
                                ? '1px solid var(--ia-primary)'
                                : '1px solid var(--ia-border)',
                              background: q.hasVoted
                                ? 'var(--ia-primary-subtle)'
                                : 'var(--ia-bg-subtle)',
                              cursor: 'pointer',
                              flexShrink: 0,
                            }}
                            title="Votar consulta útil"
                          >
                            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--ia-primary)' }}>▲</span>
                            <span style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--ia-text-main)' }}>
                              {q.votesCount}
                            </span>
                            <span style={{ fontSize: '0.68rem', color: 'var(--ia-text-muted)' }}>votos</span>
                          </button>

                          {/* Contenido principal */}
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap', marginBottom: '6px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                {typeMeta && (
                                  <span className={`ia-badge ${typeMeta.badgeClass}`}>
                                    {typeMeta.label}
                                  </span>
                                )}
                                <span className="ia-badge ia-badge-blue">{q.category}</span>
                                {q.postType==='desafio'?<span className="ia-badge ia-badge-purple">{CHALLENGE_STATES[q.challengeState||'open']}</span>:q.isSolved ? (
                                  <span className="ia-badge ia-badge-success">
                                    <CheckIcon size={12} /> Resuelta
                                  </span>
                                ) : (
                                  <span className="ia-badge ia-badge-amber">Abierta</span>
                                )}
                                <span style={{ fontSize: '0.76rem', color: 'var(--ia-text-muted)' }}>
                                  {q.timeAgo}
                                </span>
                              </div>

                              {isOwner && (
                                <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }} onClick={(e) => e.stopPropagation()}>
                                  <button
                                    type="button"
                                    className="ia-btn-secondary"
                                    style={{ padding: '3px 8px', fontSize: '0.75rem' }}
                                    onClick={(e) => openEditModal(q, e)}
                                    disabled={q.postType==='desafio'&&q.challengeState==='closed'}
                                    title={q.postType==='desafio'&&q.challengeState==='closed'?'Reabre el desafío desde su seguimiento antes de editarlo.':'Editar publicación'}
                                    aria-label={'Editar publicación: '+q.title}
                                  >
                                    <EditIcon size={13} /> Editar
                                  </button>
                                  <button
                                    type="button"
                                    className="ia-btn-secondary ia-forum-delete"
                                    disabled={q.postType==='desafio'&&q.repliesCount>0}
                                    onClick={() => setPostToDelete(q)}
                                    title={q.postType==='desafio'&&q.repliesCount>0?'Este desafío tiene aportes: puedes cerrarlo desde su seguimiento.':'Eliminar publicación'}
                                    aria-label={'Eliminar publicación: '+q.title}
                                  >
                                    <TrashIcon size={14} /> Eliminar
                                  </button>
                                </div>
                              )}
                            </div>

                            <h2 style={{ fontSize: '1.02rem', fontWeight: 700, color: 'var(--ia-text-main)', margin: '0 0 6px 0' }}>
                              <button type="button" onClick={event=>{event.stopPropagation();void openThread(q);}} style={{font:'inherit',color:'inherit',background:'transparent',border:0,padding:0,textAlign:'left',cursor:'pointer'}}>{q.title}</button>
                            </h2>
                            <p style={{ fontSize: '0.86rem', color: 'var(--ia-text-body)', margin: '0 0 10px 0', lineHeight: 1.45 }}>
                              {q.description.length > 240 ? `${q.description.slice(0, 240)}...` : q.description}
                            </p>

                            {isOwner&&q.postType==='desafio'&&q.repliesCount>0&&<p className="ia-challenge-note">Este desafío tiene aportes. Abre el hilo para gestionar su seguimiento o cerrarlo.</p>}
                            <div className="ia-tags-cloud" style={{ marginBottom: '10px' }}>
                              {q.tags.map((tag) => (
                                <span key={tag} className="ia-tag" style={{ fontSize: '0.74rem', padding: '2px 8px' }}>
                                  #{tag}
                                </span>
                              ))}
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', borderTop: '1px solid var(--ia-border)', paddingTop: '10px' }}>
                              <span style={{ fontSize: '0.78rem', color: 'var(--ia-text-muted)' }} onClick={(e) => e.stopPropagation()}>
                                Por{' '}
                                {q.authorId&&personal ? (
                                  <Link
                                    to={`/profile/${q.authorId}`}
                                    style={{ color: 'var(--ia-primary)', fontWeight: 600, textDecoration: 'none' }}
                                  >
                                    {q.author}
                                  </Link>
                                ) : (
                                  <strong style={{ color: 'var(--ia-text-body)' }}>{q.author}</strong>
                                )}{' '}
                                · {q.authorInstitution}
                              </span>
                              <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--ia-primary)' }}>
                                {q.repliesCount} {q.repliesCount === 1 ? 'respuesta' : 'respuestas'} · Ver hilo
                              </span>
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })}

                  {filteredQuestions.length > visibleCount && (
                    <div style={{ textAlign: 'center', marginTop: '8px' }}>
                      <button
                        type="button"
                        className="ia-btn-secondary"
                        onClick={() => setVisibleCount((prev) => prev + BUSINESS_RULES.FORUM.PAGE_SIZE)}
                      >
                        Cargar más publicaciones ({filteredQuestions.length - visibleCount} restantes)
                      </button>
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* Columna derecha: Guía y accesos */}
            <aside>
              <div className="ia-card">
                <div className="ia-card-header">
                  <h2 className="ia-card-title">
                    <AwardIcon size={18} color="#15803d" />
                    Normas de la Comunidad
                  </h2>
                </div>
                <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '0.83rem', color: 'var(--ia-text-body)', lineHeight: 1.65 }}>
                  <li>Comparte el contexto de tu problema y lo que ya intentaste resolver.</li>
                  <li>Usa etiquetas precisas del ramo o tecnología para recibir ayuda rápida.</li>
                  <li>Si una respuesta soluciona tu duda, márcala como <strong>Solución Aceptada</strong>.</li>
                  <li>Respeta la autoría académica y fomenta el aprendizaje paso a paso.</li>
                </ul>
              </div>

              {personal&&<div className="ia-card">
                <div className="ia-card-header">
                  <h2 className="ia-card-title"> ¿Necesitas apoyo en vivo?</h2>
                </div>
                <p style={{ fontSize: '0.83rem', color: 'var(--ia-text-muted)', margin: '0 0 12px 0', lineHeight: 1.45 }}>
                  Si tu consulta requiere revisar código en conjunto o preparar un certamen completo, solicita una mentoría 1 a 1 o revisa los apuntes de la comunidad.
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                  <Link to="/tutoring" className="ia-btn-primary" style={{ width: '100%' }}>
                    Buscar Tutor Certificado
                  </Link>
                  <Link to="/resources" className="ia-btn-secondary" style={{ width: '100%' }}>
                    Explorar Biblioteca de Apuntes
                  </Link>
                </div>
              </div>}
            </aside>
          </div>
        </>
      )}
    </div>
  );
}
