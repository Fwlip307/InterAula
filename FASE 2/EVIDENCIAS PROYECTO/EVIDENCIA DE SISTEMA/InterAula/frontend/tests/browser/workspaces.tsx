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
import {learningSpaceService} from '../../src/services/learningSpace.service';
import {recommendationsService} from '../../src/services/recommendations.service';
import {messagingService} from '../../src/services/messaging.service';
import {supportService} from '../../src/services/support.service';
import {moderationService} from '../../src/services/moderation.service';
import {getVisualWelcomeStorageKey} from '../../src/utils/visualPreferences';

type Role='student'|'professor'|'admin'|'both';
let root:Root|undefined,role:Role='student',options:Record<string,boolean>={},listeners:Function[]=[];
const calls:{method:string;document?:unknown}[]=[];
const subject={id:'00000000-0000-4000-8000-000000070001',name:'Programación de prueba',category:'Informática'};
const id=(who:Role)=>'00000000-0000-4000-8000-'+({student:'000000070010',professor:'000000070011',admin:'000000070012',both:'000000070013'}[who]);
const access=()=>({canManageCatalog:role==='admin'||role==='both',canReviewTutors:(role==='professor'||role==='both')&&!options.revoked,schemaReady:!options.schemaMissing,...(options.restricted?{accountRestricted:true}:{})});
const user=()=>({id:id(role),email:role+'@isolated.example.test',user_metadata:{display_name:role==='professor'?'Profesora de prueba':role==='admin'?'Administración de prueba':'Cuenta de prueba'},app_metadata:{}});
const profile=()=>({...user(),display_name:user().user_metadata.display_name,institution:'Institución de prueba',career:'Informática',accessibility_preferences:{themeMode:'light',visualOnboardingCompleted:true}});
const initialRequest=()=>({id:'00000000-0000-4000-8000-000000070020',tutor_id:id('student'),subject_id:subject.id,status:'under_review',practical_exercise_title:'Resolver el caso de prueba',practical_submission:'Solución sintética para validar la interfaz.',defense_notes:'Defensa sintética para validar la interfaz.',reviewer_feedback:null,reviewed_by:null,reviewed_at:null,assigned_validator_id:id(role),created_at:'2026-11-29T12:00:00Z',updated_at:'2026-11-30T12:00:00Z',subject,tutor:{id:id('student'),display_name:'Tutor de prueba'}});
let requests:any[]=[];
let restrictions:any[]=[],rules:any[]=[];
const initialProposal=()=>({id:'00000000-0000-4000-8000-000000070070',owner_id:id('student'),kind:'subjects',name:'Materia propuesta por un tutor',category:'Ciencias',aliases:[],reason:'Esta materia permite preparar mejores ejemplos y prácticas para la comunidad.',status:'pending',version:1,reviewer_feedback:null,reviewed_at:null,catalog_entry_id:null,created_at:'2026-11-30T12:00:00Z',updated_at:'2026-11-30T12:00:00Z',owner:{display_name:'Tutor de prueba'}});
let proposals:any[]=[];
const record=(method:string,document?:unknown)=>calls.push({method,document});
const error=()=>{throw Error('Servicio de prueba temporalmente no disponible.');};
Object.assign(supabase.auth,{
  getSession:async()=>({data:{session:{user:user(),access_token:'isolated-token',expires_at:9999999999}},error:null}),
  onAuthStateChange:(listener:Function)=>{listeners.push(listener);return {data:{subscription:{unsubscribe:()=>{listeners=listeners.filter(item=>item!==listener);}}}};},
  signOut:async()=>{listeners.forEach(listener=>listener('SIGNED_OUT',null));return {error:null};},
});
Object.assign(adminService,{
  context:async()=>{record('context');if(options.contextError)return error();return access();},
  overview:async()=>({users:21,professors:2,subjects:1,topics:22,verifiedOffers:3,pendingRequests:1}),
  users:async(search='',page=1)=>{record('users',{search,page});if(options.dataError)return error();return {items:search&&!('tutor de prueba student@isolated.example.test'.includes(search.toLowerCase()))?[]:[{...profile(),id:id('student'),display_name:'Tutor de prueba',email:'student@isolated.example.test',isProfessor:false,isTutor:true,isAdmin:false,restrictions}],total:search?1:21,page,pageSize:20,governanceReady:!options.governanceMissing};},
  governance:async()=>({ready:!options.governanceMissing}),
  suspend:async(accountId:string,document:any)=>{record('suspend',{accountId,...document});restrictions=[{id:'00000000-0000-4000-8000-000000070050',caseId:'00000000-0000-4000-8000-000000070051',reason:document.reason,startsAt:'2026-11-30T12:00:00Z',endsAt:null,canRevoke:true}];return {};},
  restore:async(restrictionId:string,document:any)=>{record('restore',{restrictionId,...document});restrictions=[];return {};},
  wordRules:async()=>({items:rules,total:rules.length,page:1,pageSize:20}),
  saveWordRule:async(document:any)=>{record('word-rule',document);const rule={...document,id:document.id||'00000000-0000-4000-8000-000000070060',version:(document.expected_version||0)+1,created_at:'2026-11-30T12:00:00Z',updated_at:'2026-11-30T12:00:00Z'};rules=[rule];return rule;},
  designate:async(document:unknown)=>{record('designate',document);return {};},
  audit:async()=>[],
});
Object.assign(academicService,{
 context:async()=>({ready:!options.academicMissing}),
 catalog:async(kind:string)=>{record('academic-catalog',{kind});return {items:kind==='subjects'?[{...subject,catalog_version:1}]:[{id:'tema-de-prueba',name:'Tema de prueba',category:'Informática',aliases:[],catalog_version:1}],total:1,page:1,pageSize:20};},
 save:async(kind:string,document:unknown)=>{record('save-catalog',{kind,document});return {...subject,catalog_version:2};},
 contributionStatus:async()=>({ready:!options.academicMissing,canPropose:!!options.tutorVerified}),
 mine:async()=>proposals,
 submit:async(document:any)=>{record('propose-catalog',document);const saved={...initialProposal(),...document,status:'pending',version:(document.expected_version||0)+1};proposals=[saved];return saved;},
 proposals:async(status:string,page:number)=>{record('catalog-proposals',{status,page});const items=proposals.filter(item=>status==='all'||item.status===status);return {items,total:items.length,page,pageSize:20};},
 review:async(proposalId:string,version:number,decision:string,feedback:string)=>{record('review-proposal',{proposalId,version,decision,feedback});proposals=proposals.map(item=>({...item,status:decision,reviewer_feedback:feedback,version:version+1}));return proposals[0];},
 history:async()=>[],
});
Object.assign(verificationService,{
  getVerificationRequestsForValidator:async()=>{record('academic-requests');if(options.dataError)return error();return requests;},
  getInclusiveAccreditationsForValidator:async()=>[],
  getMyVerificationRequests:async()=>[],
  inclusiveStatus:async()=>({schemaReady:false,hasReviewer:false}),
  getMyInclusiveAccreditation:async()=>null,
  assignPracticalExercise:async(requestId:string,title:string)=>{record('assign-exercise',{requestId,title});requests=requests.map(item=>({...item,practical_exercise_title:title}));return requests[0];},
  reviewVerificationRequest:async(requestId:string,document:any)=>{record('review',{requestId,document});requests=requests.map(item=>({...item,status:document.status,reviewer_feedback:document.reviewer_feedback,reviewed_at:'2026-11-30T13:00:00Z',reviewed_by:id(role),reviewer:profile()}));return requests[0];},
});
Object.assign(profileService,{getMyProfile:async()=>profile(),getSubjects:async()=>[subject],updateMyProfile:async()=>profile(),getOfferedSubjects:async()=>options.tutorVerified?[{id:subject.id,profile_id:id('student'),subject_id:subject.id,subject,is_verified:true,level:'basic'}]:[],getNeededSubjects:async()=>[]});
Object.assign(projectService,{getMyProjects:async()=>[]});
Object.assign(notesService,{getMyNotes:async()=>[]});
Object.assign(tutoringService,{getTutorStats:async()=>null,getUserBadges:async()=>[],getReputation:async()=>({status:'activation_required'})});
Object.assign(tutoringService,{getMySessionsAsStudent:async()=>[],getMySessionsAsTutor:async()=>[],getAvailableTutors:async()=>[{profile:{id:id('student'),display_name:'Tutor de prueba',institution:'Institución de prueba'},offeredSubjects:[{subject_id:subject.id,subject,is_verified:true,level:'basic'}],badges:[],statistics:null}]});
Object.assign(learningSpaceService,{getOverview:async()=>({paths:[],tasks:[],assessments:[],config:{}})});
Object.assign(recommendationsService,{getFeed:async()=>({mode:'starter',items:[],personalizationEnabled:false,hiddenCount:0})});
Object.assign(messagingService,{getUnreadCount:async()=>({unreadCount:0})});
Object.assign(supportService,{inbox:async()=>({unreadCount:0,items:[]})});
Object.assign(moderationService,{summary:async()=>({enabled:true,account:Boolean(options.restricted),tutoring:false,community:false}),mine:async()=>({summary:{enabled:true,account:Boolean(options.restricted),tutoring:false,community:false},strikes:0,windowDays:90,items:[]})});

// Any unexpected service call fails locally instead of reaching real user data.
const originalFetch=window.fetch.bind(window);
window.fetch=(input,init)=>{const url=new URL(typeof input==='string'?input:input instanceof URL?input.href:input.url,location.href);if(url.origin!==location.origin||url.pathname.startsWith('/api/'))return Promise.reject(Error('Remote access blocked in isolated browser fixture'));return originalFetch(input,init);};
(window as any).__workspaces={
  calls,
  mount(nextRole:Role,path:string,nextOptions:Record<string,boolean>={}){
    root?.unmount();role=nextRole;options=nextOptions;requests=[initialRequest()];restrictions=[];rules=[];proposals=[initialProposal()];calls.length=0;
    if(!options.keepPreference)sessionStorage.removeItem(`interaula:workspace:${id(role)}`);
    localStorage.setItem(getVisualWelcomeStorageKey(id(role)),'true');
    history.replaceState({},'',path);root=createRoot(document.getElementById('root')!);root.render(<App/>);
  },
  revoke(){options.revoked=true;window.dispatchEvent(new Event('focus'));},
};
