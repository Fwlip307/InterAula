import {useInventoryRevision} from '../../hooks/useInventoryRevision';
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { recommendationsService } from '../../services/recommendations.service';
import { ApiError } from '../../lib/apiClient';
import { RECOMMENDATION_KIND_LABELS, type RecommendationFeed, type RecommendationItem, type RecommendationKind } from '../../types/recommendations';
import '../../styles/recommendations.css';

export default function ForYouSection({compact=false}:{compact?:boolean}) {
  const {hash}=useLocation();
  const inventoryRevision=useInventoryRevision();
  const [data,setData]=useState<RecommendationFeed|null>(null);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState('');
  const [notReady,setNotReady]=useState(false);
  const [actionError,setActionError]=useState('');
  const [busy,setBusy]=useState(false);
  const [hidden,setHidden]=useState<RecommendationItem|null>(null);
  const [message,setMessage]=useState('');
  const [kind,setKind]=useState<RecommendationKind|'all'>('all');
  const [reload,setReload]=useState(0);
  const [showAll,setShowAll]=useState(false);
  useEffect(()=>{
    if(hash==='#para-ti') {
      const section=document.getElementById('for-you-feed');
      section?.scrollIntoView({block:'start'});section?.focus({preventScroll:true});
    }
  },[hash]);
  useEffect(()=>{
    let live=true;
    recommendationsService.getFeed().then(feed=>{if(live){setData(feed);setNotReady(false);setError('');}})
      .catch(cause=>{if(live){
        const setupPending=cause instanceof ApiError&&cause.details?.code==='RECOMMENDATIONS_NOT_READY';
        setNotReady(setupPending);
        setError(setupPending?'Las sugerencias aún no están activadas. Puedes seguir explorando apuntes, proyectos y tutorías. No necesitas elegir intereses para resolver este aviso.'
          :'No pudimos cargar tus sugerencias. Puedes reintentar o explorar la comunidad.');
      }})
      .finally(()=>{if(live)setLoading(false);});
    return()=>{live=false;};
  },[reload,inventoryRevision]);
  async function dismiss(item:RecommendationItem) {
    if(busy||loading)return;setBusy(true);setActionError('');
    try {
      await recommendationsService.dismiss(item.kind,item.id);
      setData(current=>current?{...current,items:current.items.filter(entry=>entry.kind!==item.kind||entry.id!==item.id),hiddenCount:current.hiddenCount+1}:current);
      setHidden(item);setMessage(`Ocultaste «${item.title}».`);setLoading(true);setReload(value=>value+1);
    } catch {setActionError('No se pudo ocultar la sugerencia. Intenta nuevamente.');}
    finally {setBusy(false);}
  }
  async function restore(all=false) {
    if(busy||loading)return;setBusy(true);setActionError('');
    try {
      if(all)await recommendationsService.restoreAll();
      else if(hidden)await recommendationsService.restore(hidden.kind,hidden.id);
      setHidden(null);setMessage(all?'Restauraste las sugerencias ocultas.':'La sugerencia volverá a estar disponible.');setLoading(true);setReload(value=>value+1);
    } catch {setActionError('No se pudieron restaurar las sugerencias. Intenta nuevamente.');}
    finally {setBusy(false);}
  }
  const availableKinds=(Object.keys(RECOMMENDATION_KIND_LABELS) as RecommendationKind[]).filter(value=>data?.items.some(item=>item.kind===value));
  const activeKind=kind==='all'||availableKinds.includes(kind)?kind:'all';
  const items=data?.items.filter(item=>activeKind==='all'||item.kind===activeKind)||[];
  const visibleItems=compact&&!showAll?items.slice(0,3):items;
  const restrictedScope=!!data?.community&&data.community.preferences.scope!=='all';
  return <section id="for-you-feed" className="ia-for-you" tabIndex={-1} aria-labelledby="for-you-title" aria-busy={loading}>
    <header className="ia-reco-heading"><div><p className="ia-reco-eyebrow">Descubre tu próxima oportunidad</p><h2 id="for-you-title">Para ti</h2>
      <p>{data?.mode==='personalized'?'Contenidos y personas relacionados con lo que te interesa aprender y compartir.'
        :data?.mode==='disabled'?'La personalización está desactivada. Estas son novedades de la comunidad.'
        :error?'Explora los recursos y las personas de la comunidad mientras se habilitan las sugerencias.'
        :'Empieza explorando novedades o elige tus intereses para recibir sugerencias más cercanas a ti.'}</p></div>
      {!notReady&&<Link className="ia-btn-secondary" to="/profile?tab=interests">{data?.mode==='starter'?'Elegir mis intereses':'Ajustar mis intereses'}</Link>}</header>
    {!compact&&<nav className="ia-reco-explore" aria-label="Explorar toda la comunidad"><span>Explorar todo:</span>
      <Link to="/community">Mi comunidad académica</Link><Link to="/resources">Apuntes</Link><Link to="/forum">Foro</Link><Link to="/projects">Proyectos</Link><Link to="/tutoring">Tutorías y talleres</Link></nav>}
    {(error||actionError)&&<div className="ia-reco-error" role="alert"><p>{error||actionError}</p>{error&&<button type="button" className="ia-btn-secondary" disabled={loading} onClick={()=>{setLoading(true);setError('');setReload(value=>value+1);}}>Reintentar</button>}</div>}
    {message&&<div className="ia-reco-notice" role="status">{message} {hidden&&<button type="button" onClick={()=>restore()} disabled={busy||loading}>Deshacer</button>}</div>}
    {loading&&<p role="status">Buscando sugerencias…</p>}
    {data&&!error&&<>
      <div className="ia-reco-toolbar">
        {availableKinds.length>1&&<label>Mostrar <select value={activeKind} disabled={loading} onChange={event=>{setKind(event.target.value as RecommendationKind|'all');setShowAll(false);}}>
          <option value="all">Todas las sugerencias</option>{availableKinds.map(value=><option key={value} value={value}>{RECOMMENDATION_KIND_LABELS[value]}</option>)}
        </select></label>}
        <span className="ia-community-summary">
          {data.community?.preferences.scope==='campus'?'En tu sede':data.community?.preferences.scope==='institution'?'En tu institución':data.community?.preferences.scope==='nearby'?'Sedes cercanas':'Toda la comunidad'} · <Link to="/community">Ajustar alcance</Link>
        </span>
        {data.hiddenCount>0&&<button type="button" className="ia-reco-text-button" disabled={busy||loading} onClick={()=>restore(true)}>Restaurar ocultas ({data.hiddenCount})</button>}
      </div>
      <div className="ia-reco-grid">{visibleItems.map(item=><article key={`${item.kind}:${item.id}`} className="ia-reco-card">
        <span className={`ia-reco-kind ia-reco-kind-${item.kind}`}>{RECOMMENDATION_KIND_LABELS[item.kind]}</span>
        <h3><Link to={item.href}>{item.title}</Link></h3>
        {item.summary&&<p className="ia-reco-summary">{item.summary}</p>}
        <p className="ia-reco-reason">{item.reason}</p>
        {!compact && item.clusterReason && <p className="ia-reco-cluster">{item.clusterReason}</p>}
        {!compact && item.communityReason && <p className="ia-reco-community">{item.communityReason}</p>}
        <div className="ia-reco-card-footer"><Link to={item.href}>{item.kind==='person'?'Ver perfil':'Ver detalle'}</Link>
          <button type="button" className="ia-reco-text-button" disabled={busy||loading} onClick={()=>dismiss(item)} aria-label={`No me interesa: ${item.title}`}>No me interesa</button></div>
      </article>)}</div>
      {compact&&items.length>3&&<button type="button" className="ia-btn-secondary ia-reco-more" onClick={()=>setShowAll(value=>!value)} aria-expanded={showAll}>{showAll?'Mostrar menos':'Ver '+(items.length-visibleItems.length)+' sugerencias más'}</button>}
      {data.matching&&<p className="ia-reco-matching" role="status">{data.matching.description}</p>}
      {!loading&&items.length===0&&<div className="ia-reco-empty">
        <h3>{data.mode==='personalized'?'Todavía no encontramos coincidencias con tus temas':'Todavía no hay novedades disponibles'}</h3>
        <p>{data.mode==='personalized'?'Tus intereses siguen guardados. Aquí aparecerán publicaciones y personas relacionadas cuando estén disponibles; tus propias publicaciones no se incluyen.'
          :'Puedes explorar los módulos y volver cuando haya publicaciones disponibles en la comunidad.'}</p>
        <div className="ia-interest-actions">
            <Link to="/resources" className="ia-btn-secondary">Explorar materiales</Link>
            <Link to="/tutoring?tab=tutors" className="ia-btn-secondary">Buscar un tutor</Link>
            <Link to="/projects" className="ia-btn-secondary">Explorar proyectos</Link>
            {restrictedScope&&<Link to="/community" className="ia-btn-secondary">Ampliar mi comunidad</Link>}
        </div>
      </div>}
    </>}
  </section>;
}
