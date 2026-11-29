import fs from 'node:fs';
import path from 'node:path';
const cases=[
 ['/api/health',200],['/api/notes',200],['/api/projects',200],['/api/forum/posts',200],['/api/profiles/catalog/subjects',200],
 ['/api/notes/not-a-uuid',400],['/api/projects/not-a-uuid',400],['/api/profiles/not-a-uuid',400],['/api/forum/posts/not-a-uuid',400],
 ['/api/notes?search[bad]=value',400],['/api/notes?search=a&search=b',400],['/api/projects?search[bad]=value',400],['/api/forum/posts?search[bad]=value',400],
 ['/api/notes/00000000-0000-4000-8000-000000099999',404],['/api/projects/00000000-0000-4000-8000-000000099999',404],
 ['/api/messages/conversations',401],['/api/verification/attempts',401,'POST'],['/api/learning-space/overview',401],
 ['/api/moderation/me',401],['/api/recommendations/feed',401],['/api/ai/orientation-chat',401,'POST'],
];
const checks=[];
for(const [url,expected,method='GET'] of cases){
 const started=Date.now();
 const response=await fetch('http://localhost'+url,{method,signal:AbortSignal.timeout(15000),...(method==='POST'?{headers:{'Content-Type':'application/json'},body:'{}'}:{})});
 let json;try{json=await response.json();}catch{}
 checks.push({url,method,expected,status:response.status,passed:response.status===expected,elapsedMs:Date.now()-started,stackExposed:!!json?.stack});
}
const cors=await fetch('http://localhost/api/health',{headers:{Origin:'https://untrusted.example.invalid'}});
checks.push({url:'/api/health',case:'untrusted-origin',expected:403,status:cors.status,passed:cors.status===403});
const result={checkedAt:new Date().toISOString(),passed:checks.every(c=>c.passed&&!c.stackExposed),checks,scope:'API real local; lecturas y peticiones no autenticadas, sin escribir registros.'};
fs.writeFileSync(path.join(import.meta.dirname,'live-api-after.json'),JSON.stringify(result,null,2));
console.log(JSON.stringify({passed:result.passed,checks:checks.length,failures:checks.filter(c=>!c.passed)}));
if(!result.passed)process.exitCode=1;
