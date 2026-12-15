import {test} from 'node:test';
import assert from 'node:assert/strict';
import {availableWorkspaces,defaultWorkspace,resolveWorkspace} from '../src/navigation/workspaceNavigation.ts';
import {adminDestinations} from '../src/navigation/adminNavigation.ts';
import {professorDestinations} from '../src/navigation/professorNavigation.ts';
import {formatBanDuration} from '../src/utils/banDuration.ts';
import {PLATFORM_AVATAR_PRESETS,sanitizeAvatarUrl} from '../src/constants/avatars.ts';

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
  assert.ok(professorDestinations.some(item=>item.section==='suspensions'));
  assert.ok(!professorDestinations.some(item=>(item.section as string)==='users'));
});

test('Formatea correctamente las duraciones de ban: 1 día, 1 semana, 1 mes y permanente',()=>{
  const base=Date.parse('2026-12-14T15:00:00Z');
  const perm=formatBanDuration('2026-12-14T15:00:00Z',null,base);
  assert.equal(perm.label,'Permanente');
  assert.equal(perm.isPermanent,true);

  const day=formatBanDuration('2026-12-14T15:00:00Z','2026-12-15T15:00:00Z',base);
  assert.equal(day.label,'1 día');
  assert.equal(day.isPermanent,false);

  const week=formatBanDuration('2026-12-14T15:00:00Z','2026-12-21T15:00:00Z',base);
  assert.equal(week.label,'1 semana (7 días)');

  const month=formatBanDuration('2026-12-14T15:00:00Z','2027-01-13T15:00:00Z',base);
  assert.equal(month.label,'1 mes (30 días)');
});

test('Avatares genéricos de InterAula: ofrece exactamente 5 opciones y valida formatos seguros',()=>{
  assert.equal(PLATFORM_AVATAR_PRESETS.length,5);
  for(const preset of PLATFORM_AVATAR_PRESETS){
    assert.equal(sanitizeAvatarUrl(preset.url),preset.url);
  }
  assert.equal(sanitizeAvatarUrl(null),null);
  assert.equal(sanitizeAvatarUrl(''),null);
  assert.equal(sanitizeAvatarUrl('data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA='),'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=');
  assert.equal(sanitizeAvatarUrl('data:image/svg+xml;base64,PHN2Zz48L3N2Zz4='),null);
  assert.equal(sanitizeAvatarUrl('javascript:alert(1)'),null);
});
