import {useMemo,useState} from 'react';
import catalog from '../../data/duocCatalog.json';
import {normalizeCatalogText} from '../../services/catalogResolver';

export default function DuocCurriculumCatalog(){
 const [school,setSchool]=useState(catalog.schools[0].id);
 const [careerId,setCareerId]=useState(catalog.careers.find(career=>career.schoolId===school)!.id);
 const [search,setSearch]=useState('');
 const careers=catalog.careers.filter(career=>career.schoolId===school);
 const career=careers.find(item=>item.id===careerId)||careers[0];
 const subjects=useMemo(()=>{
  const query=normalizeCatalogText(search);
  return [...career.subjects].filter(subject=>!query||normalizeCatalogText(subject.name+' '+subject.code).includes(query))
   .sort((a,b)=>(a.period||0)-(b.period||0)||a.name.localeCompare(b.name,'es'));
 },[career,search]);
 return <section className="ia-card ia-admin-section" aria-labelledby="duoc-curriculum-title">
  <h2 id="duoc-curriculum-title">Mallas y asignaturas Duoc UC</h2>
  <p>Explora las {catalog.coverage.indexedCareers} carreras y sus variantes publicadas, organizadas en {catalog.schools.length} escuelas.</p>
  <div className="ia-admin-form">
   <label>Escuela<select id="duoc-school" className="ia-input" value={school} onChange={event=>{setSchool(event.target.value);setCareerId(catalog.careers.find(item=>item.schoolId===event.target.value)!.id);setSearch('');}}>
    {catalog.schools.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
   </select></label>
   <label>Carrera o especialización<select id="duoc-career" className="ia-input" value={career.id} onChange={event=>{setCareerId(event.target.value);setSearch('');}}>
    {careers.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
   </select></label>
   <label>Buscar asignatura o código<input id="duoc-subject-search" className="ia-input" type="search" value={search} onChange={event=>setSearch(event.target.value)} placeholder="Nombre o código de asignatura"/></label>
  </div>
  <p><a href={career.sourceUrl} target="_blank" rel="noopener noreferrer">Consultar la malla en Duoc UC</a> · {subjects.length} asignaturas</p>
  <div className="ia-admin-list">{subjects.map(subject=><article key={subject.code}><div><strong>{subject.name}</strong><p>{subject.code} · {subject.periodLabel||'Periodo no indicado'}{subject.line?' · '+subject.line:''}</p></div></article>)}</div>
  {!subjects.length&&<p>No hay asignaturas que coincidan con la búsqueda.</p>}
  <p>Consulta la malla de referencia y la oferta de tu sede para elegir el plan que te corresponde.</p>
 </section>;
}
