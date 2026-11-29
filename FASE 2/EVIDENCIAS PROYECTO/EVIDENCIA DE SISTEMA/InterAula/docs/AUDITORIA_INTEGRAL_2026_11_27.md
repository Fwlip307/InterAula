# Auditoría y ruta de validación de InterAula

La revisión del 27 de noviembre de 2026 encontró fallos de privacidad en las políticas de actualización de mensajería, errores de validación de entradas y problemas de recuperación en materiales y contactos. Las correcciones están implementadas y probadas. La lectura remota confirmó cero perfiles DEMO y cero contenidos vinculados a esas cuentas. El 28 de noviembre el usuario confirmó mediante captura el resultado del activador: cero perfiles DEMO restantes, cuatro materias con referencias conservadas y protección SQL de mensajería activa.

El objetivo de la siguiente ronda es completar los recorridos con cuentas autorizadas y contenido de estudio propio. No se debe volver a cargar la presentación ficticia para validar el producto.

El 28 de noviembre el usuario pidió una muestra mucho menor para probar recomendaciones sin saturar los listados. Se cargó el conjunto independiente **interaula-muestra-breve-v1**: tres perfiles ficticios y tres apuntes de Python, Biología y Matemáticas, una pregunta y un proyecto con una vacante. Sus nombres llevan **[PRUEBA]**; no crea materias, acreditaciones, reseñas ni sesiones. La limpieza de los 75 perfiles anteriores sigue completada: esta muestra nueva no restaura aquellos conjuntos.

La carga está en **backend/src/scripts/smallRecommendationSample.ts**, con acciones **prepare** y **status**; requiere la configuración privada del backend y no imprime ni conserva contraseñas. El manifiesto está excluido de Git en **muestra-breve.local**. Para retirarla se dispone de **supabase/RETIRAR_MUESTRA_BREVE.sql**, que conserva materias y se detiene si encuentra interacciones con personas reales. No se debe ejecutar durante esta ronda si se quiere seguir usando la muestra.

«Para ti» ofrece solo tipos presentes en los resultados cargados. Sin resultados o con un único tipo, omite el selector. Si se oculta la última sugerencia del tipo elegido, muestra automáticamente las restantes. La vista compacta conserva tres tarjetas iniciales. La muestra permite probar cuatro coincidencias de Python, dos de Biología, tres de Matemáticas y ninguna de Java, con un observador aislado; las preferencias y ocultaciones reales pueden cambiar esos resultados. Se verificaron nueve casos de navegador y la carga repetible y retirada en PostgreSQL temporal. Con tres perfiles se prueba afinidad directa; no se fuerza un modelo K-Means sin datos suficientes.

## Primera ronda de mejoras del 28 de noviembre

La disponibilidad ahora se calcula por módulo. **Mis intereses** consulta un catálogo autenticado de temas con publicaciones o personas visibles en la comunidad elegida; no muestra todos los temas de referencia como opciones seleccionables. Conserva por separado las selecciones antiguas sin coincidencias y permite quitarlas explícitamente. La consulta reutiliza el inventario y las reglas del recomendador, sin usar K-Means ni escribir preferencias.

En Biblioteca, Foro y Proyectos, las materias, categorías, formatos, modalidades y estados de búsqueda provienen de los datos cargados del módulo. Biblioteca y Foro filtran localmente ese inventario, evitando otra descarga con cada cambio de filtro. «Mis apuntes» y «Borradores» aplican los filtros sobre los registros propios de esa sección. En Pedir apoyo, las materias de tutores proceden de ofertas verificadas; talleres y materiales tienen inventarios independientes. Un apunte con asignatura escrita pero sin ID del catálogo también puede filtrarse por su nombre.

Por elección del usuario, los formularios para crear contenido y la acreditación conservan su catálogo completo. No se elimina una selección guardada por haber perdido disponibilidad. Se verificaron **32 pruebas de backend**, **78 de frontend** y **13 casos de navegador aislado** de estos cambios, sin escribir cuentas reales. Evidencia: **available-options-browser.json**.

