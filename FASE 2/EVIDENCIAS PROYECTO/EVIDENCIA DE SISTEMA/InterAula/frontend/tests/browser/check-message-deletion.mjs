import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

const origin=process.env.WORKSPACE_PREVIEW_URL||'http://127.0.0.1:5186';
const debug=process.env.WORKSPACE_CDP_URL||'http://127.0.0.1:9248';
const output=path.resolve(import.meta.dirname,process.env.WORKSPACE_EVIDENCE_DIR||'../../../docs/mensajeria-pruebas-2026-12-15/browser');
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

try{
 await send('Runtime.enable');await send('Page.enable');await send('Network.enable');await send('Network.setBlockedURLs',{urls:['https://*','http://localhost:3001/*','http://localhost/api/*']});
 await send('Emulation.setDeviceMetricsOverride',{width:1440,height:1000,deviceScaleFactor:1,mobile:false});await send('Page.navigate',{url:origin+'/tests/browser/workspaces.html'});await until(()=>evaluate(()=>Boolean(window.__workspaces)));
 const open=async(options={})=>{await mount('student','/messages',{messageFixtures:true,...options});await until(()=>has('Respuesta del tutor que se conserva'));};
 await open();assert.equal(await evaluate(()=>document.querySelectorAll('.ia-message-unsend').length),1);
 await clickButton('Anular envío');await until(()=>has('Anular para ambos'));await clickButton('Cancelar');assert.equal(await has('Mensaje mío para anular'),true);
 await clickButton('Anular envío');await clickButton('Anular para ambos');await until(()=>has('Se anuló el envío'));
 assert.equal(await evaluate(()=>[...document.querySelectorAll('.ia-msg-bubble')].some(e=>e.textContent==='Mensaje mío para anular')),false);assert.equal(await has('Respuesta del tutor que se conserva'),true);
 check('Anular envío aparece solo en mensajes propios, confirma y conserva el mensaje del interlocutor');
 await clickButton('Eliminar chat');await until(()=>has('Eliminar para mí'));await screenshot('confirmar-eliminar-chat');
 await clickButton('Cancelar');assert.equal(await has('Respuesta del tutor que se conserva'),true);
 await clickButton('Eliminar chat');await clickButton('Eliminar para mí');await until(()=>has('El chat se eliminó de tu cuenta.'));
 assert.equal(await evaluate(()=>document.querySelectorAll('.ia-messages-conv-btn').length),0);
 assert.equal(await evaluate(()=>location.search),'');check('Eliminar chat exige confirmación, retira el historial y limpia la selección y el enlace');
 await open({chatDeleteError:true});await clickButton('Eliminar chat');await clickButton('Eliminar para mí');await until(()=>has('No pudimos eliminar el chat.'));
 assert.equal(await has('Respuesta del tutor que se conserva'),true);await clickButton('Cancelar');
 await open({chatUnsendError:true});await clickButton('Anular envío');await clickButton('Anular para ambos');await until(()=>has('No pudimos anular el mensaje.'));
 assert.equal(await has('Mensaje mío para anular'),true);await clickButton('Cancelar');check('Errores de eliminación y anulación conservan la conversación y permiten cancelar o reintentar');
 await open({chatFeatureMissing:true});assert.equal(await evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent==='Eliminar chat').disabled),true);assert.equal(await evaluate(()=>document.querySelectorAll('.ia-message-unsend').length),0);
 check('Sin la migración instalada no se ofrecen acciones que parezcan funcionar');
 await open();await clickButton('Eliminar chat');
 assert.equal(await evaluate(()=>document.activeElement.textContent.trim()),'Cancelar');
 await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Tab',code:'Tab',modifiers:8});await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Tab',code:'Tab',modifiers:8});
 assert.equal(await evaluate(()=>document.activeElement.textContent.trim()),'Eliminar para mí');
 await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape'});await until(()=>evaluate(()=>!document.querySelector('[aria-labelledby="delete-chat-title"]')));
 check('La confirmación permite teclado, mantiene el foco y cierra con Escape');
 for(const width of [390,320]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:true});
  await open();await evaluate(()=>document.querySelector('.ia-messages-conv-btn').click());
  assert.equal(await evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true,'thread overflow '+width);
  await clickButton('Eliminar chat');assert.equal(await evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true,'dialog overflow '+width);await screenshot('mensajeria-'+width);await clickButton('Cancelar');
 }
 check('Chat, acciones y confirmaciones caben a 390 y 320 píxeles');
 assert.deepEqual(exceptions,[]);
 await fs.writeFile(path.join(output,'browser-verification.json'),JSON.stringify({isolated:true,remoteWrites:false,checks,exceptions},null,2));console.log(JSON.stringify({passed:checks.length,exceptions:exceptions.length,output}));
}catch(error){await fs.writeFile(path.join(output,'browser-verification.json'),JSON.stringify({isolated:true,remoteWrites:false,checks,exceptions,error:String(error)},null,2));await screenshot('fallo').catch(()=>{});throw error;}finally{socket.close();}
