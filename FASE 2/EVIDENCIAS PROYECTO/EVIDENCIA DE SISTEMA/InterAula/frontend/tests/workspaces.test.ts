import {test} from 'node:test';
import assert from 'node:assert/strict';
import {availableWorkspaces,defaultWorkspace,resolveWorkspace} from '../src/navigation/workspaceNavigation.ts';
import {adminDestinations} from '../src/navigation/adminNavigation.ts';
import {professorDestinations} from '../src/navigation/professorNavigation.ts';

const student={canManageCatalog:false,canReviewTutors:false,schemaReady:true};
const professor={...student,canReviewTutors:true};
const admin={...student,canManageCatalog:true};

test('Cada cuenta tiene una sola área, incluso con permisos antiguos de más de un perfil',()=>{
  assert.deepEqual(availableWorkspaces(student),['student']);
  assert.deepEqual(availableWorkspaces(professor),['professor']);
  assert.deepEqual(availableWorkspaces(admin),['admin']);
  assert.deepEqual(availableWorkspaces({...admin,canReviewTutors:true}),['admin']);
  assert.equal(defaultWorkspace(student),'student');
  assert.equal(defaultWorkspace(professor),'professor');
  assert.equal(defaultWorkspace(admin),'admin');
  assert.equal(defaultWorkspace({...admin,canReviewTutors:true}),'admin');
});
test('El rol vigente del servidor determina el panel por encima de indicadores anteriores',()=>{
  assert.equal(defaultWorkspace({...student,role:'professor'}),'professor');
  assert.equal(defaultWorkspace({...professor,role:'admin'}),'admin');
  assert.equal(defaultWorkspace({...admin,role:'user'}),'student');
});

test('Las preferencias de portales anteriores se ignoran y una revocación cambia el área efectiva',()=>{
  assert.equal(resolveWorkspace(student,'admin'),'student');
  assert.equal(resolveWorkspace(student,'professor'),'student');
  assert.equal(resolveWorkspace(professor,'admin'),'professor');
  assert.equal(resolveWorkspace(admin,'professor'),'admin');
  assert.equal(resolveWorkspace(professor,'student'),'professor');
  assert.equal(resolveWorkspace(admin,'student'),'admin');
  assert.equal(resolveWorkspace(student,'professor'),'student');
  assert.equal(resolveWorkspace(admin,'unknown'),'admin');
});
test('Profesor y administrador tienen un único panel con responsabilidades separadas',()=>{
  assert.deepEqual(adminDestinations(professor),[]);
  assert.deepEqual(adminDestinations(student),[]);
  assert.ok(adminDestinations(admin).some(item=>item.section==='users'));
  assert.ok(adminDestinations(admin).every(item=>new URL(item.href,'https://isolated.example.test').pathname==='/admin'));
  assert.ok(professorDestinations.every(item=>new URL(item.href,'https://isolated.example.test').pathname==='/profesor'));
  assert.ok(!adminDestinations(admin).some(item=>(item.section as string)==='applications'));
  assert.ok(adminDestinations(admin).some(item=>item.section==='catalog'));
  assert.ok(professorDestinations.some(item=>item.section==='notes'));
  assert.ok(professorDestinations.some(item=>item.section==='workshops'));
  assert.ok(professorDestinations.some(item=>item.section==='subjects'));
  assert.ok(!professorDestinations.some(item=>(item.section as string)==='users'));
});
