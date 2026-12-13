import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

const origin=process.env.WORKSPACE_PREVIEW_URL||'http://127.0.0.1:5186';
const debug=process.env.WORKSPACE_CDP_URL||'http://127.0.0.1:9248';
const output=path.resolve(import.meta.dirname,process.env.WORKSPACE_EVIDENCE_DIR||'../../../docs/admin-completion-2026-12-13/browser');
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
 await send('Page.navigate',{url:origin+'/tests/browser/workspaces.html'});
 await until(()=>evaluate(()=>Boolean(window.__workspaces)));
 await mount('admin','/admin',{centralized:true});
 await until(()=>has('Lo que necesita tu atención'));
 assert.equal(await has('Gestionar roles y permisos'),true);
 await screenshot('resumen-administrador');check('Resumen incluye pendientes reales y acceso visible a roles');
 await clickLink('/admin?section=catalog&kind=proposals');await until(()=>has('Materia propuesta por un tutor'));
 check('Pendientes abre directamente la revisión de propuestas');

 await mount('admin','/admin?section=validators&email=student%40isolated.example.test',{centralized:true});
 await until(()=>has('Roles y responsabilidades'));assert.equal(await has('Aquí no se asigna ni se retira una acreditación'),true);
 await clickButton('Consultar cuenta');await until(()=>has('Rol actual: Usuario'));
 assert.equal(await evaluate(()=>[...document.querySelectorAll('button')].find(button=>button.textContent==='Guardar rol').disabled),true);
 await screenshot('asignacion-profesor');
 const setRole=async(value)=>{
  await fill('.ia-account-role-form select',value);
  await fill('.ia-account-role-form textarea','Identidad y responsabilidad verificadas para asignar esta área de la plataforma.');
  await evaluate(()=>document.querySelector('.ia-account-role-form input[type=checkbox]').click());
  await clickButton('Guardar rol');await until(()=>has('El rol quedó registrado en el historial.'));
 };
 await setRole('professor');await until(()=>has('Rol actual: Profesor'));
 await setRole('user');await until(()=>has('Rol actual: Usuario'));
 await setRole('admin');await until(()=>has('Rol actual: Administrador'));
 await setRole('user');await until(()=>has('Rol actual: Usuario'));
 const changes=await evaluate(()=>window.__workspaces.calls.filter(call=>call.method==='assign-role').map(call=>[call.document.expected_role,call.document.role]));
 assert.deepEqual(changes,[['user','professor'],['professor','user'],['user','admin'],['admin','user']]);
 assert.equal(await has('2 materias acreditadas'),true);check('Asigna y retira profesor y administrador sin conceder ni perder acreditaciones');
 await screenshot('roles-administrador');

 for(const options of [{unconfirmedAccount:true},{selfAccount:true},{roleAreasMissing:true}]){
  await mount('admin','/admin?section=validators&email=student%40isolated.example.test',{centralized:true,...options});
  await clickButton('Consultar cuenta');await until(()=>has('Rol actual:'));
  assert.equal(await evaluate(()=>[...document.querySelectorAll('button')].some(button=>button.textContent==='Guardar rol'&&!button.disabled)),false);
  assert.equal(await evaluate(()=>window.__workspaces.calls.some(call=>call.method==='assign-role')),false);
 }
 check('Cuenta propia, correo sin confirmar y permisos no disponibles bloquean asignaciones');
 await mount('admin','/admin?section=validators&email=student%40isolated.example.test',{centralized:true,roleConflict:true});
 await clickButton('Consultar cuenta');await until(()=>has('Rol actual: Usuario'));
 await fill('.ia-account-role-form textarea','Identidad comprobada y responsabilidad revisada para acompañar a los tutores.');
 await evaluate(()=>document.querySelector('.ia-account-role-form input[type=checkbox]').click());
 await clickButton('Guardar rol');await until(()=>has('El rol cambió; vuelve a consultar la cuenta.'));
 assert.equal(await evaluate(()=>[...document.querySelectorAll('button')].find(button=>button.textContent==='Guardar rol').disabled),true);
 check('Un cambio concurrente conserva la decisión sin reenviar permisos hasta consultar de nuevo');

 await mount('admin','/admin?section=users',{centralized:true});await until(()=>has('Tutor de prueba'));
 await fill('.ia-admin-section select','professor');
 await until(()=>evaluate(()=>window.__workspaces.calls.some(call=>call.method==='users'&&call.document.role==='professor')));
 check('Directorio permite filtrar por rol usando consultas paginadas');

 await mount('admin','/admin?section=history&kind=account_role',{centralized:true,historyPages:true});
 await until(()=>has('Identidad comprobada para acompañar académicamente'));
 assert.equal(await has('Usuario → Profesor'),true);assert.equal(await has('Cuenta: Tutor de prueba'),true);
 await screenshot('historial-administrador');
 await clickButton('Siguiente');await until(()=>evaluate(()=>window.__workspaces.calls.some(call=>call.method==='admin-history'&&call.document.page===2)));
 await fill('.ia-admin-filters input[type=search]','inexistente');await until(()=>has('No hay cambios que coincidan'));
 await fill('.ia-admin-filters input[type=search]','');await until(()=>has('Identidad comprobada para acompañar académicamente'));
 await fill('.ia-admin-filters input[type=date]','2026-12-31');
 await evaluate(()=>{const inputs=document.querySelectorAll('.ia-admin-filters input[type=date]');const input=inputs[1];Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,'2026-12-01');input.dispatchEvent(new Event('input',{bubbles:true}));});
 await until(()=>has('La fecha inicial debe ser anterior o igual a la final.'));
 check('Historial presenta responsable y cambio de rol, con búsqueda, paginación y fechas válidas');

 await mount('admin','/admin?section=incidents&status=appealed',{centralized:true});await until(()=>has('Mostrar incidencias'));
 assert.equal(await has('No hay incidencias en esta lista.'),true);
 await fill('.ia-support select','pending');await until(()=>has('Perfil · Otro motivo'));
 check('Reportes distingue casos por atender y apelaciones dentro del panel');

 for(const width of [390,320]){
  await send('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:true});
  for(const section of ['overview','validators','history']){
   await mount('admin',section==='overview'?'/admin':'/admin?section='+section+'&email=student%40isolated.example.test',{centralized:true});
   await until(()=>has(section==='overview'?'Lo que necesita tu atención':section==='validators'?'Roles y responsabilidades':'Historial de administración'));
   if(section==='validators'){await clickButton('Consultar cuenta');await until(()=>has('Rol actual: Usuario'));}
   assert.equal(await evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),true,section+' overflow '+width);
   await screenshot(section+'-'+width);
  }
 }
 check('Resumen, roles e historial caben en móviles de 390 y 320 píxeles');
 assert.deepEqual(exceptions,[]);
 await fs.writeFile(path.join(output,'browser-verification.json'),JSON.stringify({isolated:true,remoteWrites:false,checks,exceptions},null,2));
 console.log(JSON.stringify({passed:checks.length,exceptions:exceptions.length,output}));
}catch(error){
 await fs.writeFile(path.join(output,'browser-verification.json'),JSON.stringify({isolated:true,remoteWrites:false,checks,exceptions,error:String(error)},null,2));
 await screenshot('fallo').catch(()=>{});throw error;
}finally{socket.close();}
