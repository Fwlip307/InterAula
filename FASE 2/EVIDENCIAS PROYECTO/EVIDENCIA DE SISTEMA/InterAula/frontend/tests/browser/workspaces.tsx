// Browser-only fixtures: real routes and components, synthetic accounts, no remote writes.
import {createRoot,type Root} from 'react-dom/client';
import App from '../../src/App';
import '../../src/index.css';
import '../../src/styles/home.css';
import '../../src/styles/auth.css';
import '../../src/styles/dashboard.css';
import {supabase} from '../../src/lib/supabase';
import {adminService} from '../../src/services/admin.service';
import {academicService} from '../../src/services/academic.service';
import {projectService} from '../../src/services/project.service';
import {notesService} from '../../src/services/notes.service';
import {verificationService} from '../../src/services/verification.service';
import {profileService} from '../../src/services/profile.service';
import {tutoringService} from '../../src/services/tutoring.service';
import {workshopService} from '../../src/services/workshop.service';
import {learningSpaceService} from '../../src/services/learningSpace.service';
import {recommendationsService} from '../../src/services/recommendations.service';
import {messagingService} from '../../src/services/messaging.service';
import {supportService} from '../../src/services/support.service';
import {moderationService} from '../../src/services/moderation.service';
import {forumService} from '../../src/services/forum.service';
import {announceInventoryChange} from '../../src/utils/inventoryUpdates';
import {ApiError} from '../../src/lib/apiClient';
import type {InterestPreferences} from '../../src/types/recommendations';
import {getVisualWelcomeStorageKey} from '../../src/utils/visualPreferences';