El bloque de acceso, perfil y configuración ya permite recuperar fallos de carga y guardado sin presentar datos vacíos como si fueran una lectura correcta. Se corrigieron:

- El regreso tras iniciar sesión: conserva módulo, pestaña, filtros y sección, también cuando la ruta pública detecta la nueva sesión. Los destinos externos y los ciclos hacia formularios de acceso se rechazan.
- Los errores de conexión en acceso, registro, Google y cambio de contraseña: liberan el formulario y muestran el error. El callback de autenticación mantiene sus reintentos y limpia el temporizador al salir.
- Una respuesta inicial de sesión atrasada no reemplaza un cierre de sesión posterior. Cambiar de cuenta desmonta las vistas anteriores para descartar borradores privados.
- La carga de perfil distingue un fallo principal de una sección secundaria no disponible. Ofrece reintento y conserva el perfil cuando fallan estadísticas, insignias u otros resúmenes. No asigna institución ni carrera por defecto.
- Las casillas de aprendizaje envían una actualización por cambio, se bloquean durante el guardado y vuelven a la selección anterior si falla. Cancelar la edición personal descarta los cambios.
- Configuración bloquea el guardado remoto si no cargó las preferencias de la cuenta; los ajustes visuales locales siguen disponibles. Las cuadrículas se ajustan a 320 píxeles.

Pasaron **76 pruebas de frontend**, compilación y **20 comprobaciones de navegador con servicios aislados**, sin escribir cuentas reales. El análisis estático no encontró errores; mantiene advertencias de componentes existentes. La evidencia está en **access-profile-browser.json** y el ejecutor en **access-profile-browser.mts**. Estas pruebas no sustituyen la entrega de correo, el OAuth externo ni el flujo completo entre dos estudiantes.

La siguiente prueba manual comienza en los casos V01–V06 de la ruta. Después siguen intereses y recomendaciones, estudio, comunidad y el ciclo de tutorías. Los casos manuales conservan su estado pendiente hasta que la persona complete el recorrido.

## Hallazgos y correcciones

| Hallazgo | Efecto reproducido | Corrección | Estado |
| --- | --- | --- | --- |
| Crítico: modificación de mensajes recibidos | Un destinatario podía cambiar el cuerpo de un mensaje mediante escritura directa a la tabla. | La migración 033 limita UPDATE a read_at y agrega una guarda de inmutabilidad. | Prueba SQL aprobada; activación remota confirmada por captura del resultado. |
| Crítico: traslado de una membresía de chat | Un participante podía trasladar su fila a otra conversación y obtener acceso a ella. | Solo last_read_at es actualizable; la identidad y conversación quedan protegidas por privilegios de columna y trigger. | Prueba SQL aprobada; activación remota confirmada por captura del resultado. |
| Alto: dependencia Zod afectada | npm audit identificó un aviso de agotamiento de memoria en la versión anterior. | Zod 4.6.7, adaptación de contratos y uso de GUID para conservar los UUID históricos aceptados por PostgreSQL. | Compilación y pruebas aprobadas; npm audit de producción sin avisos conocidos. |
| Medio: identificadores y filtros malformados | UUID inválidos devolvían 500/503; filtros anidados o duplicados provocaban TypeError. | Validación de parámetros en perfiles, apuntes, foro y proyectos; rechazo global de consultas estructuradas. | Regresiones HTTP aprobadas; deben devolver 400. |
| Medio: historial de mensajes incompleto | Después de 200 mensajes se consultaban los primeros 200 y desaparecían las respuestas nuevas al recargar. | Consulta de los últimos 200 y presentación cronológica. | Regresión aprobada con 205 mensajes. Falta navegación a mensajes anteriores. |
| Medio: búsqueda de contactos limitada | La búsqueda solo revisaba los primeros 60 perfiles y ocultaba errores como una lista vacía. | Filtro en base de datos antes del límite, valores escapados y error explícito. | Regresión aprobada. |
| Medio: un archivo ausente bloqueaba materiales | Una firma de URL fallida rechazaba Promise.all y ocultaba todo el listado de apuntes. | Se conserva el listado y se informa la indisponibilidad del archivo afectado. | Regresión aprobada con un apunte válido y un archivo ausente. |
| Medio: datos ficticios visibles | Registros cargados y simuladores mezclaban la demostración con el uso cotidiano. | Retirada de simuladores y endpoints; limpieza SQL acotada de los dos conjuntos. | Interfaz corregida; retirada remota confirmada por lectura. Se conservan cuatro materias con referencias reales. |
| Medio: construcción dependiente de descargas inestables | Docker falló por errores TLS al descargar paquetes npm. | Caché exclusiva del lockfile, verificación de integridad e instalación offline cuando está preparada. | Construcción completada con 147 paquetes verificados; contenedores saludables. |
| Prevención: contexto Docker del backend | El directorio no excluía adecuadamente archivos privados y artefactos. | .dockerignore excluye variables privadas, node_modules, dist y datos locales. | Implementado; las variables se siguen inyectando al ejecutar. |

