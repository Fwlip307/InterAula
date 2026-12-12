import {test} from 'node:test';
import assert from 'node:assert/strict';
import {getAllInstitutions,findInstitutionByName,getCareersForInstitution,getSedesForInstitution} from '../src/data/institutionsAndCareers.ts';
import {getSuggestedSubjectsForCareer,searchSubjectsInCatalog} from '../src/services/catalogResolver.ts';
import {hasRequiredAcademicProfile} from '../src/utils/academicProfile.ts';

test('La institución fija no impide acreditar materias cuando la carrera está guardada',()=>{
 assert.equal(hasRequiredAcademicProfile({career:'Ingeniería en Informática'}),true);
 assert.equal(hasRequiredAcademicProfile({career:'   '}),false);
 assert.equal(hasRequiredAcademicProfile(null),false);
});

test('Duoc: profile choices and career suggestions exclude other institutions',()=>{
 assert.deepEqual(getAllInstitutions().map(i=>i.name),['Duoc UC']);
 assert.equal(findInstitutionByName('IP DUOC UC')?.id,'ies_111');
 assert.equal(findInstitutionByName('Universidad de Chile'),undefined);
 assert.deepEqual(getCareersForInstitution('INACAP'),[]);
 assert.deepEqual(getSedesForInstitution('Otra institución'),[]);
 assert.deepEqual(getSuggestedSubjectsForCareer('Ingeniería en Informática','Otra institución'),[]);
 const informatics=getSuggestedSubjectsForCareer('Ingeniería en Informática','Duoc UC',200);
 assert.ok(informatics.some(subject=>subject.codes?.includes('FPY1101')));
 assert.ok(searchSubjectsInCatalog('FPY1101').some(subject=>subject.name.includes('PROGRAMACIÓN')));
});
