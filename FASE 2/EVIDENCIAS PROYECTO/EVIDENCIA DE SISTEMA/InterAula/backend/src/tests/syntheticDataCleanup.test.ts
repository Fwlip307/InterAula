import {test} from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {buildSyntheticCleanup,canonicalJson,matchesCleanupState,type CleanupSnapshot} from '../lib/syntheticDataCleanup.js';
import {catalogDocumentSchema} from '../services/admin.service.js';
const md5=(text:string)=>{const h=crypto.createHash('md5').update(text).digest('hex');return [h.slice(0,8),h.slice(8,12),h.slice(12,16),h.slice(16,20),h.slice(20)].join('-');};
function fixture():CleanupSnapshot{
 const subject=md5('interaula-demo-interests-v1:subject:python');
 return {authIds:['real','fake'],authDemo:[{id:'fake',email:'muestra.python@interaula.example.invalid',app_metadata:{interaula_demo_set:'interaula-muestra-breve-v1'}}],snapshots:{
  recommendation_topics:[{id:'python'}],subjects:[{id:subject,name:'[DEMO] Python'}],user_access:[{user_id:'fake',role:'user'},{user_id:'real',role:'admin'}],
  profiles:[{id:'real'},{id:'fake'}],learning_paths:[{id:'path',user_id:'real',subject_id:subject,subject_name:'[DEMO] Python',progress_percent:50}],
  learning_path_stages:[{id:'stage',path_id:'path',completed:true}],topic_assessments:[{id:'assessment',user_id:'real',subject_name:'[DEMO] Python',score:8}],
  tutor_assessment_attempts:[{id:'failed',user_id:'real',subject_id:subject,state:'failed',score:0,granted_at:null}],
  profile_offered_subjects:[{profile_id:'real',subject_id:subject,is_verified:false}],
  forum_posts:[{id:'post',author_id:'fake',title:'[PRUEBA] Python'}],forum_replies:[{id:'reply',post_id:'post',author_id:'real',content:'Respuesta real'}],
 }};
}
test('Limpieza conserva rutas, etapas, notas de evaluación y cuentas reales; difiere hilos con respuestas reales',()=>{
 const snapshot=fixture(),before=canonicalJson(snapshot),plan=buildSyntheticCleanup(snapshot);
 assert.equal(canonicalJson(snapshot),before);
 assert.equal(plan.authDeletes.length,0);assert.equal(plan.deferred.length,1);
 assert.equal(plan.deletes.some(op=>['learning_paths','learning_path_stages','topic_assessments','profiles','forum_replies','forum_posts'].includes(op.table)),false);
 assert.deepEqual(plan.updates.find(op=>op.table==='learning_paths')?.patch,{subject_id:null,subject_name:'Python'});
 assert.equal(plan.updates.some(op=>'progress_percent' in (op.patch||{})),false);
 assert.equal(plan.deletes.filter(op=>op.table==='tutor_assessment_attempts').length,1);
});
test('Retirada de un hilo mixto exige aprobación exacta y nunca un permiso genérico para otra publicación',()=>{
 const snapshot=fixture();assert.equal(buildSyntheticCleanup(snapshot,{allowRealRepliesForPosts:['other']}).authDeletes.length,0);
 const plan=buildSyntheticCleanup(snapshot,{allowRealRepliesForPosts:['post']});
 assert.equal(plan.authDeletes[0].id,'fake');assert.equal(plan.deletes.some(op=>op.table==='forum_replies'),true);
 assert.equal(plan.deletes.some(op=>op.table==='forum_posts'),true);
});
test('Acreditaciones, intentos completados y responsabilidades impiden convertir la limpieza en pérdida de credenciales',()=>{
 for(const type of ['verified','completed','role']){
  const snapshot=fixture();
  if(type==='verified')snapshot.snapshots.profile_offered_subjects[0].is_verified=true;
  if(type==='completed')snapshot.snapshots.tutor_assessment_attempts[0].state='completed';
  if(type==='role')snapshot.snapshots.user_access[0].role='professor';
  assert.throws(()=>buildSyntheticCleanup(snapshot),/acreditada|evidencia|responsabilidades/);
 }
});
test('Los nombres reservados no ocultan datos reales ni aceptan identidades de prueba sin verificar',()=>{
 const snapshot=fixture();snapshot.authDemo[0].email='real@example.test';assert.throws(()=>buildSyntheticCleanup(snapshot),/identificación/);
 const unknown=fixture();unknown.snapshots.subjects[0].id='unknown';assert.throws(()=>buildSyntheticCleanup(unknown),/identidad de origen/);
 const base={name:'Demografía',category:'Ciencias',reason:'Se incorpora una asignatura real del catálogo.'};assert.equal(catalogDocumentSchema.safeParse(base).success,true);
 for(const name of ['[DEMO] Python','[DEMO 17] Cálculo','[PRUEBA] Materia'])assert.equal(catalogDocumentSchema.safeParse({...base,name}).success,false);
});
test('La reanudación reconoce contadores propios sin aceptar cambios de contenido ni nuevos aportes',()=>{
 const op={table:'forum_posts',key:{id:'post'},before:{id:'post',title:'[PRUEBA] Python',replies_count:1,votes_count:0,updated_at:'before'}};
 const child={table:'forum_replies',key:{id:'reply'},before:{id:'reply',post_id:'post'}};
 const current={...op.before,replies_count:0,updated_at:'after'};
 assert.equal(matchesCleanupState(op,current,[child]),true);
 assert.equal(matchesCleanupState(op,{...current,title:'Publicación modificada por otra persona'},[child]),false);
 assert.equal(matchesCleanupState(op,{...current,replies_count:1},[child]),false);
 assert.equal(matchesCleanupState(op,current,[]),false);
});
