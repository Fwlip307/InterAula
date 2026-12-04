import fs from 'node:fs/promises';
import path from 'node:path';
import {getAdminSupabase} from '../lib/supabase.js';
const db=getAdminSupabase();
const output=path.resolve(import.meta.dirname,'../../../docs/database-cleanup-2026-12-04');
await fs.mkdir(output,{recursive:true});
const snapshots:Record<string,unknown>={};const counts:Record<string,number|null>={};
const queries:Record<string,string>={user_access:'*',academic_validators:'*',community_reviewers:'*',profiles:'id,interest_themes,calm_mode_enabled',project_positions:'id,skill_id',direct_conversation_participants:'conversation_id,user_id,last_read_at',learning_adaptive_quizzes:'*'};
for(const [table,columns] of Object.entries(queries)){
 const response=await db.from(table).select(columns,{count:'exact'});
 if(response.error){
  if(['PGRST204','PGRST205','42703','42P01'].includes(response.error.code)){snapshots[table]={alreadyAbsent:true};continue;}
  throw Error('No se pudo respaldar '+table+': '+response.error.code);
 }
 snapshots[table]=response.data;counts[table]=response.count;
}
const auth=await db.auth.admin.listUsers({page:1,perPage:1000});
if(auth.error)throw Error('No se pudo respaldar la autoridad de Auth.');
if(auth.data.total&&auth.data.total>auth.data.users.length)throw Error('El respaldo requiere paginar todas las cuentas antes de continuar.');
snapshots.auth_access=auth.data.users.map(user=>({id:user.id,email_confirmed_at:user.email_confirmed_at,app_metadata:user.app_metadata,user_demo_set:user.user_metadata?.interaula_demo_set||null}));
const file=path.join(output,'affected-data-'+Date.now()+'.local');
await fs.writeFile(file,JSON.stringify({recordedAt:new Date().toISOString(),scope:'Affected role and legacy data; not a full database backup',snapshots},null,2)+'\n',{flag:'wx',mode:0o600});
const summary={remoteWrites:false,backupCreated:true,backupFile:path.basename(file),counts,activation:'pending',activationFile:'supabase/ACTIVAR_ROLES_Y_LIMPIEZA.sql'};
await fs.writeFile(path.join(output,'preflight.json'),JSON.stringify(summary,null,2)+'\n');
console.log(JSON.stringify(summary));

