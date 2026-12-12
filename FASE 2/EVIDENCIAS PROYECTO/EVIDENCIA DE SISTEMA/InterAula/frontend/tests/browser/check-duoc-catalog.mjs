import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

const origin=process.env.WORKSPACE_PREVIEW_URL||'http://127.0.0.1:5186';
const debug=process.env.WORKSPACE_CDP_URL||'http://127.0.0.1:9248';
const output=path.resolve(import.meta.dirname,process.env.WORKSPACE_EVIDENCE_DIR||'../../../docs/duoc-catalog/browser');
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
 await send('Page.navigate',{url:origin+'/tests/browser/workspaces.html'});
 await until(()=>evaluate(()=>Boolean(window.__workspaces)));
 for(const width of [1440,390]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:width<500});
  await mount('admin','/admin?section=catalog');
  await until(()=>has('Catálogo de materias'));
  await evaluate(()=>document.querySelector('details summary').click());
  await until(()=>has('Mallas y asignaturas Duoc UC'));
  assert.equal(await evaluate(()=>document.querySelector('#duoc-school').options.length),9);
  check('Escuelas Duoc UC disponibles a '+width+' px');
  await fill('#duoc-school','informatica-telecomunicaciones');
  await until(()=>evaluate(()=>[...document.querySelector('#duoc-career').options].some(option=>option.value==='duoc_050-ing-informatica-dessoftware')));
  await fill('#duoc-career','duoc_050-ing-informatica-dessoftware');
  await fill('#duoc-subject-search','FPY1101');
  await until(()=>evaluate(()=>document.querySelector('#duoc-curriculum-title').closest('section').querySelectorAll('article').length===1));
  assert.ok(await has('FUNDAMENTOS DE PROGRAMACIÓN'));
  assert.equal(await evaluate(()=>new URL(document.querySelector('#duoc-curriculum-title').closest('section').querySelector('a').href).hostname),'malla.duoc.cl');
  check('Búsqueda por carrera y código con enlace oficial a '+width+' px');
  assert.equal(await evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
  await evaluate(()=>document.querySelector('#duoc-curriculum-title').scrollIntoView({block:'start'}));
  await screenshot('mallas-duoc-'+width);
  await mount('student','/community');
  await until(()=>has('Todo Duoc UC'));
  assert.equal(await evaluate(()=>document.querySelector('input[readonly]').value),'Duoc UC');
  assert.equal(await evaluate(()=>document.querySelector('input[readonly]').disabled),true);
  assert.deepEqual(await evaluate(()=>[...document.querySelectorAll('input[name="community-scope"]')].map(input=>input.value)),['all','campus','nearby']);
  const campus=await evaluate(()=>document.querySelector('select').options[1].value);
  await fill('select',campus);
  await clickButton('Guardar mi comunidad');
  await until(()=>has('Guardamos tu comunidad'));
  assert.equal(await evaluate(()=>window.__workspaces.calls.find(call=>call.method==='community-save').document.institutionId),'ies_111');
  assert.equal(await evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
  check('Comunidad Duoc UC fija y guardado por sede a '+width+' px');
  if(width===390)await screenshot('comunidad-duoc-movil');
  await mount('student','/profile?tab=personal&edit=true');
  await until(()=>evaluate(()=>Boolean(document.querySelector('#institution'))));
  assert.equal(await evaluate(()=>document.querySelector('#institution').value),'Duoc UC');
  assert.equal(await evaluate(()=>document.querySelector('#institution').readOnly),true);
  assert.equal(await evaluate(()=>document.querySelector('#institution').disabled),true);
  check('Perfil con institución Duoc UC fija a '+width+' px');
 }
 assert.deepEqual(exceptions,[]);
 await fs.writeFile(path.join(output,'browser-verification.json'),JSON.stringify({isolated:true,remoteWrites:false,checks,exceptions},null,2)+'\n');
 console.log(JSON.stringify({passed:checks.length,exceptions:exceptions.length,output}));
}catch(error){
 await fs.writeFile(path.join(output,'browser-verification.json'),JSON.stringify({isolated:true,remoteWrites:false,checks,exceptions,error:String(error)},null,2)+'\n');
 throw error;
}finally{socket.close();}
