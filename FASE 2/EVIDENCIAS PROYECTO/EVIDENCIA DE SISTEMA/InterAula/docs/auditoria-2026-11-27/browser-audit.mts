import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {MODEL,publicMastery,recommendNext} from '../../backend/src/services/adaptiveEngine.ts';
const out=import.meta.dirname,checks:any[]=[],exceptions:string[]=[];
const tabs=await(await fetch('http://127.0.0.1:9236/json/list')).json();
const ws=new WebSocket(tabs.find((t:any)=>t.type==='page').webSocketDebuggerUrl);
await new Promise(r=>ws.addEventListener('open',r,{once:true}));
let seq=0;const pending=new Map();
ws.onmessage=({data})=>{const m=JSON.parse(data);if(m.method==='Runtime.exceptionThrown')exceptions.push(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(Error(JSON.stringify(m.error))):p.resolve(m.result);}};
const send=(method:string,params:any={})=>new Promise<any>((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
const ev=async(fn:Function,...args:any[])=>{const r=await send('Runtime.evaluate',{expression:'globalThis.__name=(fn)=>fn;('+fn.toString()+')('+args.map(a=>JSON.stringify(a)).join(',')+')',awaitPromise:true,returnByValue:true,userGesture:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
const wait=(ms:number)=>new Promise(r=>setTimeout(r,ms));
const until=async(fn:()=>Promise<boolean>)=>{for(let i=0;i<80;i++){if(await fn())return;await wait(150);}throw Error('Tiempo agotado esperando pantalla');};
const text=()=>ev(()=>document.querySelector('#audit-mount')?.textContent||document.body.textContent||'');
try{
 await send('Runtime.enable');await send('Emulation.setFocusEmulationEnabled',{enabled:true});await send('Network.enable');await send('Network.setBlockedURLs',{urls:['*fonts.googleapis.com*','*fonts.gstatic.com*']});
 for(const [route,expected] of [['/login','Iniciar'],['/register','cuenta'],['/forgot-password','contraseña'],['/dashboard','contraseña'],['/messages','contraseña']]){
  await send('Page.navigate',{url:'http://localhost'+route});await wait(900);
  await until(async()=>String(await text()).toLowerCase().includes(expected.toLowerCase()));checks.push({type:'production-public',route,passed:true});
 }
 await send('Page.navigate',{url:'http://127.0.0.1:5175/'});await wait(1200);
 await ev(async(fixture:any)=>{
  const urls=performance.getEntriesByType('resource').map(e=>e.name);
  const R=await import(urls.find(u=>/\/\.vite\/deps\/react\.js\?/.test(u))!);
  const D=await import(urls.find(u=>/\/\.vite\/deps\/react-dom_client\.js\?/.test(u))!);
  const Router=await import(urls.find(u=>/\/\.vite\/deps\/react-router-dom\.js\?/.test(u))!);
  const React=R.default||R,dom=D.default||D;
  const {supabase}=await import('/src/lib/supabase.ts');
  const user={id:'00000000-0000-4000-8000-000000000001',email:'isolated@example.test',user_metadata:{first_name:'Estudiante'}};
  supabase.auth.getSession=async()=>({data:{session:{user,access_token:'isolated-only'}},error:null});
  supabase.auth.onAuthStateChange=()=>({data:{subscription:{unsubscribe(){}}}});
  const {AuthProvider}=await import('/src/context/AuthContext.tsx');
  const {CalmModeProvider}=await import('/src/context/CalmModeContext.tsx');
  const {recommendationsService}=await import('/src/services/recommendations.service.ts');
  const {adaptiveLearningService}=await import('/src/services/adaptiveLearning.service.ts');
  const {messagingService}=await import('/src/services/messaging.service.ts');
  const ForYou=(await import('/src/components/recommendations/ForYouSection.tsx')).default;
  const Tutor=(await import('/src/pages/tutoring/components/TutorRecommendationPanel.tsx')).default;
  const Adaptive=(await import('/src/pages/learning/components/AdaptiveLearningPanel.tsx')).default;
  const Messages=(await import('/src/pages/community/Messages.tsx')).default;
  const Picker=(await import('/src/pages/profile/components/AssessmentSubjectPicker.tsx')).default;
  const {assessmentSubjectChoices}=await import('/src/utils/assessmentSubjects.ts');
  const state=(window as any).__audit={failFeed:false,failMessages:false,network:[]};
  recommendationsService.getFeed=async()=>{if(state.failFeed)throw Error('Fallo aislado de conexión');return {mode:'starter',items:[],hiddenCount:0,matching:{description:'Todavía no hay suficientes perfiles reales para agrupar.'}};};
  adaptiveLearningService.overview=async()=>fixture;
  messagingService.listConversations=async()=>{if(state.failMessages)throw Error('No pudimos cargar las conversaciones.');return [];};
  messagingService.searchContacts=async()=>[];
  messagingService.subscribeToConversation=()=>()=>{};
  // Every fixture call remains in this isolated tab. No token is sent to a live API.
  window.fetch=async(input)=>{state.network.push(String(input));throw Error('Unexpected fixture network request');};
  const mount=document.createElement('div');mount.id='audit-mount';document.body.append(mount);
  document.getElementById('root')!.style.display='none';
  function Harness(){
   const [screen,setScreen]=React.useState('forYou');state.show=setScreen;
   const [subject,setSubject]=React.useState('');
   const choices=assessmentSubjectChoices([{id:'00000000-0000-4000-8000-000000000002',name:'[DEMO] Álgebra'},{id:'00000000-0000-4000-8000-000000000003',name:'[DEMO 17] Python y análisis de datos'}]);
   return screen==='forYou'?React.createElement(ForYou,{key:state.failFeed?'error':'ok'}):screen==='tutor'?React.createElement(Tutor,{priority:'balanced',onChange(){},model:null,loading:false}):screen==='adaptive'?React.createElement(Adaptive,{userId:user.id}):screen==='messages'?React.createElement(Messages,{key:state.failMessages?'error':'ok'}):React.createElement(Picker,{choices,value:subject,onChange:setSubject,disabled:false});
  }
  dom.createRoot(mount).render(React.createElement(CalmModeProvider,null,React.createElement(AuthProvider,null,React.createElement(Router.MemoryRouter,null,React.createElement(Harness)))));
 },{ready:true,course:{id:'calculo',name:'Cálculo',pilot:true},model:MODEL,goalId:'chain',skills:publicMastery([],'chain'),recommendation:recommendNext([],'chain'),activeExercise:null,answeredCount:0,metrics:null});
 for(const [screen,expected] of [['forYou','Todavía no hay coincidencias'],['tutor','Qué valoras'],['adaptive','Una pregunta a la vez'],['messages','Sin conversaciones'],['picker','Materia para acreditar']]){
  await ev((screen:string)=>(window as any).__audit.show(screen),screen);
  await until(async()=>String(await text()).includes(expected));
  const body=String(await text());assert.equal(/Probar con datos DEMO|simulador de afinidad|Explorar un ejemplo del motor/.test(body),false);
  for(const width of [1440,390,320]){
   await send('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:width<500});await wait(180);
   const overflow=await ev(()=>document.documentElement.scrollWidth>innerWidth+2);
   checks.push({type:'isolated-current-components',screen,width,passed:!overflow});assert.equal(overflow,false,screen+' overflow '+width);
  }
  if(screen==='picker'){
   await ev(()=>{const input=document.querySelector<HTMLInputElement>('#assessment-subject')!;input.blur();input.focus();});
   await until(async()=>await ev(()=>document.querySelector('#assessment-subject')?.getAttribute('aria-expanded')==='true'));
   const options=await ev(()=>[...document.querySelectorAll('#audit-mount [role=option]')].map(x=>x.textContent));
   assert.ok(options.length);assert.ok(options.every((label:string)=>!label.includes('[DEMO')));assert.equal(new Set(options).size,options.length);
   checks.push({type:'subject-picker',passed:true});
  }
 }
 await ev(()=>{(window as any).__audit.failFeed=true;(window as any).__audit.show('forYou');});
 await until(async()=>String(await text()).includes('No pudimos cargar tus sugerencias'));
 checks.push({type:'feed-error-recovery-control',passed:await ev(()=>[...document.querySelectorAll('#audit-mount button')].some(b=>b.textContent?.includes('Reintentar')))});
 await ev(()=>{(window as any).__audit.failMessages=true;(window as any).__audit.show('messages');});
 await until(async()=>String(await text()).includes('No pudimos cargar las conversaciones'));
 assert.equal(String(await text()).includes('Sin conversaciones aún'),false);
 checks.push({type:'messages-error',passed:true});
 const network=await ev(()=>(window as any).__audit.network);assert.equal(network.length,0);
 const screenshot=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(out,'messages-error-mobile.png'),Buffer.from(screenshot.data,'base64'));
}finally{
 fs.writeFileSync(path.join(out,'browser-checks.json'),JSON.stringify({checks,exceptions,scope:'Public screens use Docker. Edited components use current React code with in-tab services and an isolated identity; no real user records are written.'},null,2));
 ws.close();
}
