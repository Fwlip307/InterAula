import type {OfferedSubject} from '../types/profile';
import type {TutorStatistics} from '../types/tutoring';
import type {TutorVerificationRequest} from '../types/verification';

export function tutorNextStep(subjects:OfferedSubject[],requests:TutorVerificationRequest[],statistics:TutorStatistics|null){
 const correction=requests.find(request=>request.status==='requires_reevaluation');
 if(correction)return {title:'Convierte la orientación en un nuevo intento',detail:correction.reviewer_feedback||'Revisa el ejercicio y explica qué cambiarías en tu solución antes de volver a entregarla.',action:'Trabajar en mis correcciones',href:'#mis-solicitudes-tutor'};
 if(!subjects.some(subject=>subject.is_verified))return {title:'Prepara tu primera materia para enseñar',detail:'Elige una materia que conozcas, reúne tu respaldo y practica cómo explicarías un concepto. La revisión te ayudará a identificar tu siguiente paso.',action:'Preparar mi acreditación',href:'#acreditar-tutoria'};
 const scores=statistics&&statistics.total_reviews_received>0?([
  ['Comunicación',statistics.avg_communication,'Prueba una explicación breve, un ejemplo y una pregunta para comprobar si se entendió.'],
  ['Dominio del tema',statistics.avg_knowledge,'Prepara un caso resuelto y comprueba los pasos antes de tu próxima tutoría.'],
  ['Puntualidad',statistics.avg_punctuality,'Prepara el material y acuerda con anticipación el inicio y el cierre de la sesión.'],
 ] as const).filter(([,score])=>Number.isFinite(score)&&score>0).sort((a,b)=>a[1]-b[1]):[];
 if(scores.length)return {title:'Revisa tu práctica · '+scores[0][0],detail:'Este es el criterio con menor promedio entre tus valoraciones disponibles. '+scores[0][2],action:'Consultar mi retroalimentación',href:'#mi-reputacion-tutor'};
 return {title:'Ensaya una explicación para tu próxima tutoría',detail:'Ya tienes una materia acreditada. Prepara una explicación en tres pasos, un ejemplo y una pregunta breve para comprobar la comprensión.',action:'Preparar una explicación',href:'/learning-space?tab=explain'};
}
