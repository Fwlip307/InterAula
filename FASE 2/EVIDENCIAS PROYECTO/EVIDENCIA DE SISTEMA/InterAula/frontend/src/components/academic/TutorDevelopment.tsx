import {Link} from 'react-router-dom';
import type {OfferedSubject} from '../../types/profile';
import type {TutorStatistics} from '../../types/tutoring';
import type {TutorVerificationRequest} from '../../types/verification';
import {tutorNextStep} from '../../utils/tutorDevelopment';
import TutorCatalogContributions from './TutorCatalogContributions';
import '../../styles/administration.css';

export default function TutorDevelopment({subjects,requests,statistics}:{subjects:OfferedSubject[];requests:TutorVerificationRequest[];statistics:TutorStatistics|null}){
 const next=tutorNextStep(subjects,requests,statistics);
 return <section id="mi-desarrollo-tutor" className="ia-tutor-development" aria-labelledby="tutor-development-title">
  <div className="ia-card ia-academic-next"><span className="ia-admin-eyebrow">TU DESARROLLO COMO TUTOR</span><h2 id="tutor-development-title">Enseñar también es seguir aprendiendo</h2><p>La acreditación es un punto de partida. Practica tus explicaciones, aprende de la experiencia y convierte la retroalimentación en tu siguiente avance.</p><h3>{next.title}</h3><p>{next.detail}</p>{next.href.startsWith('#')?<a className="ia-btn-primary" href={next.href}>{next.action}</a>:<Link className="ia-btn-primary" to={next.href}>{next.action}</Link>}</div>
  <div className="ia-academic-principles"><article className="ia-card"><h3>Prepara una explicación</h3><p>Elige un concepto, explícalo con un ejemplo y prepara una pregunta para comprobar que se entendió.</p><Link className="ia-btn-secondary" to="/learning-space?tab=explain">Practicar mi explicación</Link></article><article className="ia-card"><h3>Acompaña con intención</h3><p>Acuerda el objetivo, anticipa el material y permite diferentes formas de participar.</p><Link className="ia-btn-secondary" to="/my-tutoring">Preparar mis tutorías</Link></article><article className="ia-card"><h3>Aprende de la experiencia</h3><p>Revisa la devolución del profesor y las valoraciones disponibles. Elige una mejora para tu próxima sesión.</p><a className="ia-btn-secondary" href={subjects.some(subject=>subject.is_verified)?'#mi-reputacion-tutor':'#mis-solicitudes-tutor'}>Consultar mi trayectoria</a></article></div>
  <TutorCatalogContributions/>
 </section>;
}
