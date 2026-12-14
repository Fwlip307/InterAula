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
 assert.equal(await has('Gestionar usuarios'),true);
 await screenshot('resumen-administrador');check('Resumen incluye pendientes reales y acceso visible a roles');
 await clickLink('/admin?section=catalog');await until(()=>has('Programación de prueba'));
 assert.equal(await has('Temas de intereses'),false);assert.equal(await has('Propuestas de tutores'),false);
 check('El resumen abre únicamente la gestión de materias');

 const selector='.ia-admin-inline-role select';
 await mount('admin','/admin?section=validators&email=student%40isolated.example.test',{centralized:true});
 await until(()=>evaluate(selector=>document.querySelector(selector)?.value==='user',selector));
 assert.equal(await evaluate(()=>document.querySelectorAll('.ia-admin-inline-role textarea,.ia-admin-inline-role input').length),0);
 assert.equal(await evaluate(()=>document.querySelector('.ia-admin-inline-role').closest('article')?.textContent.includes('Tutor de prueba')),true);
 await screenshot('asignacion-profesor');
 const setRole=async(value)=>{await fill(selector,value);await until(()=>evaluate(value=>document.querySelector('.ia-admin-inline-role select')?.value===value&&!document.querySelector('.ia-admin-inline-role select').disabled,value));await until(()=>has('Rol actualizado.'));};
 await setRole('professor');await setRole('user');await setRole('admin');await setRole('user');
 const changes=await evaluate(()=>window.__workspaces.calls.filter(call=>call.method==='assign-role').map(call=>[call.document.expected_role,call.document.role]));
 assert.deepEqual(changes,[['user','professor'],['professor','user'],['user','admin'],['admin','user']]);
 assert.equal(await evaluate(()=>window.__workspaces.calls.filter(c=>c.method==='assign-role').every(c=>Object.keys(c.document).sort().join(',')==='email,expected_role,role')),true);
 assert.equal(await has('2 materias'),true);check('Una selección asigna y retira roles, sin motivo ni casillas y conservando acreditaciones');
 await screenshot('roles-administrador');
 for(const [options,message] of [[{unconfirmedAccount:true},'correo confirmado'],[{roleAreasMissing:true},'gestión de roles está pendiente']]){
  await mount('admin','/admin?section=users',{centralized:true,...options});await until(()=>evaluate(()=>Boolean(document.querySelector('.ia-admin-inline-role select'))));
  await fill(selector,'professor');await until(()=>has(message));
  assert.equal(await evaluate(()=>document.querySelector('.ia-admin-inline-role select').value),'user');
  assert.equal(await evaluate(()=>document.querySelector('.ia-admin-inline-role [role=alert]').closest('article').textContent.includes('Tutor de prueba')),true);
 }
 await mount('admin','/admin?section=users',{centralized:true,selfAccount:true});await until(()=>has('Tu cuenta actual'));
 assert.equal(await evaluate(()=>document.querySelectorAll('.ia-admin-inline-role select').length),0);
 check('Los errores permanecen en la tarjeta y la cuenta propia conserva su protección');
 await mount('admin','/admin?section=users',{centralized:true,roleConflict:true});await until(()=>evaluate(()=>Boolean(document.querySelector('.ia-admin-inline-role select'))));
 await fill(selector,'professor');await until(()=>has('El rol cambió.'));
 await until(()=>evaluate(()=>document.querySelector('.ia-admin-inline-role select').value==='professor'));
 assert.equal(await evaluate(()=>document.querySelector('.ia-admin-inline-role select').disabled),false);
 await setRole('admin');assert.equal(await evaluate(()=>window.__workspaces.calls.filter(c=>c.method==='assign-role').at(-1).document.expected_role),'professor');
 check('Un conflicto actualiza el rol vigente y permite volver a seleccionar sin bloquear el control');
 await mount('admin','/admin?section=users',{centralized:true,manyUsers:true,roleSaveDelayed:true});await until(()=>has('Cuenta de apoyo 14'));
 const target='select[aria-label="Cambiar rol de Tutor de prueba"]';
 await evaluate(selector=>{window.__inlineRoleControl=document.querySelector(selector);window.__inlineRoleControl.scrollIntoView({block:'center'});},target);
 const before=await evaluate(()=>scrollY);assert.ok(before>500);
 await fill(target,'professor');assert.equal(await evaluate(selector=>document.querySelector(selector).disabled,target),true);
 await until(()=>has('Rol actualizado.'));
 assert.ok(await evaluate(()=>scrollY)>=before-80);
 await evaluate(()=>window.dispatchEvent(new Event('focus')));await until(()=>evaluate(()=>window.__workspaces.calls.filter(c=>c.method==='users').length>=2));
 assert.equal(await evaluate(selector=>document.querySelector(selector)===window.__inlineRoleControl&&window.__inlineRoleControl.isConnected,target),true);
 assert.equal(await evaluate(()=>window.__workspaces.calls.filter(c=>c.method==='assign-role').length),1);
 await screenshot('rol-sin-salto-de-posicion');check('Guardar y refrescar conservan la tarjeta, el selector y la posición de una lista extensa');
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
   await until(()=>has(section==='overview'?'Lo que necesita tu atención':section==='validators'?'Tutor de prueba':'Historial de administración'));
   if(section==='validators'){await until(()=>evaluate(()=>Boolean(document.querySelector('.ia-admin-inline-role select'))));}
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
