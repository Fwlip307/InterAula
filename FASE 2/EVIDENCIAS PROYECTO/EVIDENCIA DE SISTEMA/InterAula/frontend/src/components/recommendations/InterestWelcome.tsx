import {useEffect,useState,type FormEvent} from 'react';
import {Link} from 'react-router-dom';
import {ApiError} from '../../lib/apiClient';
import {recommendationsService} from '../../services/recommendations.service';
import {profileService} from '../../services/profile.service';
import {DUOC_INSTITUTION_NAME,getCareersForInstitution} from '../../data/institutionsAndCareers';
import {MAX_TOPICS_PER_INTENT} from '../../utils/interestCounts';
import type {InterestPreferences,InterestTopic} from '../../types/recommendations';
import type {Profile} from '../../types/profile';
import SearchableCombobox from '../common/SearchableCombobox';
import '../../styles/recommendations.css';

const careers=[...new Set(getCareersForInstitution(DUOC_INSTITUTION_NAME))];
const normalize=(text:string)=>text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase();
export default function InterestWelcome({profile,preferences,onProfileSaved,onContinue}:{profile:Profile;preferences:InterestPreferences;onProfileSaved:(profile:Profile)=>void;onContinue:()=>void}){
 const [topics,setTopics]=useState<InterestTopic[]>([]);
 const [career,setCareer]=useState(profile.career||''),[selected,setSelected]=useState<string[]>([]),[discoverable,setDiscoverable]=useState(false),[search,setSearch]=useState('');
 const [loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(''),[conflict,setConflict]=useState(false),[retry,setRetry]=useState(0);
 useEffect(()=>{
  let live=true;
  const load=async()=>{
   const catalog=await recommendationsService.getTopics();
   if(live){setTopics(catalog);setSelected(preferences.interest);setDiscoverable(preferences.discoverable);}
  };
  load().catch(()=>{if(live)setError('No pudimos preparar la selección de intereses. Puedes reintentar o hacerlo más adelante.');}).finally(()=>{if(live)setLoading(false);});
  return()=>{live=false;};
 },[profile.id,preferences,retry]);
 function postpone(){
  if(saving)return;
  onContinue();
 }
 function toggle(id:string){
  if(saving)return;
  setSelected(current=>current.includes(id)?current.filter(topic=>topic!==id):current.length<MAX_TOPICS_PER_INTENT?[...current,id]:current);
 }
 async function save(event:FormEvent){
  event.preventDefault();if(!preferences||saving||conflict||!selected.length)return;
  if(!career.trim()||career.trim().length>120){setError('Elige tu carrera o escribe su nombre con un máximo de 120 caracteres.');return;}
  setSaving(true);setError('');let careerSaved=false;
  try{
   if(career.trim()!==(profile.career||'').trim()){
    const updated=await profileService.updateMyProfile({career:career.trim()});
    if(!updated)throw Error('No pudimos confirmar la carrera. Reintenta para continuar.');
    careerSaved=true;onProfileSaved(updated);
   }
   await recommendationsService.savePreferences({...preferences,interest:selected,discoverable});
   onContinue();
  }catch(cause){
   setConflict(cause instanceof ApiError&&cause.status===409);
   setError((careerSaved?'Tu carrera quedó guardada. ':'')+(cause instanceof Error?cause.message:'No pudimos guardar tus intereses. Tu selección sigue aquí.'));
  }finally{setSaving(false);}
 }
 if(loading)return <p role="status">Cargando los temas que puedes elegir…</p>;
 const visible=topics.filter(topic=>normalize([topic.name,topic.category,...topic.aliases].join(' ')).includes(normalize(search.trim())));
 return <section className="ia-interests ia-interest-welcome" aria-labelledby="interest-welcome-title" aria-busy={saving}>
  <header className="ia-reco-heading"><div><p className="ia-reco-eyebrow">Tu punto de partida · Duoc UC</p><h2 id="interest-welcome-title">¿Qué estudias y qué te interesa?</h2><p>Elige tu carrera y algunos temas para personalizar tus sugerencias. Puedes cambiarlos después en tu perfil.</p></div></header>
  {error&&<div className="ia-reco-error" role="alert"><p>{error}</p>{!topics.length&&!conflict&&<button type="button" className="ia-btn-secondary" onClick={()=>{setLoading(true);setError('');setRetry(value=>value+1);}}>Reintentar</button>}{conflict&&<Link to="/profile?tab=interests" onClick={onContinue}>Revisar mis intereses actuales</Link>}</div>}
  {preferences&&topics.length>0&&<form onSubmit={save}>
   <fieldset disabled={saving} className="ia-interest-settings">
    <legend>Lo que estudias</legend><label htmlFor="welcome-career">Tu carrera en Duoc UC</label>
    <SearchableCombobox id="welcome-career" options={careers} value={career} onChange={setCareer} required disabled={saving} placeholder="Busca o escribe tu carrera"/>
   </fieldset>
   <label className="ia-interest-search">Buscar temas<input type="search" value={search} disabled={saving} placeholder="Por ejemplo: programación, diseño o matemáticas" onChange={event=>setSearch(event.target.value)}/></label>
   <fieldset className="ia-interest-topics" disabled={saving}><legend>Me interesa · {selected.length} de {MAX_TOPICS_PER_INTENT}</legend><p>Selecciona uno o más temas, aunque todavía no tengan publicaciones.</p>
    <div className="ia-interest-grid">{visible.map(topic=><label key={topic.id} className={selected.includes(topic.id)?'is-selected':''}><input type="checkbox" data-topic-id={topic.id} checked={selected.includes(topic.id)} disabled={!selected.includes(topic.id)&&selected.length>=MAX_TOPICS_PER_INTENT} onChange={()=>toggle(topic.id)}/><span>{topic.name}<small>{topic.category}</small></span></label>)}</div>
    {!visible.length&&<p>No hay temas que coincidan con esa búsqueda.</p>}
   </fieldset>
   <fieldset className="ia-interest-settings" disabled={saving}><legend>Compartir con la comunidad · opcional</legend><label><input type="checkbox" checked={discoverable} onChange={event=>setDiscoverable(event.target.checked)}/>Permitir que otras personas me encuentren por estos temas</label><p>Puedes recibir sugerencias sin compartir tus intereses públicamente.</p></fieldset>
   <div className="ia-interest-actions"><button type="submit" className="ia-btn-primary" disabled={saving||conflict||!selected.length||!career.trim()}>{saving?'Guardando…':'Guardar y continuar'}</button><button type="button" className="ia-btn-secondary" disabled={saving} onClick={postpone}>Ahora no</button></div>
  </form>}
  {!topics.length&&<div className="ia-interest-actions">{preferences&&!error&&<p>Todavía no hay temas disponibles. Puedes completar tu perfil más adelante.</p>}<button type="button" className="ia-btn-secondary" onClick={postpone}>Ahora no</button></div>}
 </section>;
}
