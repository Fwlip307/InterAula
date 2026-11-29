import type {TutorPriority,TutorModelMetadata} from '../../../types/tutorRecommendations';
import '../../../styles/tutorRecommendations.css';

interface Props {priority:TutorPriority;onChange:(priority:TutorPriority)=>void;model:TutorModelMetadata|null;loading:boolean}
export default function TutorRecommendationPanel({priority,onChange,model,loading}:Props){
 return <section className="ia-card ia-tutor-matching" aria-labelledby="tutor-matching-title">
  <div className="ia-tutor-matching-top"><div><span className="ia-tutor-matching-label">Apoyo a tu manera</span><h2 id="tutor-matching-title">¿Qué valoras más en una tutoría?</h2><p>Comparamos valoraciones de sesiones finalizadas. Las materias acreditadas y tus filtros siempre se respetan.</p></div>
   <label htmlFor="tutor-priority">Priorizar<select id="tutor-priority" value={priority} onChange={event=>onChange(event.target.value as TutorPriority)}>
    <option value="balanced">Un perfil equilibrado</option><option value="communication">Explicaciones claras</option><option value="knowledge">Dominio del tema</option><option value="punctuality">Puntualidad</option><option value="none">Orden habitual</option>
   </select></label></div>
  <p className="ia-tutor-matching-status" role="status">{loading?'Buscando perfiles para tu preferencia…':model?.description||'Puedes explorar tutores por materia y disponibilidad.'}</p>
 </section>;
}
