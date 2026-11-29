import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { recommendationsService } from '../../services/recommendations.service';
import { ApiError } from '../../lib/apiClient';
import {useInventoryRevision} from '../../hooks/useInventoryRevision';
import {interestCounts,MAX_TOPICS_PER_INTENT} from '../../utils/interestCounts';
import type { InterestIntent, InterestPreferences as Preferences, InterestTopic } from '../../types/recommendations';
import '../../styles/recommendations.css';

const intentLabels: Record<InterestIntent,string> = {interest:'Me interesa',learn:'Quiero aprender',teach:'Puedo compartir'};
const normalize = (text:string)=>text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLocaleLowerCase();

export default function InterestPreferences() {
  const [topics,setTopics]=useState<InterestTopic[]>([]);
  const [availableTopics,setAvailableTopics]=useState<InterestTopic[]>([]);
  const [preferences,setPreferences]=useState<Preferences|null>(null);
  const [routeParams,setRouteParams]=useSearchParams();
  const requestedIntent=routeParams.get('intent');
  const intentControls=useRef<HTMLDivElement>(null);
  const intent:InterestIntent=requestedIntent==='learn'||requestedIntent==='teach'?requestedIntent:'interest';
  const setIntent=(value:InterestIntent)=>setRouteParams(current=>{
    const next=new URLSearchParams(current);next.set('tab','interests');next.set('intent',value);return next;
  },{replace:true});
  const [search,setSearch]=useState('');
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState('');
  const [message,setMessage]=useState('');
  const [reload,setReload]=useState(0);
  const [dirty,setDirty]=useState(false);
  const inventoryRevision=useInventoryRevision();
  const [refreshKey,setRefreshKey]=useState(0);
  const [refreshing,setRefreshing]=useState(false);
  const [availabilityError,setAvailabilityError]=useState('');
  useEffect(()=>{
    if(loading||!['interest','learn','teach'].includes(requestedIntent||''))return;
    intentControls.current?.scrollIntoView({block:'start'});
    intentControls.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')?.focus({preventScroll:true});
  },[requestedIntent,loading]);
  useEffect(()=>{
    let live=true;
    Promise.all([recommendationsService.getTopics(),recommendationsService.getPreferences(),recommendationsService.getAvailableTopics()])
      .then(([catalog,saved,available])=>{if(live){setTopics(catalog);setAvailableTopics(available);setPreferences(saved);setDirty(false);}})
      .catch(cause=>{if(live)setError(cause instanceof ApiError&&cause.details?.code==='RECOMMENDATIONS_NOT_READY'
        ?'La selección de intereses aún no está habilitada. Puedes seguir usando el resto de InterAula.'
        :'No pudimos cargar tus intereses. Reintenta para editar tu selección.');})
      .finally(()=>{if(live)setLoading(false);});
    return()=>{live=false;};
  },[reload]);
  useEffect(()=>{
    if(!inventoryRevision&&!refreshKey)return;
    let live=true;setRefreshing(true);setAvailabilityError('');
    Promise.all([recommendationsService.getTopics(),recommendationsService.getAvailableTopics()])
      .then(([catalog,available])=>{if(live){setTopics(catalog);setAvailableTopics(available);}})
      .catch(()=>{if(live)setAvailabilityError('No pudimos actualizar la disponibilidad. Conservamos tu selección y la última lista; reintenta.');})
      .finally(()=>{if(live)setRefreshing(false);});
    return()=>{live=false;};
  },[inventoryRevision,refreshKey]);
  function toggleTopic(id:string) {
    if(!preferences||saving)return;
    const chosen=preferences[intent];
    if(!chosen.includes(id)&&chosen.length>=MAX_TOPICS_PER_INTENT)return;
    setPreferences({...preferences,[intent]:chosen.includes(id)?chosen.filter(topic=>topic!==id):[...chosen,id]});
    setDirty(true);setMessage('');
  }
  async function save(event:React.FormEvent) {
    event.preventDefault();if(!preferences||saving)return;
    setSaving(true);setError('');setMessage('');
    try {
      const saved=await recommendationsService.savePreferences(preferences);
      setPreferences(saved);setDirty(false);setMessage('Tus intereses quedaron guardados. Ya puedes ver tus sugerencias.');
    } catch(cause) {
      setError(cause instanceof Error?cause.message:'No pudimos guardar tus intereses. Tu selección sigue aquí.');
    } finally { setSaving(false); }
  }
  const visible=availableTopics.filter(topic=>normalize([topic.name,topic.category,...topic.aliases].join(' ')).includes(normalize(search.trim())));
  const unavailableSelected=(preferences?.[intent]||[]).filter(id=>!availableTopics.some(topic=>topic.id===id));
  const availableIds=availableTopics.map(topic=>topic.id);
  const counts=interestCounts(preferences?.[intent]||[],availableIds);
  return <section className="ia-interests" aria-labelledby="interest-title" aria-busy={loading||saving}>
    <header className="ia-reco-heading">
      <div><p className="ia-reco-eyebrow">Un espacio que se adapta a ti</p><h2 id="interest-title">Mis intereses</h2>
        <p>Elige entre los temas con publicaciones o personas disponibles en tu comunidad. La lista se actualiza cuando hay nuevas aportaciones.</p></div>
      <Link className="ia-btn-secondary" to="/dashboard#para-ti">Ver «Para ti»</Link>
    </header>
    {loading&&<p role="status">Cargando tus intereses…</p>}
    {availabilityError&&<p role="alert">{availabilityError}</p>}
    {error&&<div className="ia-reco-error" role="alert"><p>{error}</p>
      {!preferences&&<button type="button" className="ia-btn-secondary" onClick={()=>{setLoading(true);setError('');setMessage('');setReload(value=>value+1);}}>Reintentar</button>}</div>}
    {!loading&&preferences&&<form onSubmit={save}>
      <fieldset disabled={saving} className="ia-interest-settings">
        <legend>Tu personalización</legend>
        <label><input type="checkbox" checked={preferences.personalization_enabled} onChange={event=>{
          setPreferences({...preferences,personalization_enabled:event.target.checked});setDirty(true);setMessage('');
        }}/> Usar mis intereses y materias a reforzar para recomendarme contenido</label>
        <p>Si la desactivas, «Para ti» mostrará novedades generales. Conservaremos tu selección.</p>
        <label><input type="checkbox" checked={preferences.discoverable} onChange={event=>{
          setPreferences({...preferences,discoverable:event.target.checked});setDirty(true);setMessage('');
        }}/> Compartir estos temas para que otras personas puedan encontrar mi perfil</label>
        <p>Es opcional: puedes recibir sugerencias sin compartir tus temas. Al activarla, solo se comparten los temas seleccionados cuando la personalización está activa; no tus datos de contacto ni preferencias de accesibilidad.</p>
      </fieldset>
      <div ref={intentControls} className="ia-interest-intents" aria-label="Qué quieres expresar con estos temas">
        {(Object.keys(intentLabels) as InterestIntent[]).map(value=><button key={value} type="button" aria-pressed={intent===value}
          className="ia-btn-secondary" onClick={()=>setIntent(value)}>{intentLabels[value]} <span>{counts.available?`${interestCounts(preferences[value],availableIds).selected} de ${counts.available}`:'Sin temas disponibles'}</span></button>)}
      </div>
      <div className="ia-interest-actions"><span>{counts.available} {counts.available===1?'tema disponible':'temas disponibles'}</span><button type="button" className="ia-reco-text-button" disabled={refreshing||saving} onClick={()=>setRefreshKey(value=>value+1)}>{refreshing?'Actualizando…':'Actualizar disponibilidad'}</button></div>
      <label className="ia-interest-search">Buscar entre los temas disponibles<input type="search" value={search} placeholder="Escribe un tema disponible…" onChange={event=>setSearch(event.target.value)}/></label>
      <fieldset className="ia-interest-topics" disabled={saving}>
        <legend>{intentLabels[intent]} · {counts.selected} {counts.selected===1?'seleccionado':'seleccionados'} de {counts.available} disponibles</legend>
        {intent==='teach'&&<p>Son conocimientos que puedes compartir. La acreditación para tutorías se gestiona por separado en tu perfil.</p>}
        <div className="ia-interest-grid">{visible.map(topic=><label key={topic.id} className={preferences[intent].includes(topic.id)?'is-selected':''}>
          <input type="checkbox" checked={preferences[intent].includes(topic.id)} onChange={()=>toggleTopic(topic.id)}
            disabled={!preferences[intent].includes(topic.id)&&preferences[intent].length>=MAX_TOPICS_PER_INTENT}/>
          <span>{topic.name}<small>{topic.category}</small></span>
        </label>)}</div>
        {visible.length===0&&<p>{availableTopics.length?'No hay un tema disponible con ese nombre.':'Todavía no hay temas con publicaciones o personas disponibles en tu comunidad.'}</p>}
      </fieldset>
      {unavailableSelected.length>0&&<div className="ia-reco-notice">
        <p>{counts.unavailable} {counts.unavailable===1?'tema guardado sin coincidencias':'temas guardados sin coincidencias'}. Se conservan y cuentan dentro del límite de {MAX_TOPICS_PER_INTENT}:</p>
        <div className="ia-interest-actions">{unavailableSelected.map(id=><span key={id}>
          {topics.find(topic=>topic.id===id)?.name||id}{' '}
          <button type="button" disabled={saving} onClick={()=>toggleTopic(id)} aria-label={`Quitar ${topics.find(topic=>topic.id===id)?.name||id} de los temas guardados`}>Quitar</button>
        </span>)}</div>
      </div>}
      <div className="ia-interest-actions"><button className="ia-btn-primary" type="submit" disabled={saving||(!dirty&&preferences.revision>0)}>
        {saving?'Guardando…':'Guardar mis intereses'}</button><span>{dirty?'Tienes cambios sin guardar.':`Límite por apartado: ${MAX_TOPICS_PER_INTENT} temas.`}</span></div>
      {message&&<p className="ia-reco-success" role="status">{message} <Link to="/dashboard#para-ti">Ir a mis sugerencias</Link></p>}
    </form>}
  </section>;
}