La dependencia se actualizó por el aviso [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5). Los cambios de contratos siguen la [guía de migración de Zod](https://zod.dev/v4/changelog). Una auditoría npm sin avisos conocidos no cubre las imágenes base ni demuestra ausencia de fallos de lógica.

## Retirada de los datos ficticios

El inventario identificó **75 perfiles**: 68 placeholders antiguos y 7 cuentas de presentación. Están vinculados a 96 materiales, 24 publicaciones de foro, 69 proyectos, 112 talleres y 12 sesiones, además de preferencias y avisos. El inventario incluye contenido privado y borradores del conjunto, por lo que su cantidad puede superar lo visible en un listado público.

Se encontró una postulación de una persona real a un proyecto ficticio. El usuario autorizó expresamente retirarla con respaldo; el activador solo permite esa postulación por su identificador exacto y sigue bloqueando otras contribuciones reales. El archivo de Storage se descargó al respaldo privado y se retiró por su API.

La limpieza selecciona identidades mediante etiquetas del conjunto, dominio reservado y UUID deterministas. Conserva materias con referencias reales y aborta ante permisos elevados, medidas, mensajes mixtos u otras relaciones reales no autorizadas. No vacía tablas generales ni elimina el catálogo académico o las preferencias de personas reales.

Los respaldos están en **docs/auditoria-2026-11-27/*.local**, excluidos de Git. Los archivos de presentación anteriores son documentación histórica; no se ejecutan al iniciar Docker. Los fixtures de pruebas aisladas se conservan para verificar regresiones y no se cargan en la comunidad.

La comprobación remota del 28 de noviembre encontró cero perfiles, materiales, publicaciones, proyectos, talleres y sesiones de las cuentas identificadas; tampoco permanece la postulación autorizada. Cuatro materias conservan referencias reales y no se eliminaron. La evidencia sin datos personales está en **remote-cleanup-verification.json**.

Tras el error de relación temporal ausente, la limpieza quedó contenida en un bloque DO atómico sin tablas temporales. Se probó el archivo activador completo, su repetición y el envío separado de migración, limpieza y consulta final. El resultado remoto mostrado por el usuario confirmó **perfiles_demo_restantes=0**, **materias_demo_con_referencias_conservadas=4** y **proteccion_activada=true**. No hace falta volver a ejecutar el activador.

Queda revisar el nombre de esas cuatro materias sin eliminar sus identificadores: contienen necesidades o historial de personas reales. Una de ellas coincide con otro nombre del catálogo; no se fusionaron sus acreditaciones ni relaciones automáticamente.

## Comprobaciones

- **164 pruebas de backend**, incluyendo SQL temporal, privacidad, acreditación, reservas, reputación, proyectos y recuperación de errores.
- **71 pruebas de frontend** y **15 de machine learning**: 250 pruebas automatizadas en total.
- Compilación de ambas capas aprobada. Lint de frontend sin errores; conserva advertencias de efectos y dependencias de hooks que requieren una refactorización gradual.
- Auditoría de dependencias de producción: frontend sin avisos y backend sin avisos después de actualizar Zod.
- Navegador: 23 comprobaciones de páginas públicas y componentes modificados en 1440, 390 y 320 píxeles; estados vacíos, errores, ausencia de simuladores y selector sin duplicados. Los componentes autenticados usan servicios aislados en la pestaña y no escriben registros reales. El chat ya distingue un error de carga de una bandeja vacía.
- Las 22 comprobaciones de lectura, entradas malformadas, autenticación y CORS pasaron contra la API actualizada en Docker. Las pruebas de ataques de mensajería se ejecutaron exclusivamente en PostgreSQL temporal.
- Una consulta genérica al orientador recibió respuesta de Google Gemini. El correo permanece desactivado y sin proveedor configurado.

Las evidencias están en **docs/auditoria-2026-11-27/**. Los estados de la ruta manual comienzan pendientes: no se presenta una prueba automatizada como si fuera una tutoría real completada entre dos personas.

## Mejoras siguientes por prioridad

| Prioridad | Trabajo | Criterio de aceptación |
| --- | --- | --- |
| 1 | Completar reserva, aceptación, aula, confirmación y reseña con dos cuentas autorizadas | Persistencia correcta, permisos y avisos coherentes en ambas cuentas. |
| 2 | Normalizar las cuatro materias conservadas | Nombres sin prefijo DEMO y duplicados resueltos con trazabilidad, sin perder historial ni trasladar acreditaciones sin revisión. |
| 1 | Designar validadores y revisores | Identidad verificada, permisos mínimos, revisión independiente y responsables de atención. |
| 2 | Paginar listados e historial | Contactos, notas, proyectos y conversaciones funcionan con volúmenes mayores; se puede consultar historial anterior a los últimos 200 mensajes. |
| 2 | Reducir el coste de listados | Firma de archivos bajo demanda y contador de no leídos agregado; medir latencias antes y después. |
| 2 | Simplificar gestión de tutorías | Desde cada clase se entiende si falta aceptar, entrar, confirmar o valorar; evitar recorridos duplicados entre agenda y gestión. |
| 2 | Revisar foco y errores de formularios con estudiantes | Teclado completo, lectura clara, errores junto al campo, recuperación sin perder el trabajo y apoyos opcionales fáciles de encontrar. |
| 2 | Validar preguntas y el piloto adaptativo con docentes | Calidad de enunciados, alternativas inequívocas y criterios de dominio; no extender BKT a otras materias sin contenidos y validación propios. |
| 3 | Optimizar componentes y paquetes grandes | Separar responsabilidades de ProfileView, LearningSpace y VirtualClassroom; cargar el catálogo y PDF.js cuando hagan falta. |
| 3 | Preparar operación pública | HTTPS y dominio, correo con entrega comprobada, límites de IA, monitorización, restauración de respaldos y análisis de imágenes Docker. |

## Cómo realizar la siguiente sesión

Abrir **ruta-validacion.bat** desde la carpeta principal del repositorio. La guía muestra el orden, cuenta necesaria, acción, resultado esperado y una prueba negativa por caso. Registrar cada fallo con módulo, pasos, resultado observado, navegador y ancho de pantalla. Corregir y repetir el caso afectado antes de continuar con las dependencias siguientes.

Usar dos cuentas propias o autorizadas en navegadores separados y trabajar con necesidades de estudio auténticas. Los ensayos de sanciones, intrusión, datos masivos o manipulación de acreditaciones permanecen en bases temporales. La videollamada necesita dos dispositivos y permisos reales; el correo requiere su proveedor configurado.

## Contadores, administración y revisión académica — 28 de noviembre

Los intereses distinguen los temas seleccionados entre los disponibles del límite de 12 por apartado. Una selección guardada que deja de tener resultados se conserva y se presenta por separado, con retirada explícita. Los listados se actualizan tras aportaciones, cambios en otra pestaña, recuperación del foco y comprobaciones periódicas; la actualización no reemplaza una selección que se está editando. Crear contenido y acreditarse mantienen el catálogo completo.

El panel `/admin` reúne el catálogo paginado, sus cantidades reales y el historial de cambios. Permite crear y editar materias y temas con motivo y control de versión; conserva los identificadores y evita cambiar el significado de materias acreditadas. Administrar el catálogo y revisar acreditaciones son permisos distintos. La cuenta real indicada por el usuario recibió únicamente `catalog_admin` en metadatos administrados por el servidor; existe respaldo privado excluido de Git. No se cambió su contraseña ni se concedieron acreditaciones o permisos de revisión académica.

La administración puede designar a otra cuenta confirmada como validadora, registrando comprobación de identidad y motivo. No se permite la autodesignación ni acreditar la propia solicitud. El perfil del solicitante permite entregar el ejercicio y la defensa; el revisor comprueba el respaldo y decide con retroalimentación. Las decisiones y modificaciones usan la versión leída para impedir sobrescrituras concurrentes. La revisión inclusiva conserva su circuito de evidencia privada.

La migración `034_catalog_administration.sql` y el activador completo `supabase/ACTIVAR_ADMINISTRACION.sql` incorporan las operaciones reservadas al servidor y el historial privado. El activador conserva los datos y no asigna validadores. Su ejecución remota fue confirmada por el usuario y comprobada mediante lectura: historial, versiones de materias y temas y comprobación SQL de la cuenta administradora disponibles. La cuenta conserva únicamente administración del catálogo; no es validadora académica. Evidencia sin datos personales: `remote-administration-verification.json`. No hace falta repetir el activador.

Validación de esta entrega: **171 pruebas de backend**, **81 de frontend**, **14 comprobaciones de navegador** con servicios aislados y cinco comprobaciones de autenticación/salud de la API desplegada. Compilación y actualización de Docker aprobadas; los tres servicios están saludables. No se modificaron materias ni se aprobaron solicitudes reales durante las pruebas. Los recorridos entre dos personas y la designación de un responsable académico siguen pendientes.

## Espacios separados de administración y estudiantes — 29 de noviembre

La administración dispone de un layout propio en `/admin`, con menú visible de resumen, materias, temas de intereses, validadores e historial. La cuenta con permiso de catálogo entra directamente en este espacio al intentar abrir una ruta del portal estudiantil. No monta la navegación, el orientador ni el perfil del estudiante. Las cuentas normales conservan su portal; una URL administrativa escrita manualmente no les carga el catálogo de gestión. Los permisos se consultan en el backend y no se toman de metadatos editables del perfil.

Las rutas `/admin/reviews` y `/admin/inclusion` solo están disponibles para validadores académicos. La revisión inclusiva se separó del formulario personal: ahora es una cola con filtros y evidencia privada. Un validador sin administración de catálogo conserva el acceso a su portal estudiantil y puede abrir el espacio de revisión desde su menú de cuenta. La cuenta administradora indicada por el usuario no recibió permisos adicionales ni acreditaciones en esta entrega.

La comprobación de permisos muestra espera y reintento ante fallos, sin abrir otro espacio por defecto. Los cambios de permisos se vuelven a comprobar con la actualización del inventario. El menú móvil conserva las secciones visibles a 320 píxeles. No requiere migración SQL adicional ni cambios de cuentas.

Validación: **81 pruebas de frontend**, compilación de producción y **16 comprobaciones de navegador** usando las rutas reales con servicios aislados, sin escrituras en cuentas, catálogo o solicitudes reales. Se verificaron carga inicial, separación de portales, permisos por ruta, alta ficticia aislada, contadores, indisponibilidad de esquema, reintento, revisión inclusiva, revocación, móvil y cierre de sesión. Evidencia: `admin-workspace-browser.json`; la captura `admin-workspace-desktop.png` contiene exclusivamente cantidades de la prueba aislada.
