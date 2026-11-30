import {test} from 'node:test';
import assert from 'node:assert/strict';
import {tutorNextStep} from '../src/utils/tutorDevelopment.ts';
test('Desarrollo de tutor orienta primera acreditación y no inventa valoraciones',()=>{
 assert.equal(tutorNextStep([],[],null).href,'#acreditar-tutoria');
 assert.equal(tutorNextStep([{is_verified:true}] as any,[],null).href,'/learning-space?tab=explain');
 assert.equal(tutorNextStep([{is_verified:true}] as any,[],{total_reviews_received:0,avg_communication:1} as any).href,'/learning-space?tab=explain');
});
test('Desarrollo prioriza correcciones reales y el criterio con menor valoración disponible',()=>{
 const step=tutorNextStep([{is_verified:true}] as any,[{status:'requires_reevaluation',reviewer_feedback:'Practica la explicación del segundo paso.'}] as any,null);
 assert.equal(step.href,'#mis-solicitudes-tutor');assert.equal(step.detail,'Practica la explicación del segundo paso.');
 const scored=tutorNextStep([{is_verified:true}] as any,[],{total_reviews_received:3,avg_communication:3,avg_knowledge:4,avg_punctuality:5} as any);
 assert.ok(scored.title.includes('Comunicación'));assert.equal(scored.href,'#mi-reputacion-tutor');
});

