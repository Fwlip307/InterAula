import crypto from 'node:crypto';

export const MODULE_QA_SET='qa-modulos-3m-20261215';
export const MODULE_QA_SUBJECTS=[
 {key:'calculo',id:'9e51922d-0647-47b4-867c-9bc16930113b',name:'CÁLCULO DIFERENCIAL',topic:'mathematics',units:['Funciones y dominio','Límites por sustitución','Derivadas de potencias'],example:'Para f(x)=x², f(3)=9 y f′(x)=2x. El límite de x² cuando x tiende a 2 es 4.',practice:'Calcula f(2), el límite cuando x tiende a 3 y la derivada de f(x)=x³.'},
 {key:'algoritmos',id:'02878370-38d8-4053-8f5a-6c47b6dddbe4',name:'Programación de Algoritmos',topic:'algorithms',units:['Variables y tipos','Condiciones y casos borde','Ciclos y acumuladores'],example:'Un promedio suma valores y divide por la cantidad. Antes de dividir, comprueba que la lista no esté vacía.',practice:'Escribe un algoritmo de promedio, prueba [4,6], [7] y una lista vacía y explica cada salida.'},
 {key:'datos',id:'6a0954ce-27df-4763-be59-a38338490768',name:'Programación de Base de Datos',topic:'databases',units:['SELECT y filtros','JOIN y relaciones','Transacciones e integridad'],example:'SELECT nombre FROM estudiantes WHERE activo = true; filtra estudiantes activos. Un JOIN relaciona tablas por sus claves.',practice:'Diseña estudiantes y cursos, escribe un JOIN y explica cómo una transacción conserva la integridad.'},
] as const;
export function moduleQaId(label:string):string{
 const bytes=crypto.createHash('sha256').update(MODULE_QA_SET+':'+label).digest().subarray(0,16);bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
 const hex=bytes.toString('hex');return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-');
}
export type QaAccounts={tutor:string;alumno1:string;alumno2:string;profesor:string};
export interface QaRecord{table:string;key:Record<string,string>;row:Record<string,any>}
export function buildModuleQa(accounts:QaAccounts,administrator:string,baseTime:string){
 const records:QaRecord[]=[],files:{bucket:string;path:string;owner:string;noteId?:string;label:string}[]=[];
 const stamp=new Date(baseTime),at=(minutes:number)=>new Date(stamp.getTime()+minutes*60000).toISOString(),tag=MODULE_QA_SET;
 const learners=[accounts.alumno1,accounts.alumno2,accounts.tutor],memberNames=new Map([[accounts.alumno1,'Alumna de pruebas'],[accounts.alumno2,'Alumno de pruebas'],[accounts.tutor,'Tutor de pruebas'],[accounts.profesor,'Profesor de pruebas']]);
 const add=(table:string,row:Record<string,any>,key:Record<string,string>={id:row.id})=>records.push({table,key,row});
 const workflows:{kind:string;[key:string]:any}[]=[];
 for(const [subjectIndex,subject]of MODULE_QA_SUBJECTS.entries()){
  const prefix='[PRUEBA '+subject.key.toUpperCase()+']';
  for(const profile of [accounts.tutor,accounts.alumno2]){
   add('profile_offered_subjects',{profile_id:profile,subject_id:subject.id,level:'basic',is_verified:false},{profile_id:profile,subject_id:subject.id});
   workflows.push({kind:'accreditation',key:subject.key,profile,subjectId:subject.id,approve:profile===accounts.tutor});
  }
  add('profile_needed_subjects',{profile_id:accounts.alumno1,subject_id:subject.id},{profile_id:accounts.alumno1,subject_id:subject.id});
  for(let index=0;index<3;index++){
   const label=subject.key+':'+index,unit=subject.units[index],owner=learners[index],noteId=moduleQaId('note:'+label);
   const noteOwner=[accounts.profesor,accounts.tutor,accounts.alumno1][index];
   const path=noteOwner+'/'+tag+'/'+noteId+'/guia.pdf';
   add('academic_notes',{id:noteId,author_id:noteOwner,subject_id:subject.id,subject_name:subject.name,career:'Ingeniería en Informática',title:prefix+' '+['Resumen','Ejercicio guiado','Guía descargable'][index]+': '+unit,summary:'Material simulado para recorrer InterAula. '+subject.example,content_html:'<p><strong>Ejemplo de prueba autorizado; no representa una actividad académica real.</strong></p><h2>'+unit+'</h2><p>'+subject.example+'</p><h3>Practica y explica</h3><p>'+subject.practice+'</p>',category:'Apunte de Clase',folder:'Pruebas: '+subject.name,tags:[tag,subject.topic],source_type:index===2?'upload':'editor',visibility:'public',is_draft:false,...(index===2?{file_url:'storage://academic-notes/'+path,file_name:'guia-'+subject.key+'.pdf',file_mime:'application/pdf',file_extension:'.pdf',file_size:0}:{})});
   if(index===2)files.push({bucket:'academic-notes',path,owner:noteOwner,noteId,label:prefix+' '+unit+' - '+subject.example});
   const postId=moduleQaId('post:'+label),postType=['pregunta','discusion','desafio'][index],postOwner=[accounts.alumno1,accounts.alumno2,accounts.profesor][index];
   add('forum_posts',{id:postId,author_id:postOwner,subject_id:subject.id,post_type:postType,title:prefix+' '+['¿Cómo aplicar este concepto?','Comparemos dos propuestas','Desafío académico'][index]+': '+unit,description:'Contenido simulado para probar preguntas, debates y desafíos. '+subject.example+' '+subject.practice,category:'Tecnología y ciencias',tags:[tag,subject.topic],...(index===2?{challenge_state:'open',challenge_difficulty:subjectIndex===0?'basic':subjectIndex===1?'intermediate':'advanced',challenge_deadline:at(60*24*20),challenge_resources:[]}:{})});
   const replyOwners=index===2?[accounts.alumno1,accounts.alumno2,accounts.profesor]:index===0?[accounts.tutor,accounts.alumno2,accounts.profesor]:[accounts.alumno1,accounts.tutor,accounts.profesor];
   for(let reply=0;reply<3;reply++){
    const replyId=moduleQaId('reply:'+label+':'+reply),solution=index===2&&reply<2;
    add('forum_replies',{id:replyId,post_id:postId,author_id:replyOwners[reply],reply_kind:solution?'solution':'comment',content:prefix+' '+(solution?'Propuesta simulada: ':'Aporte de prueba: ')+subject.example+' Comprueba el resultado con un ejemplo y un caso borde.',...(solution?{reasoning:'Resolución simulada. Identifico los datos de entrada, aplico la regla del tema, compruebo el resultado y comparo con un caso sencillo antes de generalizar.'}:{}),...(index===2&&reply===2?{parent_reply_id:moduleQaId('reply:'+label+':0')}:{})});
   }
   workflows.push({kind:'forum',postId,owner:postOwner,replyId:moduleQaId('reply:'+label+':0'),type:postType,subjectIndex});
   const projectId=moduleQaId('project:'+label);
   add('projects',{id:projectId,owner_id:owner,title:prefix+' Proyecto '+(index+1)+': '+unit,short_description:'Proyecto colaborativo simulado de '+subject.name+'.',description:'Ejemplo autorizado para probar equipos, postulaciones y entregables. '+subject.practice,problem_statement:'Se necesita explicar y comprobar el procedimiento con ejemplos reproducibles.',objectives:'Crear una propuesta breve, validarla en equipo y documentar los casos de prueba.',category:'Tecnología y ciencias',career:'Ingeniería en Informática',technologies:subject.key==='datos'?['SQL','PostgreSQL']:subject.key==='algoritmos'?['Python']:['Matemáticas','Python'],tags:[tag,subject.topic],status:['open','recruiting','in_progress'][index],visibility:'public',modality:'online',max_members:3,compensation_type:'unpaid_academic',milestones:subject.units.map((title,step)=>({id:moduleQaId('milestone:'+label+':'+step),title,description:'Hito simulado de validación del aprendizaje.',completed:step<index,due_date:at((14+step)*1440).slice(0,10)}))});
   add('project_members',{id:moduleQaId('owner:'+label),project_id:projectId,profile_id:owner,member_role:'owner',role_name:'Creador'},{project_id:projectId,profile_id:owner});
   for(let position=0;position<3;position++)add('project_positions',{id:moduleQaId('position:'+label+':'+position),project_id:projectId,title:['Análisis y pruebas','Implementación','Documentación'][position],description:'Rol de prueba para aprender y colaborar, sin oferta laboral real.',skills_required:[subject.topic],slots:1,level_required:'beginner',status:'open'});
   const peers=learners.filter(id=>id!==owner);
   for(const [application,applicant]of peers.entries()){
    add('project_applications',{id:moduleQaId('application:'+label+':'+application),project_id:projectId,position_id:moduleQaId('position:'+label+':'+application),applicant_id:applicant,message:prefix+' Postulación simulada: quiero aportar un ejemplo verificable y documentar el proceso.',relevant_skills:[subject.topic],accepted_agreements:true,accepted_agreements_at:at(-30),availability_notes:'Dos horas semanales para esta prueba.',status:'pending'});
    if(index>0)workflows.push({kind:'application',projectId,owner,applicationId:moduleQaId('application:'+label+':'+application),status:application===0?'accepted':index===2?'rejected':'pending'});
   }
   for(let deliverable=0;deliverable<3;deliverable++)add('project_deliverables',{id:moduleQaId('deliverable:'+label+':'+deliverable),project_id:projectId,title:prefix+' '+['Diseño inicial','Ejemplo reproducible','Conclusiones y pruebas'][deliverable],description:subject.practice,expected_format:'Documento breve o código comentado',created_by:owner,assignee_id:owner,status:['pending','in_progress','review'][deliverable],comments:[],due_date:at((10+deliverable)*1440).slice(0,10)});
   workflows.push({kind:'deliverable',projectId,owner,id:moduleQaId('deliverable:'+label+':0')});
   const pathId=moduleQaId('path:'+label);
   add('learning_paths',{id:pathId,user_id:owner,subject_id:subject.id,subject_name:subject.name,title:prefix+' Ruta '+(index+1)+': '+unit,goal:'Ruta simulada para explicar y practicar '+unit+'.',pace:['paso_a_paso','constante','intensivo'][index],preferred_mode:['paso_a_paso','ejemplos','visual'][index],status:'active'});
   for(let stage=0;stage<3;stage++)add('learning_path_stages',{id:moduleQaId('stage:'+label+':'+stage),path_id:pathId,order_index:stage,title:subject.units[stage],description:subject.example,content_topic:subject.units[stage],practice_prompt:subject.practice,completed:stage<index,completed_at:stage<index?at(-120):null});
   const taskId=moduleQaId('task:'+label);
   add('study_tasks',{id:taskId,user_id:owner,subject_name:subject.name,title:prefix+' Practicar '+unit,status:['pending','in_progress','completed'][index],priority:['alta','media','baja'][index],study_interval_minutes:20,break_minutes:5,subtasks:subject.units.map((title,step)=>({id:moduleQaId('subtask:'+label+':'+step),title,completed:index===2||index===1&&step===0}))});
   add('quick_ideas',{id:moduleQaId('idea:'+label),user_id:owner,context_type:'learning_space',context_id:pathId,content:prefix+' Duda de prueba: ¿cómo comprobar '+unit.toLowerCase()+' con un caso sencillo?',resolved:index===2,converted_task_id:index===2?taskId:null});
   workflows.push({kind:'assessment',owner,subject:subject.name,topic:prefix+' '+unit,score:[1,2,3][index],total:3});
   const student=index===1?accounts.alumno2:accounts.alumno1,sessionId=moduleQaId('session:'+label),scheduled=index===2?at((15+subjectIndex)*1440):index===1?at(subjectIndex*60+20):at((5+subjectIndex)*1440);
   add('tutoring_sessions',{id:sessionId,tutor_id:accounts.tutor,student_id:student,subject_id:subject.id,scheduled_at:scheduled,duration_minutes:45,modality:'online',status:'pending',room_id:'ia-'+tag+'-'+subject.key+'-'+index,notes:prefix+' Tutoría simulada para probar solicitud, aceptación y cierre. Tema: '+unit+'.',agenda_preview:{what_we_will_see:unit,step_by_step:'Revisar una idea, resolver un ejemplo y comprobarlo juntos.',how_it_ends:'Explicar lo aprendido y acordar un próximo paso.'},camera_policy:'optional',participation_mode:'chat_first',anticipated_materials:['Apunte de prueba: '+unit]});
   if(index===1)workflows.push({kind:'acceptSession',id:sessionId});
   if(index===2)workflows.push({kind:'cancelSession',id:sessionId,student,subject:subject.name});
   const workshopId=moduleQaId('workshop:'+label),active=subjectIndex===0&&index===0;
   add('tutoring_workshops',{id:workshopId,tutor_id:accounts.tutor,subject_id:subject.id,title:prefix+' Taller '+(index+1)+': '+unit,description:'Actividad simulada para probar inscripción, cupos y aula compartida. '+subject.practice,scheduled_at:at((8+subjectIndex+index)*1440+120),duration_minutes:45,max_students:index===1?2:3,room_id:'ia-'+tag+'-taller-'+subject.key+'-'+index,status:'scheduled',camera_policy:'optional',participation_mode:'mixed',modality:'online',anticipated_materials:['Guía de prueba: '+unit]});
   for(const [studentIndex,studentId]of [accounts.alumno1,accounts.alumno2].entries())if(index>0||studentIndex===0)add('workshop_enrollments',{id:moduleQaId('enrollment:'+label+':'+studentIndex),workshop_id:workshopId,student_id:studentId,attended:false});
   if(active||index===2)workflows.push({kind:'workshop',id:workshopId,complete:index===2,scheduledAt:active?at(-10):at(-(7+subjectIndex)*1440)});
   const reportTarget=[{kind:'post',id:postId,respondent:postOwner},{kind:'project',id:projectId,respondent:owner},{kind:'workshop',id:workshopId,respondent:accounts.tutor}][index];
   const reporter=reportTarget.respondent===accounts.alumno1?accounts.alumno2:accounts.alumno1;
   const incidentId=moduleQaId('incident:'+label);
   add('community_incidents',{id:incidentId,reporter_id:reporter,respondent_id:reportTarget.respondent,target_kind:reportTarget.kind,target_id:reportTarget.id,category:'other',description:prefix+' Reporte simulado para comprobar el seguimiento del módulo '+reportTarget.kind+'. No describe una infracción real y no solicita sanciones automáticas.',status:'open'});
   add('community_incident_events',{id:moduleQaId('incident-event:'+label),incident_id:incidentId,actor_id:reporter,kind:'created',body:prefix+' Apertura de un caso simulado para probar la bandeja y su resolución.',audience:'parties'});
   const recipient=[accounts.alumno1,accounts.tutor,accounts.profesor][index];
   add('user_notifications',{id:moduleQaId('notice:'+label),recipient_id:recipient,event_key:tag+':'+label,title:prefix+' '+['Taller disponible','Solicitud de tutoría','Acreditación pendiente'][index],body:'Aviso simulado. '+subject.name+': revisa la actividad de prueba y continúa el recorrido.',href:index===0?'/tutoring?tab=workshops':index===1?'/my-tutoring':'/profesor?section=applications',read_at:index===2?at(-5):null});
   const pair=index===0?[accounts.alumno1,accounts.tutor]:index===1?[accounts.alumno2,accounts.tutor]:[accounts.alumno1,accounts.alumno2],conversationId=moduleQaId('chat:'+label),contextType=['general','tutoring','project'][index],contextId=index===0?subject.id:index===1?sessionId:projectId;
   add('direct_conversations',{id:conversationId,participant_key:[...pair].sort().join(':')+':'+contextType+':'+contextId,context_type:contextType,context_id:contextId,context_label:prefix+' '+unit,created_at:at(-60)});
   for(const id of pair)add('direct_conversation_participants',{conversation_id:conversationId,user_id:id},{conversation_id:conversationId,user_id:id});
   const messages=[prefix+' Hola, quiero repasar '+unit.toLowerCase()+'.',prefix+' Revisemos un ejemplo: '+subject.example,prefix+' De acuerdo. '+subject.practice];
   for(let message=0;message<3;message++)add('direct_messages',{id:moduleQaId('message:'+label+':'+message),conversation_id:conversationId,sender_id:pair[message%2],body:messages[message],created_at:at(-50+index*5+message),read_at:message<2?at(-5):null});
  }
  const ruleId=moduleQaId('word-rule:'+subject.key);
  add('platform_word_rules',{id:ruleId,term:'qa-'+subject.key+'-expresion',enabled:false,created_by:administrator,updated_by:administrator});
  add('catalog_admin_audit',{id:moduleQaId('audit:'+subject.key),actor_id:null,action:'create',entity_kind:'word_rule',entity_id:ruleId,reason:'Regla simulada y desactivada para probar el filtro de palabras de '+subject.name+'. Carga autorizada de datos de prueba.',before_value:null,after_value:{term:'qa-'+subject.key+'-expresion',enabled:false}});
 }
 // One inclusive application per tutor: respect the unique account-level constraint.
 add('inclusive_tutor_accreditations',{id:moduleQaId('inclusive-request'),tutor_id:accounts.tutor,status:'pending',training_name:'[PRUEBA] Acompañamiento inclusivo: solicitud simulada',evidence_notes:'Ejemplo autorizado para revisar la interfaz. No se adjunta ni se acredita una certificación real.',issuer_name:'Emisor ficticio para pruebas',completed_on:at(-30*1440).slice(0,10),reviewer_notes:''});
 return {dataset:tag,baseTime,subjects:MODULE_QA_SUBJECTS,records,files,workflows,names:Object.fromEntries(memberNames)};
}
