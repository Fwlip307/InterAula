import crypto from 'node:crypto';

export const SMALL_SAMPLE_SET='interaula-muestra-breve-v1';
export const SMALL_SAMPLE_AUTHORS=[
  {topic:'python',name:'Python',person:'Alex',email:'muestra.python@interaula.example.invalid'},
  {topic:'biology',name:'Biología',person:'Sam',email:'muestra.biology@interaula.example.invalid'},
  {topic:'mathematics',name:'Matemáticas',person:'Dani',email:'muestra.mathematics@interaula.example.invalid'},
] as const;
export type SmallSampleTopic=typeof SMALL_SAMPLE_AUTHORS[number]['topic'];
export function smallSampleId(label:string):string {
  const bytes=crypto.createHash('sha256').update(SMALL_SAMPLE_SET+':'+label).digest().subarray(0,16);
  bytes[6]=(bytes[6]&15)|64;bytes[8]=(bytes[8]&63)|128;
  const hex=bytes.toString('hex');return `${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`;
}
export function smallSampleRows(authors:Record<SmallSampleTopic,string>) {
  const notes=[
    ['python','Primeros pasos con Python','Variables y una salida por pantalla.','<h2>Python en dos pasos</h2><ol><li>Guarda un valor: <code>nombre = "Alex"</code>.</li><li>Muéstralo: <code>print(nombre)</code>.</li></ol><p>Prueba cambiar el nombre y anticipa qué aparecerá.</p>'],
    ['biology','Biología: reconocer una célula','Membrana, citoplasma y material genético.','<h2>Una célula, tres referencias</h2><ul><li>La membrana delimita la célula.</li><li>El citoplasma contiene estructuras y permite procesos celulares.</li><li>El material genético contiene información hereditaria.</li></ul><p>Dibuja una célula sencilla y señala estas referencias.</p>'],
    ['mathematics','Matemáticas: una ecuación paso a paso','Resolver 2x + 4 = 10 con una comprobación final.','<h2>Resolver y comprobar</h2><ol><li>Resta 4 en ambos lados: 2x = 6.</li><li>Divide ambos lados por 2: x = 3.</li><li>Comprueba: 2 × 3 + 4 = 10.</li></ol>'],
  ] as const;
  return {
    profiles:SMALL_SAMPLE_AUTHORS.map(a=>({id:authors[a.topic],display_name:`[PRUEBA] ${a.person} · ${a.name}`,first_name:`[PRUEBA] ${a.person}`,last_name:a.name,bio:`Perfil ficticio para probar recomendaciones de ${a.name}. No es un tutor acreditado ni una persona disponible para clases reales.`,available_for_tutoring:false,available_for_projects:true})),
    recommendation_preferences:SMALL_SAMPLE_AUTHORS.map(a=>({user_id:authors[a.topic],personalization_enabled:true,discoverable:true})),
    user_topic_interests:SMALL_SAMPLE_AUTHORS.map(a=>({user_id:authors[a.topic],topic_id:a.topic,intent:'interest'})),
    academic_notes:notes.map(([topic,title,summary,body])=>({id:smallSampleId('note:'+topic),author_id:authors[topic],subject_name:SMALL_SAMPLE_AUTHORS.find(a=>a.topic===topic)!.name,title:'[PRUEBA] '+title,summary:'Ejemplo ficticio para probar la aplicación. '+summary,content_html:'<p><strong>Muestra ficticia de InterAula.</strong> Este material solo sirve para probar el recorrido de la aplicación.</p>'+body,tags:[SMALL_SAMPLE_SET,topic],visibility:'public',is_draft:false,source_type:'editor'})),
    forum_posts:[{id:smallSampleId('post:python'),author_id:authors.python,title:'[PRUEBA] ¿Cómo mostrar una variable en Python?',description:'Pregunta ficticia para recorrer el foro: si nombre contiene "Alex", ¿qué muestra print(nombre)? No representa una consulta de una persona real.',category:'Tecnología',tags:[SMALL_SAMPLE_SET,'python']}],
    projects:[{id:smallSampleId('project:python-math'),owner_id:authors.python,title:'[PRUEBA] Calculadora de estudio con Python',short_description:'Proyecto ficticio pequeño para practicar Python y matemáticas.',description:'Ejemplo para explorar proyectos y postulaciones. Proponemos una calculadora de ecuaciones sencillas con Python. No es una convocatoria real.',category:'Tecnología',technologies:['Python'],tags:[SMALL_SAMPLE_SET,'python','mathematics'],status:'open',visibility:'public',modality:'online',max_members:3}],
    project_positions:[{id:smallSampleId('position:python'),project_id:smallSampleId('project:python-math'),title:'[PRUEBA] Practicar Python',description:'Vacante ficticia para recorrer el formulario de postulación; no es una oferta real.',skills_required:['Python'],slots:2,status:'open'}],
  };
}
