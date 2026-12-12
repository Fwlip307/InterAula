import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

const origin=process.env.WORKSPACE_PREVIEW_URL||'http://127.0.0.1:5186';
const debug=process.env.WORKSPACE_CDP_URL||'http://127.0.0.1:9248';
const output=path.resolve(import.meta.dirname,process.env.WORKSPACE_EVIDENCE_DIR||'../../../docs/role-areas-2026-12-12/focused-browser');
await fs.mkdir(output,{recursive:true});
assert.equal((await fetch(origin+'/tests/browser/workspaces.html')).status,200);
const tabs=await(await fetch(debug+'/json/list')).json();
const socket=new WebSocket(tabs.find(tab=>tab.type==='page').webSocketDebuggerUrl);
await new Promise(resolve=>socket.addEventListener('open',resolve,{once:true}));
let sequence=0;const pending=new Map(),checks=[],exceptions=[];
socket.onmessage=({data})=>{const message=JSON.parse(data);if(message.method==='Runtime.exceptionThrown')exceptions.push(message.params.exceptionDetails.exception?.description||message.params.exceptionDetails.text);if(message.id){const task=pending.get(message.id);pending.delete(message.id);if(task){clearTimeout(task.timer);message.error?task.reject(Error(JSON.stringify(message.error))):task.resolve(message.result);}}};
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


try {
 await send('Runtime.enable');await send('Page.enable');await send('Network.enable');
 await send('Network.setBlockedURLs',{urls:['https://*','http://localhost:3001/*','http://localhost/api/*']});
 await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
 await send('Page.navigate',{url:origin+'/tests/browser/workspaces.html'});
 await until(()=>evaluate(()=>Boolean(window.__workspaces)));
 await mount('professor','/profesor?section=history',{historyFixtures:true});
 await until(()=>has('Dictamen propio aprobado.'));
 assert.equal(await has('Dictamen ajeno'),false);
 await clickButton('Rechazados por mí (1)');await until(()=>has('Dictamen propio rechazado.'));
 assert.equal(await has('Dictamen propio aprobado.'),false);
 await fill('input[type=search]','inexistente');await until(()=>has('No hay dictámenes propios'));
 await fill('input[type=search]','Tutor');await until(()=>has('Dictamen propio rechazado.'));
 await screenshot('historial-propio');check('Historial separa dictámenes propios aprobados/rechazados y permite búsqueda');

 await mount('professor','/profesor?section=notes');
 await until(()=>has('Crear Apunte en Editor'));
 await clickButton('Crear Apunte en Editor');
 await until(()=>evaluate(()=>Boolean(document.querySelector('[contenteditable=true]'))));
 await fill('#note-editor-title','Explicación docente de algoritmos');
 await evaluate(()=>{const editor=document.querySelector('[contenteditable=true]');editor.innerHTML='<p>Explicamos una solución de programación paso a paso con ejemplos para la comunidad.</p>';editor.dispatchEvent(new Event('input',{bubbles:true}));});
 await clickButton('Publicar en Biblioteca');
 await until(()=>evaluate(()=>window.__workspaces.calls.some(call=>call.method==='create-note')));
 const note=await evaluate(()=>window.__workspaces.calls.find(call=>call.method==='create-note'));
 assert.equal(note.document.visibility,'public');assert.equal(note.document.is_draft,false);
 assert.equal(await evaluate(()=>location.pathname),'/profesor');
 await screenshot('apuntes-docentes');check('Profesor publica apuntes desde el editor existente sin salir de su panel');

 await mount('professor','/profesor?section=workshops');
 await until(()=>has('Taller académico de prueba'));
 await screenshot('talleres-docentes');
 await clickLink('/tutoring/room/00000000-0000-4000-8000-000000070120');
 await until(()=>has('TALLER · PROFESOR COLABORADOR'));
 assert.equal(await evaluate(()=>window.__workspaces.calls.some(call=>call.method==='professor-room')),true);
 assert.equal(await evaluate(()=>window.__workspaces.calls.some(call=>call.method==='private-session-request')),false);
 await screenshot('aula-profesor');check('Profesor entra al taller completo usando permiso docente y sin cargar una sesión privada');
 await mount('professor','/tutoring/room/00000000-0000-4000-8000-000000070121');
 await until(()=>has('Solo puedes entrar como profesor a un taller autorizado.'));
 assert.equal(await evaluate(()=>window.__workspaces.calls.some(call=>call.method==='private-session-request')),false);
 await clickLink('/profesor?section=workshops');await until(()=>has('Talleres programados y en vivo'));
 check('Sala privada o inexistente se rechaza y devuelve al panel docente');

 await mount('professor','/profesor?section=workshops',{roleAreasMissing:true});
 await until(()=>has('Acceso docente pendiente'));
 assert.equal(await evaluate(()=>[...document.querySelectorAll('button')].find(button=>button.textContent==='Acceso docente pendiente').disabled),true);
 assert.equal(await evaluate(()=>[...document.querySelectorAll('a')].some(link=>link.getAttribute('href')?.startsWith('/tutoring/room/'))),false);
 check('Permisos SQL pendientes muestran consulta y bloquean la entrada docente');
 await mount('admin','/tutoring/room/00000000-0000-4000-8000-000000070120');
 await until(()=>has('Tu panel de administración'));
 assert.equal(await evaluate(()=>window.__workspaces.calls.some(call=>['professor-room','private-session-request'].includes(call.method))),false);
 check('Administrador no carga talleres docentes ni tutorías privadas');

 await mount('student','/profile?tab=tutoring',{emptyInstitution:true});
 await until(()=>has('Habilitación Técnica de Tutores'));
 const accreditation=await evaluate(()=>{const section=document.querySelector('#acreditar-tutoria');return {text:section.innerText,disabled:section.querySelector('button').disabled};});
 assert.equal(accreditation.disabled,false);assert.equal(accreditation.text.includes('Completa tu carrera'),false);
 check('Carrera guardada permite iniciar acreditación aunque la institución del perfil anterior esté vacía');

 for(const width of [390,320]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:true});
  for(const section of ['workshops','history','notes']){
   await mount('professor','/profesor?section='+section,{historyFixtures:true});
   await until(()=>has(section==='workshops'?'Taller académico de prueba':section==='history'?'Dictamen propio aprobado.':'Crear Apunte en Editor'));
   assert.equal(await evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true,section+' overflow '+width);
   await screenshot(section+'-'+width);
  }
 }
 check('Nuevas secciones docentes caben en pantallas de 390 y 320 píxeles');
 assert.deepEqual(exceptions,[]);
 await fs.writeFile(path.join(output,'browser-verification.json'),JSON.stringify({checks,exceptions},null,2));
 console.log(JSON.stringify({checks:checks.length,exceptions:exceptions.length,output},null,2));
} catch(error) {
 await screenshot('failure');
 await fs.writeFile(path.join(output,'browser-failure.json'),JSON.stringify({error:String(error),checks,exceptions},null,2));
 throw error;
} finally {socket.close();}

