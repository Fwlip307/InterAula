import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

const origin=process.env.WORKSPACE_PREVIEW_URL||'http://127.0.0.1:5186';
const debug=process.env.WORKSPACE_CDP_URL||'http://127.0.0.1:9248';
const output=path.resolve(import.meta.dirname,process.env.WORKSPACE_EVIDENCE_DIR||'../../../docs/intereses-antes-del-inicio-2026-12-15/browser');
await fs.mkdir(output,{recursive:true});
assert.equal((await fetch(origin+'/tests/browser/workspaces.html')).status,200);
const tabs=await(await fetch(debug+'/json/list')).json();
const socket=new WebSocket(tabs.find(tab=>tab.type==='page').webSocketDebuggerUrl);
await new Promise(resolve=>socket.addEventListener('open',resolve,{once:true}));
let sequence=0;const pending=new Map(),checks=[],exceptions=[];
socket.onmessage=({data})=>{const message=JSON.parse(data);if(message.method==='Runtime.exceptionThrown')exceptions.push(message.params.exceptionDetails.exception?.description||message.params.exceptionDetails.text);if(message.id){const task=pending.get(message.id);pending.delete(message.id);if(task){clearTimeout(task.timer);if(message.error)task.reject(Error(JSON.stringify(message.error)));else task.resolve(message.result);}}};
const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++sequence;const timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout: '+method));},15000);pending.set(id,{resolve,reject,timer});socket.send(JSON.stringify({id,method,params}));});
const evaluate=async(fn,...args)=>{const result=await send('Runtime.evaluate',{expression:'globalThis.__name=fn=>fn;('+fn.toString()+')('+args.map(arg=>JSON.stringify(arg)).join(',')+')',awaitPromise:true,returnByValue:true});if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description||result.exceptionDetails.text);return result.result.value;};
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
const until=async(fn)=>{for(let i=0;i<120;i++){if(await fn())return;await delay(100);}throw Error('Tiempo agotado esperando la pantalla: '+await evaluate(()=>document.body.innerText.slice(0,1200)));};
const text=()=>evaluate(()=>document.body.innerText);
const has=async value=>(await text()).includes(value);
const check=name=>{checks.push({name,passed:true});console.log('OK '+name);};
const mount=async(role,route,options={})=>{await evaluate((role,route,options)=>window.__workspaces.mount(role,route,options),role,route,options);await delay(100);};
const clickLink=href=>evaluate(href=>{const link=[...document.querySelectorAll('a')].find(item=>item.getAttribute('href')===href);if(!link)throw Error('Enlace no encontrado: '+href);link.click();},href);
const clickButton=label=>evaluate(label=>{const button=[...document.querySelectorAll('button')].find(item=>item.textContent.trim()===label);if(!button||button.disabled)throw Error('Botón no disponible: '+label);button.click();},label);
const fill=(selector,value)=>evaluate((selector,value)=>{const input=document.querySelector(selector);if(!input)throw Error('Campo ausente: '+selector);const proto=input instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:input instanceof HTMLSelectElement?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(proto,'value').set.call(input,value);input.dispatchEvent(new Event(input instanceof HTMLSelectElement?'change':'input',{bubbles:true}));},selector,value);
const screenshot=async(name)=>{const result=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});await fs.writeFile(path.join(output,name+'.png'),Buffer.from(result.data,'base64'));};

