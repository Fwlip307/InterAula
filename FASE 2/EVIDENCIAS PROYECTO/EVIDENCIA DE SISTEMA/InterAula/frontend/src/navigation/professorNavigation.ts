export const professorDestinations = [
  {section: 'overview', label: 'Resumen', description: 'Orienta el crecimiento de los tutores y organiza tu siguiente acción.', href: '/profesor'},
  {section:'forum',label:'Foro y desafíos',description:'Comparte conocimientos, plantea desafíos y acompaña las soluciones de la comunidad.',href:'/profesor?section=forum'},
  {section: 'subjects', label: 'Materias y temas', description: 'Mantén el catálogo académico y revisa las propuestas de los tutores.', href: '/profesor?section=subjects'},
  {section: 'applications', label: 'Acompañamiento', description: 'Propón ejercicios, da retroalimentación y revisa nuevas entregas.', href: '/profesor?section=applications'},
  {section: 'tutors', label: 'Tutores', description: 'Consulta los tutores disponibles y sus materias acreditadas.', href: '/profesor?section=tutors'},
  {section: 'inclusion', label: 'Formación inclusiva', description: 'Revisa evidencias de formación y casos prácticos.', href: '/profesor?section=inclusion'},
  {section: 'history', label: 'Revisiones anteriores', description: 'Consulta las solicitudes resueltas y sus dictámenes.', href: '/profesor?section=history'},
] as const;
