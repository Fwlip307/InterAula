import {test} from 'node:test';
import assert from 'node:assert/strict';
import catalog from '../data/duocCatalog.json' with {type:'json'};
import {updateProfileSchema} from '../schemas/profile.schema.js';
import {withDuocMetadata} from '../data/duocSubjects.js';
import {profileBackendService} from '../services/profile.service.js';
import {supabasePublic} from '../lib/supabase.js';
import fs from 'node:fs/promises';
import {createTestPostgres} from './helpers/postgres.js';

test('Duoc: service rejects institution changes even without controller validation',async()=>{
 await assert.rejects(profileBackendService.updateMyProfile({id:'fixture'} as any,'fixture',{institution:'Otra institución'}),/institución está bloqueada/);
});
test('Duoc: database guard blocks direct changes for every account and preserves other fields',async()=>{
 const db=await createTestPostgres();
 try{
  await db.exec("CREATE TABLE public.profiles(id uuid PRIMARY KEY,institution text,bio text); INSERT INTO public.profiles VALUES('00000000-0000-4000-8000-000000000001',NULL,'Biografía original');");
  const sql=await fs.readFile(new URL('../../../supabase/migrations/040_locked_duoc_institution.sql',import.meta.url),'utf8');
  await db.exec(sql);await db.exec(sql);
  assert.equal((await db.query<any>('SELECT institution FROM public.profiles')).rows[0].institution,'Duoc UC');
  await db.exec('ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY; CREATE POLICY own_profile ON public.profiles TO authenticated USING(id=auth.uid()) WITH CHECK(id=auth.uid());');
  for(let i=1;i<=3;i++){
   await db.exec('RESET ROLE');
   const id='00000000-0000-4000-8000-'+String(i).padStart(12,'0');
   if(i>1)await db.query('INSERT INTO public.profiles(id,institution) VALUES($1,$2)',[id,'Valor ajeno enviado al registrar']);
   await db.query("SELECT set_config('request.jwt.claim.sub',$1,false)",[id]);await db.exec('SET ROLE authenticated');
   for(const institution of ['Otra institución','',null])await assert.rejects(db.query('UPDATE public.profiles SET institution=$1 WHERE id=$2',[institution,id]),/institución está bloqueada/);
   await db.query('UPDATE public.profiles SET bio=$1 WHERE id=$2',['Biografía actualizada',id]);
   const row=(await db.query<any>('SELECT institution,bio FROM public.profiles WHERE id=$1',[id])).rows[0];
   assert.equal(row.institution,'Duoc UC');assert.equal(row.bio,'Biografía actualizada');
  }
 }finally{await db.close();}
});

test('Duoc: institutional scope is enforced without restricting login email or granting roles',()=>{
 assert.equal(updateProfileSchema.parse({institution:'Duoc UC'}).institution,'Duoc UC');
 for(const institution of ['IP DUOC UC','duoc uc','',null])assert.equal(updateProfileSchema.safeParse({institution}).success,false);
 assert.equal(updateProfileSchema.safeParse({institution:'Universidad de Chile'}).success,false);
 assert.deepEqual(updateProfileSchema.parse({bio:'Mis intereses'}),{bio:'Mis intereses'});
 assert.equal(updateProfileSchema.safeParse({institution:'Duoc UC',is_admin:true}).success,false);
});
test('Duoc: curriculum relations retain official codes and source provenance',()=>{
 assert.equal(catalog.coverage.pending.length,0);
 const careers=new Set(catalog.careers.map(c=>c.id));
 const schools=new Set(catalog.schools.map(s=>s.id));
 const subjectIds=new Set(catalog.subjects.map(s=>s.id));
 assert.equal(subjectIds.size,catalog.subjects.length);
 assert.ok(catalog.subjects.length>1000);
 for(const subject of catalog.subjects){
  assert.ok(subject.codes.length&&subject.careerIds.length&&subject.sourceUrls.length);
  assert.ok(subject.careerIds.every(id=>careers.has(id)));
  assert.ok(subject.schoolIds.every(id=>schools.has(id)));
  assert.ok(subject.sourceUrls.every(url=>new URL(url).hostname==='malla.duoc.cl'));
 }
 const metadata=withDuocMetadata({id:'existing-subject-identity',name:catalog.subjects[0].name,is_verified:false});
 assert.equal(metadata.id,'existing-subject-identity');
 assert.equal(metadata.is_verified,false);
});
test('Duoc: the public catalog paginates beyond the Supabase response limit',async t=>{
 const pages:number[]=[];
 t.mock.method(supabasePublic,'from',()=>{
  const builder={select(){return builder;},order(){return builder;},eq(){return builder;},async range(start:number,end:number){
   pages.push(start);assert.equal(end-start,499);
   return {error:null,data:Array.from({length:Math.max(0,Math.min(500,1203-start))},(_,index)=>({id:String(start+index),name:'Materia '+(start+index)}))};
  }};return builder as any;
 });
 const rows=await profileBackendService.getCatalogSubjects();
 assert.equal(rows.length,1203);assert.deepEqual(pages,[0,500,1000]);
 assert.equal(new Set(rows.map(row=>row.id)).size,1203);
});
