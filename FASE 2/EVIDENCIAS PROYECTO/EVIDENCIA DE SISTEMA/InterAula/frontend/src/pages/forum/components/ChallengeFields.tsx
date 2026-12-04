import {useEffect,useState} from 'react';
import {profileService} from '../../../services/profile.service';
import {CHALLENGE_DIFFICULTIES,type ChallengeDifficulty,type ChallengeResource} from '../../../services/forum.service';
export interface ChallengeFormValue{difficulty:ChallengeDifficulty;subjectId:string;deadline:string;resources:ChallengeResource[]}
export const emptyChallenge=():ChallengeFormValue=>({difficulty:'intermediate',subjectId:'',deadline:'',resources:[]});
export default function ChallengeFields({value,onChange}:{value:ChallengeFormValue;onChange:(value:ChallengeFormValue)=>void}){
 const [subjects,setSubjects]=useState<{id:string;name:string}[]>([]),[error,setError]=useState(''),[reload,setReload]=useState(0);
 useEffect(()=>{let active=true;profileService.getSubjects().then(items=>{if(active){setSubjects(items);setError('');}}).catch(()=>{if(active)setError('No pudimos cargar las materias.');});return()=>{active=false;};},[reload]);
 return <fieldset className="ia-challenge-fields"><legend>Detalles del desafío académico</legend>
  {error&&<p role="alert">{error} <button type="button" onClick={()=>setReload(v=>v+1)}>Reintentar materias</button></p>}
  <div className="ia-challenge-field-grid"><label>Materia relacionada<select className="ia-select" required value={value.subjectId} onChange={event=>onChange({...value,subjectId:event.target.value})}><option value="">Elige una materia</option>{subjects.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
  <label>Dificultad<select className="ia-select" value={value.difficulty} onChange={event=>onChange({...value,difficulty:event.target.value as ChallengeDifficulty})}>{Object.entries(CHALLENGE_DIFFICULTIES).map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
  <label>Fecha límite opcional · hora local<input type="datetime-local" className="ia-input" value={value.deadline} onChange={event=>onChange({...value,deadline:event.target.value})}/></label></div>
  <p>Explica el contexto, el objetivo y qué debería demostrar una buena solución. Cada participante podrá compartir su propuesta y su razonamiento.</p>
  <div className="ia-challenge-row"><strong>Recursos de apoyo</strong><button className="ia-btn-secondary" type="button" disabled={value.resources.length>=5} onClick={()=>onChange({...value,resources:[...value.resources,{title:'',url:''}]})}>Agregar enlace</button></div>
  <p>Comparte hasta cinco enlaces públicos HTTPS. Los archivos pueden compartirse mediante un enlace público; no adjuntes respaldos privados.</p>
  {value.resources.map((resource,index)=><div className="ia-challenge-resource-form" key={index}>
   <label>Nombre del recurso<input className="ia-input" required minLength={2} maxLength={120} value={resource.title} onChange={event=>onChange({...value,resources:value.resources.map((item,i)=>i===index?{...item,title:event.target.value}:item)})}/></label>
   <label>Enlace público<input className="ia-input" type="url" pattern="https://.*" required maxLength={2000} placeholder="https://" value={resource.url} onChange={event=>onChange({...value,resources:value.resources.map((item,i)=>i===index?{...item,url:event.target.value}:item)})}/></label>
   <button type="button" className="ia-btn-secondary" onClick={()=>onChange({...value,resources:value.resources.filter((_,i)=>i!==index)})}>Quitar enlace</button>
  </div>)}
 </fieldset>;
}