type Role='student'|'professor'|'admin'|'both';
let effectiveRole:Role|null=null,authLoads=0,tokenVersion=0;
let root:Root|undefined,role:Role='student',options:Record<string,boolean>={},listeners:Function[]=[];
const calls:{method:string;document?:unknown}[]=[];
const subject={id:'00000000-0000-4000-8000-000000070001',name:'Programación de prueba',category:'Informática'};
const id=(who:Role)=>'00000000-0000-4000-8000-'+({student:'000000070010',professor:'000000070011',admin:'000000070012',both:'000000070013'}[who]);
const serverRole=()=>{const value=effectiveRole||role;return options.revoked&&value==='professor'?'user':value==='student'?'user':value==='both'?'admin':value;};
const access=()=>({role:serverRole(),canManageCatalog:serverRole()==='admin',canReviewTutors:serverRole()==='professor',schemaReady:!options.schemaMissing,roleSource:options.centralized?'centralized':'legacy',canReviewIncidents:!!options.centralized&&serverRole()==='admin',...(options.restricted?{accountRestricted:true}:{})});
const user=()=>({id:id(role),email:role+'@isolated.example.test',user_metadata:{display_name:role==='professor'?'Profesora de prueba':role==='admin'?'Administración de prueba':'Cuenta de prueba'},app_metadata:{}});
let savedCareer='Ingeniería en Informática';
let savedInterests:InterestPreferences={revision:1,personalization_enabled:true,discoverable:false,interest:[],learn:[],teach:[]};
let preferenceFailureConsumed=false,preferenceLoadFailureConsumed=false,topicLoadFailureConsumed=false;
const interestTopics=Array.from({length:15},(_,index)=>({id:index===0?'programacion':index===1?'diseno':'tema-'+index,name:index===0?'Programación':index===1?'Diseño':'Tema académico '+index,category:'Área académica',aliases:[]}));
const profile=()=>({...user(),display_name:user().user_metadata.display_name,institution:options.emptyInstitution?'':'Duoc UC',career:savedCareer,accessibility_preferences:{themeMode:'light',visualOnboardingCompleted:true}});
const initialRequest=()=>({id:'00000000-0000-4000-8000-000000070020',tutor_id:id('student'),subject_id:subject.id,status:'under_review',practical_exercise_title:'Resolver el caso de prueba',practical_submission:'Solución sintética para validar la interfaz.',defense_notes:'Defensa sintética para validar la interfaz.',reviewer_feedback:null,reviewed_by:null,reviewed_at:null,assigned_validator_id:id(role),created_at:'2026-11-29T12:00:00Z',updated_at:'2026-11-30T12:00:00Z',subject,tutor:{id:id('student'),display_name:'Tutor de prueba'}});
let requests:any[]=[];
let restrictions:any[]=[],rules:any[]=[];
const initialProposal=()=>({id:'00000000-0000-4000-8000-000000070070',owner_id:id('student'),kind:'subjects',name:'Materia propuesta por un tutor',category:'Ciencias',aliases:[],reason:'Esta materia permite preparar mejores ejemplos y prácticas para la comunidad.',status:'pending',version:1,reviewer_feedback:null,reviewed_at:null,catalog_entry_id:null,created_at:'2026-11-30T12:00:00Z',updated_at:'2026-11-30T12:00:00Z',owner:{display_name:'Tutor de prueba'}});
let proposals:any[]=[];
let managedRole='user',claimed=false,resolvedCase=false,accountDeleted=false,subjectDeleted=false,roleConflictConsumed=false;
const caseId='00000000-0000-4000-8000-000000070080';
const incident=()=>({id:caseId,targetKind:'profile',category:'other',status:resolvedCase?'resolved':claimed?'under_review':'open',updatedAt:'2026-12-04T12:00:00Z',role:'reviewer',targetId:id('student'),description:'Antecedentes de prueba para comprobar el seguimiento administrativo.',sharedSummary:null,resolution:resolvedCase?'Se revisaron los antecedentes y se comunicó la decisión de prueba.':null,revision:1+(claimed?1:0)+(resolvedCase?1:0),createdAt:'2026-12-04T12:00:00Z',assignedToMe:claimed,assigned:claimed,canClaim:!claimed,canAppeal:false,appealUsed:false,events:[]});
const record=(method:string,document?:unknown)=>calls.push({method,document});
const error=()=>{throw Error('Servicio de prueba temporalmente no disponible.');};
const forumId=(n:number)=>'00000000-0000-4000-8000-'+String(90000+n).padStart(12,'0');
const initialForumPosts=()=>[
 {id:forumId(1),title:'Pregunta de programación de la comunidad',description:'¿Cómo podemos explicar una solución usando pasos y ejemplos verificables?',author:'Estudiante de prueba',authorInstitution:'Institución de prueba',authorId:id('student'),postType:'pregunta',category:'Programación',tags:['programación'],votesCount:0,repliesCount:0,isSolved:false,createdAt:'2026-12-04T12:00:00Z',updatedAt:'2026-12-04T12:00:00Z',timeAgo:'Reciente'},
 {id:forumId(2),title:'Desafío de algoritmos para la comunidad',description:'Diseña una solución que ordene las tareas y explica por qué funciona para diferentes entradas.',author:'Profesora de prueba',authorInstitution:'Institución de prueba',authorId:id('professor'),postType:'desafio',category:'Programación',subjectId:subject.id,tags:['algoritmos'],votesCount:0,repliesCount:0,isSolved:false,challengeDifficulty:'intermediate',challengeState:'open',challengeVersion:1,challengeResources:[{title:'Referencia pública',url:'https://example.org/referencia'}],createdAt:'2026-12-04T12:00:00Z',updatedAt:'2026-12-04T12:00:00Z',timeAgo:'Reciente'}
];
let forumPosts:any[]=[],forumReplies:any[]=[],nextForumPost=3;
Object.assign(forumService,{
 context:async()=>({ready:!options.forumMissing,canPublishChallenges:!options.forumMissing&&(role==='professor'||role==='student'&&!!options.challengePublisher),canParticipate:role!=='admin'&&role!=='both'&&!options.forumMissing&&!options.forumRestricted}),
 getPosts:async()=>{record('forum-posts');return [...forumPosts];},
 getPostById:async(postId:string)=>{record('forum-thread',{postId});const post=forumPosts.find(p=>p.id===postId);return post?{...post,replies:forumReplies.filter(r=>r.postId===postId)}:null;},
 getReplies:async(postId:string)=>forumReplies.filter(r=>r.postId===postId),
 createPost:async(document:any)=>{record('forum-create',document);const post={...initialForumPosts()[document.post_type==='desafio'?1:0],id:forumId(nextForumPost++),title:document.title,description:document.description,postType:document.post_type,authorId:id(role),author:user().user_metadata.display_name,category:document.category,tags:document.tags,subjectId:document.subject_id,challengeDifficulty:document.challenge_difficulty,challengeDeadline:document.challenge_deadline,challengeResources:document.challenge_resources||[]};forumPosts=[post,...forumPosts];return {success:true,post};},
 updatePost:async(postId:string,document:any)=>{record('forum-update',{postId,...document});if(options.forumSaveError)return {success:false,error:'No se pudo guardar la publicación. Inténtalo nuevamente.'};const current=forumPosts.find(p=>p.id===postId);if(!current||current.authorId!==id(role))return {success:false,error:'Solo el autor puede editar esta publicación.'};const post={...current,title:document.title,description:document.description,category:document.category,tags:document.tags,postType:document.post_type,subjectId:document.subject_id??current.subjectId,challengeDifficulty:document.challenge_difficulty??current.challengeDifficulty,challengeDeadline:document.challenge_deadline??current.challengeDeadline,challengeResources:document.challenge_resources??current.challengeResources};forumPosts=forumPosts.map(p=>p.id===postId?post:p);return {success:true,post};},
 deletePost:async(postId:string)=>{record('forum-delete',{postId});const post=forumPosts.find(p=>p.id===postId);if(!post||post.authorId!==id(role))return {success:false,error:'Solo el autor puede eliminar esta publicación.'};if(options.forumDeleteError)return {success:false,error:'No se pudo eliminar la publicación. Inténtalo nuevamente.'};if(post.postType==='desafio'&&post.repliesCount)return {success:false,error:'Conserva las propuestas de la comunidad.'};forumPosts=forumPosts.filter(p=>p.id!==postId);forumReplies=forumReplies.filter(r=>r.postId!==postId);return {success:true};},
 createReply:async(postId:string,content:string,extra:any={})=>{record('forum-reply',{postId,content,...extra});const reply={id:forumId(100+forumReplies.length),postId,authorId:id(role),authorName:user().user_metadata.display_name,authorInstitution:'Institución de prueba',content,replyKind:extra.reply_kind||'comment',parentReplyId:extra.parent_reply_id||null,reasoning:extra.reasoning||null,isAccepted:false,isFeatured:false,replyVersion:1,votesCount:0,createdAt:'2026-12-04T12:00:00Z'};forumReplies=[...forumReplies,reply];forumPosts=forumPosts.map(post=>post.id===postId?{...post,repliesCount:post.repliesCount+1}:post);return {success:true,reply};},
 upvotePost:async(postId:string)=>{const post=forumPosts.find(p=>p.id===postId);post.hasVoted=!post.hasVoted;post.votesCount+=post.hasVoted?1:-1;record('forum-vote',{postId});return {success:true,hasVoted:post.hasVoted,votesCount:post.votesCount};},
 challengeState:async(post:any,state:string,feedback:string)=>{record('challenge-state',{state,feedback});forumPosts=forumPosts.map(p=>p.id===post.id?{...p,challengeState:state,challengeFeedback:feedback,challengeVersion:p.challengeVersion+1,isSolved:state==='resolved'}:p);return {};},
 reviewSolution:async(reply:any,featured:boolean,feedback:string)=>{record('solution-review',{featured,feedback});forumReplies=forumReplies.map(r=>r.id===reply.id?{...r,isFeatured:featured,reviewFeedback:feedback,reviewedBy:id(role),reviewedAt:'2026-12-04T12:00:00Z',replyVersion:r.replyVersion+1}:r);return {};},
});
Object.assign(supabase.auth,{
  getSession:async()=>{authLoads++;return {data:{session:options.anonymous?null:{user:user(),access_token:'isolated-token-'+tokenVersion,expires_at:9999999999}},error:null};},
  onAuthStateChange:(listener:Function)=>{listeners.push(listener);return {data:{subscription:{unsubscribe:()=>{listeners=listeners.filter(item=>item!==listener);}}}};},
  signOut:async()=>{listeners.forEach(listener=>listener('SIGNED_OUT',null));return {error:null};},
});
Object.assign(adminService,{
  context:async()=>{record('context');if(options.contextError)return error();return access();},
  sessionAccess:async()=>{record('session-access');return {role:serverRole()};},
  overview:async()=>({users:21,professors:2,administrators:1,subjects:1,topics:22,pendingProposals:proposals.filter(item=>item.status==='pending').length,openReports:1,appeals:0,activeSuspensions:restrictions.length,expiringSuspensions:0,wordRules:rules.filter(item=>item.enabled).length,rolesReady:!!options.centralized}),
  users:async(search='',page=1,filterRole='all')=>{record('users',{search,page,role:filterRole});if(options.dataError)return error();return {items:(options.manyUsers?[...Array.from({length:14},(_,index)=>({...profile(),id:'00000000-0000-4000-8000-'+String(75000+index).padStart(12,'0'),display_name:'Cuenta de apoyo '+(index+1),email:'support'+index+'@isolated.example.test',role:'user',isProfessor:false,isAdmin:false,isTutor:false,restrictions:[]})),...(accountDeleted||search&&!('tutor de prueba student@isolated.example.test'.includes(search.toLowerCase()))?[]:[{...profile(),id:options.selfAccount?id(role):id('student'),display_name:'Tutor de prueba',email:'student@isolated.example.test',role:managedRole,isProfessor:managedRole==='professor',isTutor:true,verifiedSubjects:2,emailConfirmed:true,isAdmin:managedRole==='admin',restrictions}])]:(accountDeleted||search&&!('tutor de prueba student@isolated.example.test'.includes(search.toLowerCase()))?[]:[{...profile(),id:options.selfAccount?id(role):id('student'),display_name:'Tutor de prueba',email:'student@isolated.example.test',role:managedRole,isProfessor:managedRole==='professor',isTutor:true,verifiedSubjects:2,emailConfirmed:true,isAdmin:managedRole==='admin',restrictions}])),total:accountDeleted?0:search?1:21,page,pageSize:20,governanceReady:!options.governanceMissing};},
  lookupAccount:async(email:string)=>{record('lookup-account',{email});if(options.roleLookupMissing)throw Error('No encontramos una cuenta registrada con ese correo.');return {account:{...profile(),id:options.selfAccount?id(role):id('student'),display_name:'Tutor de prueba',email,role:managedRole,isProfessor:managedRole==='professor',isAdmin:managedRole==='admin',isTutor:true,verifiedSubjects:2,emailConfirmed:!options.unconfirmedAccount,restrictions},rolesReady:!options.roleAreasMissing,governanceReady:!options.governanceMissing};},
  history:async(query:any={})=>{record('admin-history',query);const items=options.emptyHistory?[]:[{id:'history-role',actor_id:id('admin'),action:'assign_role',entity_kind:'account_role',entity_id:id('student'),reason:'Identidad comprobada para acompañar académicamente a la comunidad.',created_at:'2026-12-13T12:00:00Z',actor:{name:'Administración de prueba',email:'admin@isolated.example.test'},target:{name:'Tutor de prueba',email:'student@isolated.example.test'},beforeRole:'user',afterRole:'professor'}];return {items:query.search&&!items[0]?.reason.includes(query.search)?[]:items,total:options.historyPages?21:items.length,page:query.page||1,pageSize:20};},
  forumContext:async()=>({ready:!options.forumModerationMissing}),
  removeForumContent:async(document:any)=>{record('remove-forum',document);if(options.forumRemovalConflict)throw Error('El contenido cambió. Actualiza la conversación y revisa de nuevo antes de retirarlo.');if(document.kind==='post'){forumPosts=forumPosts.filter(item=>item.id!==document.id);forumReplies=forumReplies.filter(item=>item.postId!==document.id);}else forumReplies=forumReplies.filter(item=>item.id!==document.id&&item.parentReplyId!==document.id);return {removed:true,id:document.id,kind:document.kind,parentPostId:document.kind==='post'?document.id:forumId(2),affectedReplies:0};},
  deletionContext:async()=>({ready:!options.deletionMissing}),
  deleteAccount:async(accountId:string,document:any)=>{record('delete-account',{accountId,...document});if(options.deletionConflict)throw Error('La cuenta cambió. Actualiza y revisa antes de eliminar.');accountDeleted=true;return {deleted:true,id:accountId};},
  deleteSubject:async(subjectId:string,document:any)=>{record('delete-subject',{subjectId,...document});if(options.subjectInUse)throw Error('Esta materia está en uso. Conserva las acreditaciones y el contenido asociados.');subjectDeleted=true;return {deleted:true,id:subjectId};},
  governance:async()=>({ready:!options.governanceMissing}),
  suspend:async(accountId:string,document:any)=>{record('suspend',{accountId,...document});if(options.banError)throw Error('No se pudo aplicar la suspensión. Inténtalo nuevamente.');const startsAt=new Date().toISOString();restrictions=[{id:'00000000-0000-4000-8000-000000070050',caseId:'00000000-0000-4000-8000-000000070051',reason:'Suspensión confirmada desde la gestión de usuarios.',startsAt,endsAt:document.days===0?null:new Date(Date.parse(startsAt)+document.days*86400000).toISOString(),canRevoke:true}];return {};},
  restore:async(restrictionId:string,document:any)=>{record('restore',{restrictionId,...document});restrictions=[];return {};},
  wordRules:async()=>({items:rules,total:rules.length,page:1,pageSize:20}),
  saveWordRule:async(document:any)=>{record('word-rule',document);const rule={...document,id:document.id||'00000000-0000-4000-8000-000000070060',version:(document.expected_version||0)+1,created_at:'2026-11-30T12:00:00Z',updated_at:'2026-11-30T12:00:00Z'};rules=[rule];return rule;},
  designate:async(document:unknown)=>{record('designate',document);return {};},
  assignRole:async(document:any)=>{record('assign-role',document);if(options.roleSaveDelayed)await new Promise(resolve=>setTimeout(resolve,400));if(options.unconfirmedAccount)throw Error('La cuenta debe tener su correo confirmado para cambiar de rol.');if(options.roleAreasMissing)throw Error('La gestión de roles está pendiente de habilitar.');if(options.roleConflict&&!roleConflictConsumed){roleConflictConsumed=true;managedRole='professor';throw Error('El rol cambió. Se actualizará la cuenta; vuelve a elegir el rol.');}managedRole=document.role;return {profile_id:id('student'),role:managedRole};},
  audit:async()=>[],
});
Object.assign(academicService,{
 context:async()=>({ready:!options.academicMissing}),
 catalog:async(kind:string)=>{record('academic-catalog',{kind});return {items:kind==='subjects'?(subjectDeleted?[]:[{...subject,catalog_version:1}]):[{id:'tema-de-prueba',name:'Tema de prueba',category:'Informática',aliases:[],catalog_version:1}],total:subjectDeleted?0:1,page:1,pageSize:20};},
 save:async(kind:string,document:unknown)=>{record('save-catalog',{kind,document});return {...subject,catalog_version:2};},
 contributionStatus:async()=>({ready:!options.academicMissing,canPropose:!!options.tutorVerified}),
 mine:async()=>proposals,
 submit:async(document:any)=>{record('propose-catalog',document);const saved={...initialProposal(),...document,status:'pending',version:(document.expected_version||0)+1};proposals=[saved];return saved;},
 proposals:async(status:string,page:number)=>{record('catalog-proposals',{status,page});const items=proposals.filter(item=>status==='all'||item.status===status);return {items,total:items.length,page,pageSize:20};},
 review:async(proposalId:string,version:number,decision:string,feedback:string)=>{record('review-proposal',{proposalId,version,decision,feedback});proposals=proposals.map(item=>({...item,status:decision,reviewer_feedback:feedback,version:version+1}));return proposals[0];},
 history:async()=>[],
});
Object.assign(verificationService,{
  getOwnDecisions:async()=>{record('own-decisions');return options.historyFixtures?[{...initialRequest(),id:'own-approved',status:'approved',reviewed_by:id(role),reviewer_feedback:'Dictamen propio aprobado.'},{...initialRequest(),id:'own-rejected',status:'rejected',reviewed_by:id(role),reviewer_feedback:'Dictamen propio rechazado.'},{...initialRequest(),id:'foreign-decision',status:'approved',reviewed_by:id('student'),reviewer_feedback:'Dictamen ajeno que no debe mostrarse.'}]:requests.filter(item=>['approved','rejected'].includes(item.status));},
  getVerificationRequestsForValidator:async()=>{record('academic-requests');if(options.dataError)return error();return requests;},
  getInclusiveAccreditationsForValidator:async()=>[],
  getMyVerificationRequests:async()=>[],
  inclusiveStatus:async()=>({schemaReady:false,hasReviewer:false}),
  getMyInclusiveAccreditation:async()=>null,
  assignPracticalExercise:async(requestId:string,title:string)=>{record('assign-exercise',{requestId,title});requests=requests.map(item=>({...item,practical_exercise_title:title}));return requests[0];},
  reviewVerificationRequest:async(requestId:string,document:any)=>{record('review',{requestId,document});requests=requests.map(item=>({...item,status:document.status,reviewer_feedback:document.reviewer_feedback,reviewed_at:'2026-11-30T13:00:00Z',reviewed_by:id(role),reviewer:profile()}));return requests[0];},
});
Object.assign(profileService,{getMyProfile:async()=>profile(),getSubjects:async()=>[subject],updateMyProfile:async(document:any)=>{record('save-profile',document);if(options.profileSaveError)throw Error('No se pudo guardar la carrera.');savedCareer=document.career??savedCareer;return profile();},getOfferedSubjects:async()=>options.tutorVerified?[{id:subject.id,profile_id:id('student'),subject_id:subject.id,subject,is_verified:true,level:'basic'}]:[],getNeededSubjects:async()=>[]});
Object.assign(projectService,{getMyProjects:async()=>[]});
const note=()=>({id:'00000000-0000-4000-8000-000000070110',authorId:id(role),authorName:'Profesor de prueba',authorInstitution:'Duoc UC',subjectId:subject.id,subjectName:subject.name,career:'Ingeniería en Informática',category:'Apunte de Clase',folder:'General',title:'Apunte docente de prueba',summary:'Una explicación para la comunidad.',contentHtml:'<p>Contenido académico de prueba.</p>',contentMarkdown:'Contenido académico de prueba.',contentJson:{},sourceType:'editor',fileUrl:null,fileName:null,fileMime:null,fileSize:0,fileExtension:null,tags:[],visibility:'public',isDraft:false,downloadsCount:0,version:1,createdAt:'2026-12-12T12:00:00Z',updatedAt:'2026-12-12T12:00:00Z'});
Object.assign(notesService,{getNotes:async()=>options.filledNotes?[note()]:[],getMyNotes:async()=>options.filledNotes?[note()]:[],createNote:async(document:any)=>{record('create-note',document);return {...note(),title:document.title};},updateNote:async(_id:string,document:any)=>{record('update-note',document);return {...note(),title:document.title};},deleteNote:async(noteId:string)=>{record('delete-note',{noteId});return {success:true};}});
Object.assign(tutoringService,{getTutorStats:async()=>null,getUserBadges:async()=>[],getReputation:async()=>({status:'activation_required'})});
Object.assign(tutoringService,{getMySessionsAsStudent:async()=>[],getMySessionsAsTutor:async()=>[],getAvailableTutors:async()=>[{profile:{id:id('student'),display_name:'Tutor de prueba',institution:'Duoc UC',available_for_tutoring:true},offeredSubjects:[{subject_id:subject.id,subject,is_verified:true,level:'basic'}],badges:[],statistics:null}]});
const workshop=()=>({id:'00000000-0000-4000-8000-000000070120',room_id:'ia-isolated-workshop',tutor_id:id('student'),tutor:{id:id('student'),display_name:'Tutor de prueba'},title:'Taller académico de prueba',subject_id:subject.id,subject,status:'scheduled',scheduled_at:'2026-12-20T15:00:00Z',duration_minutes:60,max_students:2,enrollments_count:2,is_enrolled:false,created_at:'2026-12-12T12:00:00Z',updated_at:'2026-12-12T12:00:00Z'});
Object.assign(workshopService,{professorContext:async()=>({ready:!options.roleAreasMissing}),getUpcomingWorkshops:async()=>[workshop()],getProfessorWorkshopById:async(workshopId:string)=>{record('professor-room',{workshopId});if(options.roleAreasMissing||workshopId!==workshop().id)throw Error('Solo puedes entrar como profesor a un taller autorizado.');return {...workshop(),professor_observer:true};}});
Object.assign(tutoringService,{getSessionById:async()=>{record('private-session-request');throw Error('Sesión privada no disponible.');},getRoomSignals:async()=>[],setRoomSignal:async()=>({})});
Object.assign(learningSpaceService,{getOverview:async()=>({paths:[],tasks:[],assessments:[],config:{}})});
Object.assign(recommendationsService,{
 getTopics:async()=>{record('interest-topics');if(options.topicLoadError&&!topicLoadFailureConsumed){topicLoadFailureConsumed=true;throw Error('No se pudo cargar el catálogo.');}return interestTopics;},
 getPreferences:async()=>{record('interest-preferences');if(options.preferencesDelayed)await new Promise(resolve=>setTimeout(resolve,500));if(options.preferenceLoadError&&!preferenceLoadFailureConsumed){preferenceLoadFailureConsumed=true;throw Error('No se pudieron cargar los intereses.');}return structuredClone(savedInterests);},
 savePreferences:async(document:InterestPreferences)=>{
  record('save-interests',structuredClone(document));
  if(options.preferenceConflict)throw new ApiError('Tus intereses cambiaron en otra ventana.',409);
  if(options.preferenceSaveError&&!preferenceFailureConsumed){preferenceFailureConsumed=true;throw Error('No pudimos guardar tus intereses. Tu selección sigue aquí.');}
  savedInterests={...structuredClone(document),revision:document.revision+1};announceInventoryChange('/recommendations/preferences');return structuredClone(savedInterests);
 },
 getFeed:async()=>{record('recommendation-feed');return {mode:savedInterests.interest.length?'personalized':'starter',items:savedInterests.interest.length?[{id:'synthetic-interest-note',kind:'note',title:'Introducción a programación',summary:'Contenido sintético relacionado con el tema elegido.',href:'/notes',reason:'Coincide con tus intereses',topics:['programacion']}]:[],personalizationEnabled:true,hiddenCount:0};},
 getCommunity:async()=>({preferences:{institutionId:'ies_111',campusId:null,scope:'all',modality:'any'},activationRequired:false}),
 saveCommunity:async(preferences:any)=>{record('community-save',preferences);return {preferences,activationRequired:false};},
});
let chatHidden=false,chatMessages:any[]=[];
const chatId='00000000-0000-4000-8000-000000078001';
const chat=()=>({id:chatId,context_type:'general',context_id:null,context_label:'Conversación académica',last_message_at:'2026-12-15T10:00:00Z',last_message_preview:chatMessages.at(-1)?.body||'',unread_count:0,can_delete:!options.chatFeatureMissing,other_participant:{id:id('professor'),display_name:'Tutor de pruebas',institution:'Duoc UC'},created_at:'2026-12-15T10:00:00Z',updated_at:'2026-12-15T10:00:00Z'});
Object.assign(messagingService,{
 getUnreadCount:async()=>({unreadCount:0}),
 listConversations:async()=>options.messageFixtures&&!chatHidden?[chat()]:[],
 getMessages:async()=>structuredClone(chatMessages),
 markAsRead:async()=>({updated:0}),
 subscribeToConversation:()=>()=>{},
 deleteConversation:async(conversationId:string)=>{record('delete-chat',{conversationId});if(options.chatDeleteError)throw Error('No pudimos eliminar el chat. Inténtalo nuevamente.');chatHidden=true;return {deleted:true,id:conversationId};},
 unsendMessage:async(conversationId:string,messageId:string)=>{record('unsend-message',{conversationId,messageId});if(options.chatUnsendError)throw Error('No pudimos anular el mensaje. Inténtalo nuevamente.');const message=chatMessages.find(m=>m.id===messageId);if(message?.sender_id!==id(role))throw Error('Solo puedes anular tus propios mensajes.');chatMessages=chatMessages.filter(m=>m.id!==messageId);return {deleted:true,id:messageId};},
});
Object.assign(supportService,{inbox:async()=>({unreadCount:0,items:[],canReview:!!options.centralized,limit:100}),list:async()=>({canReview:!!options.centralized,items:[incident()]}),detail:async()=>incident(),act:async(_id:string,action:string)=>{record('incident-action',{action});if(action==='claim')claimed=true;if(action==='resolve')resolvedCase=true;return incident();}});
Object.assign(moderationService,{context:async()=>({canSanction:true,canSuspendAccounts:true,hasMeasure:false,needsMeasureAppeal:false,finding:null,relatedFindings:[],subjects:[],measures:[]})});
Object.assign(moderationService,{summary:async()=>({enabled:true,account:Boolean(options.restricted),tutoring:false,community:false}),mine:async()=>({summary:{enabled:true,account:Boolean(options.restricted),tutoring:false,community:false},strikes:0,windowDays:90,items:[]})});

