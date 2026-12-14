import {useEffect,useState,type FormEvent} from 'react';
import {Link,useSearchParams} from 'react-router-dom';
import {adminService} from '../../services/admin.service';
import {forumService,type ForumQuestion,type ForumReply,CHALLENGE_STATES} from '../../services/forum.service';
import {useInventoryRevision} from '../../hooks/useInventoryRevision';
import ReadAloudControls from '../common/ReadAloudControls';
import '../../styles/forumChallenges.css';

type Removal={kind:'post'|'reply';id:string;updatedAt:string;title:string;affected:number};
export default function ForumModeration(){
 const [params,setParams]=useSearchParams(),postId=params.get('post');
 const revision=useInventoryRevision();
 const [posts,setPosts]=useState<ForumQuestion[]>([]),[post,setPost]=useState<ForumQuestion|null>(null),[replies,setReplies]=useState<ForumReply[]>([]);
 const [ready,setReady]=useState(false),[loading,setLoading]=useState(true),[threadLoading,setThreadLoading]=useState(false),[error,setError]=useState(''),[threadError,setThreadError]=useState(''),[reload,setReload]=useState(0);
 const [search,setSearch]=useState(''),[kind,setKind]=useState('all'),[page,setPage]=useState(1);
 const [removal,setRemoval]=useState<Removal|null>(null),[reason,setReason]=useState(''),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[actionError,setActionError]=useState(''),[message,setMessage]=useState('');
 useEffect(()=>{
  let live=true;setLoading(true);setError('');setReady(false);
  Promise.all([forumService.getPosts(),adminService.forumContext()]).then(([rows,context])=>{if(live){setPosts(rows);setReady(context.ready);}}).catch(cause=>{if(live)setError(cause instanceof Error?cause.message:'No pudimos cargar la moderación del foro.');}).finally(()=>{if(live)setLoading(false);});
  return()=>{live=false;};
 },[revision,reload]);
 useEffect(()=>{
  let live=true;setPost(null);setReplies([]);setThreadError('');
  if(!postId){setThreadLoading(false);return;}
  setThreadLoading(true);forumService.getPostById(postId).then(value=>{if(live){if(!value){setThreadError('Esta publicación ya no está disponible.');return;}setPost(value);setReplies(value.replies||[]);}}).catch(cause=>{if(live)setThreadError(cause instanceof Error?cause.message:'No pudimos abrir la conversación.');}).finally(()=>{if(live)setThreadLoading(false);});
  return()=>{live=false;};
 },[postId,revision,reload]);
 function openPost(id?:string){const next=new URLSearchParams(params);if(id)next.set('post',id);else next.delete('post');setParams(next);}
 function propose(target:Removal){setRemoval(target);setReason('');setConfirmed(false);setActionError('');setMessage('');}
 async function remove(event:FormEvent){
  event.preventDefault();if(!ready||!removal||busy||!confirmed||reason.trim().length<30)return;
  setBusy(true);setActionError('');
  try{
   const result=await adminService.removeForumContent({kind:removal.kind,id:removal.id,expected_updated_at:removal.updatedAt,reason,confirmed:true});
   if(!result.removed)throw Error('No se confirmó la retirada. Actualiza el contenido antes de intentarlo otra vez.');
   setMessage('El contenido fue retirado y la decisión quedó registrada en el historial.');
   if(removal.kind==='post'&&removal.id===postId)openPost();
   setRemoval(null);setReload(value=>value+1);
  }catch(cause){setActionError(cause instanceof Error?cause.message:'No pudimos retirar el contenido. Se conserva tu motivo.');}
  finally{setBusy(false);}
 }
 function postRemoval(item:ForumQuestion){if(!item.updatedAt)return;propose({kind:'post',id:item.id,updatedAt:item.updatedAt,title:item.title,affected:item.repliesCount});}
 function replyRemoval(item:ForumReply){propose({kind:'reply',id:item.id,updatedAt:item.updatedAt||item.createdAt,title:'Aporte de '+item.authorName,affected:replies.filter(row=>row.parentReplyId===item.id).length});}
 const term=search.trim().toLocaleLowerCase('es');
 const filtered=posts.filter(item=>(kind==='all'||(kind==='challenges'?item.postType==='desafio':item.postType!=='desafio'))&&(!term||[item.title,item.description,item.author,...item.tags].join(' ').toLocaleLowerCase('es').includes(term)));
 const currentPage=Math.min(page,Math.max(1,Math.ceil(filtered.length/20)));
 return <div className="ia-admin">
  <header className="ia-admin-page-heading"><div><span className="ia-admin-eyebrow">INTERAULA / CONVIVENCIA</span><h1>Moderación del foro</h1><p>Revisa publicaciones y respuestas. Los profesores y la comunidad participan; el administrador retira contenido cuando corresponde.</p></div><button type="button" className="ia-btn-secondary" disabled={busy||loading} onClick={()=>setReload(value=>value+1)}>Actualizar datos</button></header>
  <div className="ia-admin-row"><Link className="ia-btn-secondary" to="/admin?section=incidents">Ver reportes y apelaciones</Link><Link className="ia-btn-secondary" to="/admin?section=history&kind=forum_post">Ver historial de retiradas</Link></div>
  {!loading&&!error&&!ready&&<p className="ia-card" role="status">La retirada de contenido está pendiente de habilitar. Puedes consultar las publicaciones y sus conversaciones.</p>}
  {message&&<p className="ia-card" role="status">{message}</p>}
  {error&&<div className="ia-card" role="alert"><p>{error}</p><button type="button" onClick={()=>setReload(value=>value+1)}>Reintentar</button></div>}
  {removal&&<form className="ia-card ia-admin-section ia-admin-forum-removal" onSubmit={remove} aria-label="Confirmar retirada de contenido">
   <h2>Retirar {removal.kind==='post'?'publicación':'aporte'} del foro</h2><p><strong>{removal.title}</strong></p>
   <p>Se eliminará del foro junto con sus respuestas o comentarios asociados. Hay {removal.affected} aportes asociados en la vista actual. La copia de revisión y el motivo se conservarán en el historial administrativo. Esta acción no suspende a la persona.</p>
   <label>Motivo de la retirada<textarea className="ia-input" required minLength={30} maxLength={2000} value={reason} disabled={busy} onChange={event=>setReason(event.target.value)}/></label>
   <label><input type="checkbox" checked={confirmed} disabled={busy} onChange={event=>setConfirmed(event.target.checked)}/>Revisé este contenido y confirmo su retirada junto a sus respuestas o comentarios asociados.</label>
   {actionError&&<p role="alert">{actionError}</p>}
   <div className="ia-admin-row"><button type="submit" className="ia-btn-primary" disabled={busy||!ready||!confirmed||reason.trim().length<30}>{busy?'Retirando…':'Confirmar retirada'}</button><button type="button" className="ia-btn-secondary" disabled={busy} onClick={()=>setRemoval(null)}>Cancelar</button></div>
  </form>}
  {postId?<section className="ia-card ia-admin-section">
   <button type="button" className="ia-btn-secondary" onClick={()=>openPost()}>Volver al listado</button>
   {threadLoading&&<p role="status">Consultando conversación…</p>}{threadError&&<p role="alert">{threadError}</p>}
   {!threadLoading&&!threadError&&post&&<>
    <h2>{post.title}</h2><p>Por {post.author} · {post.postType==='desafio'?'Desafío académico · '+CHALLENGE_STATES[post.challengeState||'open']:'Publicación de la comunidad'}</p>
    <ReadAloudControls text={post.title+'. '+post.description} label="Escuchar publicación" compact/><p className="ia-challenge-text">{post.description}</p>
    {post.challengeFeedback&&<p>Seguimiento académico: {post.challengeFeedback}</p>}
    <button type="button" className="ia-btn-secondary" disabled={!ready||busy||!post.updatedAt} onClick={()=>postRemoval(post)}>Retirar publicación</button>
    <h3>Respuestas y propuestas · {replies.length}</h3>
    {!replies.length&&<p>No hay aportes en esta conversación.</p>}
    <div className="ia-admin-list">{replies.map(reply=><article key={reply.id}><div><strong>{reply.authorName}</strong><p>{reply.isFeatured?'Solución destacada':reply.replyKind==='solution'?'Propuesta de solución':reply.parentReplyId?'Comentario sobre una propuesta':'Respuesta'}</p><p className="ia-challenge-text">{reply.content}</p>{reply.reasoning&&<p className="ia-challenge-text">Razonamiento: {reply.reasoning}</p>}{reply.reviewFeedback&&<p>Retroalimentación: {reply.reviewFeedback}</p>}</div><button type="button" className="ia-btn-secondary" disabled={!ready||busy} onClick={()=>replyRemoval(reply)}>Retirar aporte</button></article>)}</div>
   </>}
  </section>:<section className="ia-card ia-admin-section">
   <h2>Publicaciones y desafíos de la comunidad</h2>
   <div className="ia-admin-filters"><label>Buscar publicación o autor<input type="search" className="ia-input" maxLength={100} value={search} onChange={event=>{setSearch(event.target.value);setPage(1);}}/></label><label>Tipo de contenido<select className="ia-input" value={kind} onChange={event=>{setKind(event.target.value);setPage(1);}}><option value="all">Todo el foro</option><option value="general">Preguntas y debates</option><option value="challenges">Desafíos académicos</option></select></label></div>
   {loading&&<p role="status">Consultando publicaciones…</p>}
   {!loading&&!error&&<><div className="ia-admin-list">{filtered.slice((currentPage-1)*20,currentPage*20).map(item=><article key={item.id}><div><h3>{item.title}</h3><p>{item.postType==='desafio'?'Desafío académico':'Publicación'} · {item.author} · {item.repliesCount} aportes</p><p>{item.description.slice(0,200)}</p></div><div className="ia-admin-user-actions"><button type="button" className="ia-btn-secondary" onClick={()=>openPost(item.id)}>Revisar conversación</button><button type="button" className="ia-btn-secondary" disabled={!ready||busy||!item.updatedAt} onClick={()=>postRemoval(item)}>Retirar publicación</button></div></article>)}</div>
    {!filtered.length&&<p>No hay publicaciones para estos filtros.</p>}<div className="ia-admin-row"><span>{filtered.length} publicaciones · Página {currentPage} de {Math.max(1,Math.ceil(filtered.length/20))}</span><button type="button" disabled={currentPage<=1} onClick={()=>setPage(currentPage-1)}>Anterior</button><button type="button" disabled={currentPage*20>=filtered.length} onClick={()=>setPage(currentPage+1)}>Siguiente</button></div>
   </>}
  </section>}
 </div>;
}
