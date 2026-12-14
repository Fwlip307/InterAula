import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import {createClient} from '@supabase/supabase-js';
import {SMALL_SAMPLE_AUTHORS,SMALL_SAMPLE_SET,smallSampleRows,type SmallSampleTopic} from './smallRecommendationSampleData.js';

const command=process.argv[2]||'status';
if(command==='prepare')throw Error('La carga de datos ficticios está retirada. La aplicación utiliza únicamente cuentas y contenido reales.');
if(!['prepare','status'].includes(command))throw Error('Usa prepare o status. Retirada: supabase/RETIRAR_MUESTRA_BREVE.sql.');
const root=path.resolve(import.meta.dirname,'../../..');
const key=process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY;
if(!key||!process.env.SUPABASE_URL)throw Error('Falta la configuración privada del servidor.');
const admin=createClient(process.env.SUPABASE_URL,key,{auth:{persistSession:false,autoRefreshToken:false}});
const manifestFile=path.join(root,'docs/auditoria-2026-11-27/muestra-breve.local');
const check=(error:any,step:string)=>{if(error)throw Error(step+':'+(error.code||'UNAVAILABLE'));};

async function main(){
  const authors={} as Record<SmallSampleTopic,string>;
  const all=[];
  for(let page=1;;page++){
    if(page>100)throw Error('Límite de lectura de cuentas.');
    const {data,error}=await admin.auth.admin.listUsers({page,perPage:100});check(error,'AUTH_LIST');
    all.push(...data.users);if(data.users.length<100)break;
  }
  for(const definition of SMALL_SAMPLE_AUTHORS){
    let account=all.find(u=>u.email===definition.email);
    if(account&&(account.app_metadata?.interaula_demo_set!==SMALL_SAMPLE_SET||account.app_metadata?.sample_topic!==definition.topic))throw Error('Colisión de cuenta: no se modifica.');
    if(!account&&command==='prepare'){
      // No invitation or email is sent. Random credentials are discarded, not printed or stored.
      const {data,error}=await admin.auth.admin.createUser({email:definition.email,password:crypto.randomBytes(32).toString('base64url')+'aA1!',email_confirm:false,user_metadata:{display_name:`[PRUEBA] ${definition.person} · ${definition.name}`,first_name:`[PRUEBA] ${definition.person}`,last_name:definition.name},app_metadata:{interaula_demo_set:SMALL_SAMPLE_SET,sample_topic:definition.topic}});
      check(error,'AUTH_CREATE');account=data.user||undefined;
      if(!account)throw Error('No se creó el autor ficticio.');
    }
    if(account)authors[definition.topic]=account.id;
  }
  if(command==='prepare'){
    const rows=smallSampleRows(authors);
    const existing:Record<string,unknown>={};
    for(const table of ['academic_notes','forum_posts','projects','project_positions'] as const){
      const {data,error}=await admin.from(table).select('*').in('id',rows[table].map(row=>row.id));check(error,'PRECHECK_'+table);
      for(const row of data||[]){
        const expected=rows[table].find(item=>item.id===row.id)! as Record<string,unknown>;
        const ownerColumn=table==='project_positions'?'project_id':table==='projects'?'owner_id':'author_id';
        if(row[ownerColumn]!==expected[ownerColumn]||!row.title.startsWith('[PRUEBA]'))throw Error('Colisión de registro: '+table);
      }
      existing[table]=data;
    }
    await fs.mkdir(path.dirname(manifestFile),{recursive:true});
    // Backup the exact managed rows before mutation; the manifest contains no passwords.
    await fs.writeFile(manifestFile,JSON.stringify({dataset:SMALL_SAMPLE_SET,authors,plannedRows:rows,previousRows:existing},null,2),'utf8');
    for(const row of rows.profiles){const {error}=await admin.from('profiles').update(row).eq('id',row.id);check(error,'PROFILE_UPDATE');}
    for(const table of ['recommendation_preferences','user_topic_interests','academic_notes','forum_posts','projects','project_positions'] as const){
      const onConflict=table==='recommendation_preferences'?'user_id':table==='user_topic_interests'?'user_id,topic_id,intent':'id';
      const batch:Record<string,unknown>[]=rows[table];
      const {error}=await admin.from(table).upsert(batch,{onConflict,ignoreDuplicates:true});check(error,'INSERT_'+table);
    }
  }
  const counts:Record<string,number>={profiles:Object.keys(authors).length};
  if(counts.profiles===3){
    const rows=smallSampleRows(authors);
    for(const table of ['academic_notes','forum_posts','projects','project_positions'] as const){
      const {count,error}=await admin.from(table).select('id',{count:'exact',head:true}).in('id',rows[table].map(row=>row.id));check(error,'COUNT_'+table);counts[table]=count||0;
    }
    const {count,error}=await admin.from('profile_offered_subjects').select('subject_id',{count:'exact',head:true}).in('profile_id',Object.values(authors));check(error,'CHECK_CREDENTIALS');
    if(count)throw Error('La muestra contiene materias ofrecidas inesperadas; revisar antes de continuar.');
  }
  console.log(JSON.stringify({dataset:SMALL_SAMPLE_SET,command,counts,noEmailsSent:true,noSubjectsCreated:true,noCredentialsGranted:true,privateManifest:'docs/auditoria-2026-11-27/muestra-breve.local'}));
}
main().catch(error=>{console.error('[Small sample]',error.message);process.exitCode=1;});
