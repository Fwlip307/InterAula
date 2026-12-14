export const professorDestinations = [
  {section: 'overview', label: 'Resumen', description: 'Orienta el crecimiento de los tutores y organiza tu siguiente acción.', href: '/profesor'},
  {section:'forum',label:'Foro y desafíos',description:'Comparte conocimientos, plantea desafíos y acompaña las soluciones de la comunidad.',href:'/profesor?section=forum'},
  {section: 'subjects', label: 'Mallas Duoc UC', description: 'Consulta las asignaturas y sus fuentes. Administración mantiene el catálogo.', href: '/profesor?section=subjects'},
  {section: 'applications', label: 'Acompañamiento', description: 'Propón ejercicios, da retroalimentación y revisa nuevas entregas.', href: '/profesor?section=applications'},
  {section: 'tutors', label: 'Tutores', description: 'Consulta los tutores disponibles y sus materias acreditadas.', href: '/profesor?section=tutors'},
  {section: 'suspensions', label: 'Suspensiones temporales', description: 'Aplica o levanta suspensiones temporales de hasta 1 semana a estudiantes o tutores.', href: '/profesor?section=suspensions'},
  {section:'workshops',label:'Talleres en vivo',description:'Participa como profesor sin inscribirte ni ocupar cupos de estudiante.',href:'/profesor?section=workshops'},
  {section:'notes',label:'Mis apuntes',description:'Publica y mantiene tus apuntes para la comunidad.',href:'/profesor?section=notes'},
  {section: 'inclusion', label: 'Formación inclusiva', description: 'Revisa evidencias de formación y casos prácticos.', href: '/profesor?section=inclusion'},
  {section: 'history', label: 'Revisiones anteriores', description: 'Consulta los tutores y materias que aprobaste o rechazaste.', href: '/profesor?section=history'},
] as const;
