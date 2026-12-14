import {useEffect,useState} from 'react';
import {useSearchParams} from 'react-router-dom';
import {useInventoryRevision} from '../../hooks/useInventoryRevision';
import {academicService} from '../../services/academic.service';
import CatalogManagement from './CatalogManagement';
import DuocCurriculumCatalog from './DuocCurriculumCatalog';

export default function AcademicCatalog({refreshKey}:{refreshKey:number}){
 const [params,setParams]=useSearchParams();
 const [ready,setReady]=useState(false),[loading,setLoading]=useState(true),[error,setError]=useState(''),[reload,setReload]=useState(0);
 const revision=useInventoryRevision();
 useEffect(()=>{if(params.has('kind')){const next=new URLSearchParams(params);next.delete('kind');setParams(next,{replace:true});}},[params,setParams]);
 useEffect(()=>{let live=true;setLoading(true);setError('');academicService.context().then(value=>{if(live)setReady(value.ready);}).catch(cause=>{if(live){setReady(false);setError(cause instanceof Error?cause.message:'No pudimos comprobar la gestión de materias.');}}).finally(()=>{if(live)setLoading(false);});return()=>{live=false;};},[refreshKey,revision,reload]);
 return <>
  <p>Mantén las asignaturas que se utilizan en acreditaciones, tutorías, talleres y recursos. Puedes buscar, agregar, editar y eliminar materias. Las que tienen actividad asociada se conservan para proteger el historial.</p>
  <details><summary>Explorar mallas, escuelas y códigos Duoc UC</summary><DuocCurriculumCatalog/></details>
  {loading&&<p role="status">Comprobando la gestión de materias…</p>}
  {error&&<div className="ia-card" role="alert"><p>{error}</p><button type="button" onClick={()=>setReload(value=>value+1)}>Reintentar</button></div>}
  {!loading&&!error&&!ready&&<section className="ia-card" role="status"><h2>Gestión académica pendiente de habilitar</h2><p>Puedes consultar las materias actuales. Las altas y modificaciones requieren completar la habilitación.</p></section>}
  <CatalogManagement kind="subjects" ready={ready&&!loading&&!error} refreshKey={refreshKey} onSaved={()=>setReload(value=>value+1)}/>
 </>;
}
