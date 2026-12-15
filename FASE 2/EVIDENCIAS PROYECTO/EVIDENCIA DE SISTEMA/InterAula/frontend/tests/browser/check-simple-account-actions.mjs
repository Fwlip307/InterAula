import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

const origin=process.env.WORKSPACE_PREVIEW_URL||'http://127.0.0.1:5186';
const debug=process.env.WORKSPACE_CDP_URL||'http://127.0.0.1:9248';
const output=path.resolve(import.meta.dirname,process.env.WORKSPACE_EVIDENCE_DIR||'../../../docs/simple-account-actions-2026-12-14/browser');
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

try{
 await send('Runtime.enable');await send('Page.enable');await send('Network.enable');
 await send('Network.setBlockedURLs',{urls:['https://*','http://localhost:3001/*','http://localhost/api/*']});
 await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});
 await send('Page.navigate',{url:origin+'/tests/browser/workspaces.html'});await until(()=>evaluate(()=>Boolean(window.__workspaces)));
 await mount('admin','/admin?section=users',{centralized:true});await until(()=>has('Tutor de prueba'));
 await clickButton('Banear usuario');await until(()=>has('Confirmar ban'));
 assert.equal(await evaluate(()=>document.querySelector('.ia-admin-account-action select').value),'7');
 assert.equal(await evaluate(()=>document.querySelectorAll('.ia-admin-account-action textarea,.ia-admin-account-action input').length),0);
 assert.equal(await has('Motivo de'),false);
 assert.equal(await evaluate(()=>window.__workspaces.calls.some(c=>c.method==='suspend')),false);
 await screenshot('ban-solo-duracion-y-confirmacion');await clickButton('Cancelar');
 assert.equal(await evaluate(()=>window.__workspaces.calls.some(c=>c.method==='suspend')),false);
 await clickButton('Banear usuario');await clickButton('Confirmar ban');await until(()=>has('Baneado · 1 semana (7 días)'));
 const saved=await evaluate(()=>window.__workspaces.calls.find(c=>c.method==='suspend').document);
 assert.equal(saved.days,7);assert.equal(saved.confirmed,true);assert.equal('reason' in saved,false);
 assert.equal(await has('Suspensión confirmada desde la gestión de usuarios.'),false);
 check('Ban de 7 días con duración y confirmación; cancelar no actúa y no se muestra ni solicita motivo');
 await clickButton('Quitar ban');await until(()=>has('Confirmar quitar ban'));
 assert.equal(await evaluate(()=>document.querySelectorAll('.ia-admin-account-action input,.ia-admin-account-action textarea,.ia-admin-account-action select').length),0);
 await clickButton('Confirmar quitar ban');await until(()=>has('Ban retirado correctamente'));await until(()=>has('Banear usuario'));
 assert.equal(await evaluate(()=>window.__workspaces.calls.find(c=>c.method==='restore').document.confirmed),true);
 assert.equal(await evaluate(()=>window.__workspaces.calls.some(c=>c.method==='restore'&&'reason' in c.document)),false);
 check('Retirar un ban requiere solo confirmación y actualiza el estado');
 for(const [days,label] of [['1','1 día'],['30','1 mes (30 días)'],['0','Permanente']]){
  await clickButton('Banear usuario');await fill('.ia-admin-account-action select',days);await clickButton('Confirmar ban');await until(()=>has('Baneado · '+label));
  await clickButton('Quitar ban');await clickButton('Confirmar quitar ban');await until(()=>has('Banear usuario'));
 }
 check('Se conservan las duraciones disponibles y el ban sin vencimiento se puede retirar');
 await clickButton('Eliminar usuario');await until(()=>has('Eliminar usuario permanentemente'));
 assert.equal(await evaluate(()=>document.querySelectorAll('.ia-admin-account-action textarea,.ia-admin-account-action input[type=checkbox]').length),0);
 assert.equal(await evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent==='Confirmar eliminación').disabled),true);
 await fill('.ia-admin-account-action input[type=email]','otra@isolated.example.test');
 assert.equal(await evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent==='Confirmar eliminación').disabled),true);
 await fill('.ia-admin-account-action input[type=email]','student@isolated.example.test');await screenshot('eliminacion-permanente-confirmacion');await clickButton('Cancelar');
 assert.equal(await evaluate(()=>window.__workspaces.calls.some(c=>c.method==='delete-account')),false);
 await clickButton('Eliminar usuario');await fill('.ia-admin-account-action input[type=email]','student@isolated.example.test');await clickButton('Confirmar eliminación');await until(()=>has('Usuario eliminado.'));await until(()=>has('No hay cuentas que coincidan'));
 const deleted=await evaluate(()=>window.__workspaces.calls.find(c=>c.method==='delete-account').document);assert.equal(deleted.confirmed,true);assert.equal('reason' in deleted,false);
 check('Eliminación permanente confirma el correo de la cuenta, sin motivo y con cancelación disponible');
 await mount('admin','/admin?section=users',{centralized:true,banError:true});await until(()=>has('Tutor de prueba'));await clickButton('Banear usuario');await fill('.ia-admin-account-action select','30');await clickButton('Confirmar ban');
 await until(()=>has('No se pudo aplicar la suspensión.'));assert.equal(await evaluate(()=>document.querySelector('.ia-admin-account-action select').value),'30');assert.equal(await has('Baneado ·'),false);
 check('Un fallo conserva la duración elegida y no muestra un ban inexistente');
 for(const width of [390,320]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:true});
  await mount('admin','/admin?section=users',{centralized:true});await until(()=>has('Tutor de prueba'));await clickButton('Banear usuario');await until(()=>has('Confirmar ban'));
  assert.equal(await evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);await screenshot('ban-'+width);await clickButton('Cancelar');
  await clickButton('Eliminar usuario');await until(()=>has('Eliminar usuario permanentemente'));assert.equal(await evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true);await screenshot('eliminar-'+width);
 }
 check('Ban y eliminación mantienen las confirmaciones y caben en móviles de 390 y 320 px');
 assert.deepEqual(exceptions,[]);
 await fs.writeFile(path.join(output,'browser-verification.json'),JSON.stringify({isolated:true,remoteWrites:false,checks,exceptions},null,2));console.log(JSON.stringify({passed:checks.length,exceptions:exceptions.length,output}));
}catch(error){await fs.writeFile(path.join(output,'browser-verification.json'),JSON.stringify({isolated:true,remoteWrites:false,checks,exceptions,error:String(error)},null,2));await screenshot('fallo').catch(()=>{});throw error;}finally{socket.close();}
