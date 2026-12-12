/** Public-catalog import. Dry run by default; --apply only adds missing subjects.
 * Existing subject identities, names, accreditations and users are never changed.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import catalog from '../data/duocCatalog.json' with {type: 'json'};
import {getAdminSupabase} from '../lib/supabase.js';

const normalize=(value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const db=getAdminSupabase();
const existing:{id:string;name:string;category:string|null}[]=[];
for(let offset=0;;offset+=500){
 const response=await db.from('subjects').select('id,name,category').order('id').range(offset,offset+499);
 if(response.error)throw Error('No se pudo consultar el catálogo: '+response.error.code);
 const rows=response.data||[];existing.push(...rows);if(rows.length<500)break;
}
const known=new Set(existing.map(row=>normalize(row.name)));
const schools=new Map(catalog.schools.map(school=>[school.id,school.name]));
const missing=catalog.subjects.filter(subject=>!known.has(normalize(subject.name))).map(subject=>({
 name:subject.name,category:subject.schoolIds.length>1?'Formación compartida Duoc UC':schools.get(subject.schoolIds[0])||'Duoc UC',
}));
const apply=process.argv.includes('--apply');
let added=0;
if(apply){
 const directory=path.resolve(import.meta.dirname,'../../../docs/duoc-catalog');await fs.mkdir(directory,{recursive:true});
 const stamp=Date.now();
 await fs.writeFile(path.join(directory,'subjects-before-'+stamp+'.local'),JSON.stringify({recordedAt:new Date().toISOString(),subjects:existing},null,2),{flag:'wx',mode:0o600});
 const inserted:{id:string;name:string}[]=[];
 try{
  for(let offset=0;offset<missing.length;offset+=100){
   const response=await db.from('subjects').upsert(missing.slice(offset,offset+100),{onConflict:'name',ignoreDuplicates:true}).select('id,name');
   if(response.error)throw Error('No se pudo ampliar el catálogo: '+response.error.code);
   inserted.push(...response.data||[]);
  }
 }finally{
  await fs.writeFile(path.join(directory,'subjects-added-'+stamp+'.local'),JSON.stringify({recordedAt:new Date().toISOString(),source:catalog.sourceUrl,subjects:inserted},null,2),{flag:'wx',mode:0o600});
 }
 added=inserted.length;
}
console.log(JSON.stringify({mode:apply?'apply':'dry-run',existing:existing.length,officialSubjects:catalog.subjects.length,missing:missing.length,added,usersChanged:0,accreditationsChanged:0}));