// Any unexpected service call fails locally instead of reaching real user data.
const originalFetch=window.fetch.bind(window);
window.fetch=(input,init)=>{const url=new URL(typeof input==='string'?input:input instanceof URL?input.href:input.url,location.href);if(url.origin!==location.origin||url.pathname.startsWith('/api/'))return Promise.reject(Error('Remote access blocked in isolated browser fixture'));return originalFetch(input,init);};
(window as any).__workspaces={
  calls,
  mount(nextRole:Role,path:string,nextOptions:Record<string,boolean>={}){
    root?.unmount();role=nextRole;effectiveRole=null;authLoads=0;tokenVersion=0;options=nextOptions;requests=[initialRequest()];restrictions=[];rules=[];proposals=[initialProposal()];managedRole='user';claimed=false;resolvedCase=false;accountDeleted=false;subjectDeleted=false;roleConflictConsumed=false;calls.length=0;
    chatHidden=false;chatMessages=[{id:'00000000-0000-4000-8000-000000078010',conversation_id:chatId,sender_id:id(role),body:'Mensaje mío para anular',read_at:null,created_at:'2026-12-15T10:00:00Z'},{id:'00000000-0000-4000-8000-000000078011',conversation_id:chatId,sender_id:id('professor'),body:'Respuesta del tutor que se conserva',read_at:null,created_at:'2026-12-15T10:01:00Z'}];
    savedCareer=options.emptyCareer?'':'Ingeniería en Informática';preferenceFailureConsumed=false;preferenceLoadFailureConsumed=false;topicLoadFailureConsumed=false;
    savedInterests={revision:options.welcomeNeeded?0:1,personalization_enabled:!options.personalizationDisabled,discoverable:false,interest:options.existingInterest?['programacion']:[],learn:options.existingLearn?['diseno']:[],teach:[]};
    if(!options.keepWelcomeDismissal)sessionStorage.removeItem('ia_interest_welcome_later:'+id(role));
    if(!options.keepForumData){forumPosts=initialForumPosts();forumReplies=[];nextForumPost=3;}
    if(!options.keepPreference)sessionStorage.removeItem(`interaula:workspace:${id(role)}`);
    localStorage.setItem(getVisualWelcomeStorageKey(id(role)),'true');
    history.replaceState({},'',path);root=createRoot(document.getElementById('root')!);root.render(<App/>);
  },
  identity(){return {id:user().id,authLoads};},
  setSessionRole(nextRole:Role){effectiveRole=nextRole;},
  refreshSession(){tokenVersion++;listeners.forEach(listener=>listener('TOKEN_REFRESHED',{user:user(),access_token:'isolated-token-'+tokenVersion,expires_at:9999999999}));},
  revoke(){options.revoked=true;window.dispatchEvent(new Event('focus'));},
};