const welcome=()=>evaluate(()=>Boolean(document.querySelector('.ia-interest-welcome')));
const selectTopic=(id)=>evaluate(id=>document.querySelector('[data-topic-id="'+id+'"]').click(),id);
const chooseCareer=async()=>{
 await evaluate(()=>document.querySelector('#welcome-career').focus());
 await fill('#welcome-career','Analista Programador');
 await evaluate(()=>{const option=[...document.querySelectorAll('.ia-combobox-container div')].find(div=>!div.children.length&&div.textContent.trim()==='Analista Programador');if(!option)throw Error('Carrera no encontrada');option.click();});
};
try{
 await send('Runtime.enable');await send('Page.enable');await send('Network.enable');
 await send('Network.setBlockedURLs',{urls:['https://*','http://localhost:3001/*','http://localhost/api/*']});
 await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
 await send('Page.navigate',{url:origin+'/tests/browser/workspaces.html'});
 await until(()=>evaluate(()=>Boolean(window.__workspaces)));
 await mount('student','/dashboard',{welcomeNeeded:true,emptyCareer:true});await until(welcome);
 assert.equal(await evaluate(()=>document.querySelectorAll('[data-topic-id]').length),15);
 assert.equal(await has('MI ESPACIO / ESTUDIANTE Y TUTOR'),false);
 assert.equal(await evaluate(()=>document.querySelector('#for-you-feed')!==null),false);
 assert.equal(await evaluate(()=>window.__workspaces.calls.filter(c=>c.method==='recommendation-feed').length),0);
 assert.equal(await evaluate(()=>document.querySelector('.ia-interest-welcome fieldset:last-of-type input').checked),false);
 await screenshot('bienvenida-intereses');check('La primera pantalla es la bienvenida completa, sin cargar inicio, sugerencias ni menús');
 await chooseCareer();await selectTopic('programacion');
 await clickButton('Guardar y continuar');await until(()=>has('MI ESPACIO / ESTUDIANTE Y TUTOR'));await until(()=>has('Introducción a programación'));
 const saved=await evaluate(()=>window.__workspaces.calls.filter(c=>['save-profile','save-interests'].includes(c.method)));
 assert.deepEqual(saved.map(c=>c.method),['save-profile','save-interests']);
 assert.equal(saved[0].document.career,'Analista Programador');assert.equal(saved[1].document.discoverable,false);
 assert.deepEqual(saved[1].document.interest,['programacion']);assert.deepEqual(saved[1].document.learn,[]);assert.deepEqual(saved[1].document.teach,[]);
 assert.equal(await welcome(),false);check('Guardar persiste carrera e intereses y abre el inicio con Para ti personalizado');
 await clickLink('/profile?tab=interests');await until(()=>has('Mis intereses'));
 assert.equal(await evaluate(()=>document.querySelectorAll('.ia-interest-grid input').length),15);
 check('El perfil permite ajustar todos los temas aunque no tengan publicaciones');

 for(const opts of [{},{welcomeNeeded:true,existingInterest:true},{welcomeNeeded:true,existingLearn:true},{welcomeNeeded:true,personalizationDisabled:true}]){
  await mount('student','/dashboard',opts);await until(()=>evaluate(()=>window.__workspaces.calls.some(c=>c.method==='interest-preferences')));await delay(150);assert.equal(await welcome(),false);
 }
 check('Preferencias previas, revisiones guardadas y desactivación evitan repetir la bienvenida');

 await mount('student','/dashboard',{welcomeNeeded:true});await until(welcome);await clickButton('Ahora no');assert.equal(await welcome(),false);
 assert.equal(await evaluate(()=>window.__workspaces.calls.filter(c=>c.method.startsWith('save-')).length),0);
 await mount('student','/dashboard',{welcomeNeeded:true,keepWelcomeDismissal:true});await until(()=>has('Tu siguiente paso'));assert.equal(await welcome(),false);
 check('Ahora no permite continuar y no escribe preferencias ni carrera');

 await mount('student','/dashboard',{welcomeNeeded:true});await until(welcome);
 for(const topic of ['programacion','diseno',...Array.from({length:10},(_,i)=>'tema-'+(i+2))])await selectTopic(topic);
 assert.equal(await evaluate(()=>document.querySelectorAll('[data-topic-id]:checked').length),12);
 assert.equal(await evaluate(()=>document.querySelector('[data-topic-id="tema-14"]').disabled),true);
 await selectTopic('diseno');assert.equal(await evaluate(()=>document.querySelector('[data-topic-id="tema-14"]').disabled),false);
 await selectTopic('tema-14');
 await evaluate(()=>document.querySelector('.ia-interest-welcome fieldset:last-of-type input').click());
 await clickButton('Guardar y continuar');await until(()=>has('MI ESPACIO / ESTUDIANTE Y TUTOR'));
 assert.equal(await evaluate(()=>window.__workspaces.calls.find(c=>c.method==='save-interests').document.discoverable),true);
 check('Límite de 12 temas y publicación de intereses solo con consentimiento');

 await mount('student','/dashboard',{welcomeNeeded:true,emptyCareer:true,preferenceSaveError:true});await until(welcome);
 await chooseCareer();await selectTopic('programacion');await clickButton('Guardar y continuar');await until(()=>has('Tu carrera quedó guardada.'));
 assert.equal(await evaluate(()=>document.querySelector('[data-topic-id="programacion"]').checked),true);
 await clickButton('Guardar y continuar');await until(()=>has('MI ESPACIO / ESTUDIANTE Y TUTOR'));
 assert.equal(await evaluate(()=>window.__workspaces.calls.filter(c=>c.method==='save-profile').length),1);
 check('Error al guardar intereses conserva la selección y reintenta sin duplicar el cambio de carrera');

 await mount('student','/dashboard',{welcomeNeeded:true,emptyCareer:true,profileSaveError:true});await until(welcome);
 await chooseCareer();await selectTopic('programacion');await clickButton('Guardar y continuar');await until(()=>has('No se pudo guardar la carrera.'));
 assert.equal(await evaluate(()=>window.__workspaces.calls.filter(c=>c.method==='save-interests').length),0);
 check('Si falla la carrera no se da la configuración por completada');

 await mount('student','/dashboard',{welcomeNeeded:true,preferenceConflict:true});await until(welcome);await selectTopic('programacion');
 await clickButton('Guardar y continuar');await until(()=>has('Revisar mis intereses actuales'));
 assert.equal(await evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent==='Guardar y continuar').disabled),true);
 check('Una edición simultánea pide revisar lo guardado y evita sobrescribirlo');

 for(const width of [390,320]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:true});
  await mount('student','/dashboard',{welcomeNeeded:true,emptyCareer:true});await until(welcome);
  assert.equal(await evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true,'overflow '+width);
  await evaluate(()=>document.querySelector('.ia-interest-welcome').scrollIntoView({block:'start'}));await screenshot('bienvenida-'+width);
 }
 check('La bienvenida y sus controles caben a 390 y 320 píxeles');
 await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
 for(const route of ['/','/auth/callback','/forum']){
  await mount('student',route,{welcomeNeeded:true,emptyCareer:true});await until(welcome);
  assert.equal(await has('MI ESPACIO / ESTUDIANTE Y TUTOR'),false);
  assert.equal(await evaluate(()=>document.querySelector('#for-you-feed')!==null),false);
  await clickButton('Ahora no');await until(()=>evaluate(()=>!document.querySelector('.ia-interest-onboarding')));
  if(route==='/forum')await until(()=>has('Foro de InterAula'));else await until(()=>has('MI ESPACIO / ESTUDIANTE Y TUTOR'));
 }
 check('Inicio, callback de registro y enlaces internos pasan por la bienvenida antes de abrir su destino');
 await mount('student','/dashboard',{welcomeNeeded:true,preferencesDelayed:true});
 assert.equal(await has('MI ESPACIO / ESTUDIANTE Y TUTOR'),false);
 await until(welcome);check('Una consulta lenta no muestra el panel antes de la bienvenida');
 for(const opts of [{preferenceLoadError:true},{topicLoadError:true}]){
  await mount('student','/dashboard',{welcomeNeeded:true,...opts});await until(()=>has('Reintentar'));
  assert.equal(await has('MI ESPACIO / ESTUDIANTE Y TUTOR'),false);
  await clickButton('Reintentar');await until(welcome);await until(()=>evaluate(()=>Boolean(document.querySelector('[data-topic-id]'))));
 }
 check('Errores al preparar preferencias o catálogo permiten reintentar sin abrir el inicio');
 await mount('student','/dashboard',{welcomeNeeded:true,preferenceLoadError:true});await until(()=>has('Reintentar'));
 await clickButton('Ahora no');await until(()=>has('MI ESPACIO / ESTUDIANTE Y TUTOR'));
 check('Un fallo temporal también permite continuar sin escribir preferencias');
 await mount('student','/dashboard',{welcomeNeeded:true,preferenceConflict:true});await until(welcome);await selectTopic('programacion');await clickButton('Guardar y continuar');await until(()=>has('Revisar mis intereses actuales'));
 await clickLink('/profile?tab=interests');await until(()=>has('Mis intereses'));
 assert.equal(await evaluate(()=>Boolean(document.querySelector('.ia-interest-onboarding'))),false);
 check('La revisión de intereses ante un conflicto abre el perfil sin dejar atrapada a la cuenta');
 assert.deepEqual(exceptions,[]);
 await fs.writeFile(path.join(output,'browser-verification.json'),JSON.stringify({isolated:true,remoteWrites:false,checks,exceptions},null,2));
 console.log(JSON.stringify({passed:checks.length,exceptions:exceptions.length,output}));
}catch(error){
 await fs.writeFile(path.join(output,'browser-verification.json'),JSON.stringify({isolated:true,remoteWrites:false,checks,exceptions,error:String(error)},null,2));
 await screenshot('fallo').catch(()=>{});throw error;
}finally{socket.close();}
