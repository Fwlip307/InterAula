# InterAula — Aprendizaje colaborativo para Duoc UC

**Datos simulados por materia — 15 de diciembre:** se cargó un conjunto marcado
como prueba para Cálculo Diferencial, Programación de Algoritmos y Programación de
Base de Datos, con tres ejemplos principales por materia y módulo. Incluye apuntes,
PDF, foro y desafíos, proyectos, rutas, tareas, tutorías, talleres, chats, avisos y
reportes vinculados a las cuatro cuentas QA. Se validaron 319 registros base y sus
flujos en PostgreSQL aislado y pasaron 21 comprobaciones sobre las API reales.
Se conservaron 1.595 registros anteriores. Las tutorías respetan sus tiempos mínimos
y no se inventaron reseñas. Las reglas de palabras de prueba están desactivadas.
La migración 044 de chats ya figura activa en Supabase. [Guía del conjunto](docs/DATOS_SIMULADOS_3_MATERIAS_2026_12_15.md).


**Cuentas de pruebas y acciones de chat — 15 de diciembre:** se prepararon un tutor,
dos alumnos y un profesor, con accesos privados excluidos de Git. El tutor tiene una
acreditación simulada en Programación de Algoritmos, identificada como prueba en
la entrega y el dictamen. La mensajería incorpora «Eliminar chat para mí» y
«Anular envío» de mensajes propios, ambas con confirmación. La actualización
[044](supabase/migrations/044_direct_chat_deletion.sql) debe ejecutarse en Supabase
para habilitarlas; mientras tanto permanecen deshabilitadas. El historial del
interlocutor se conserva al eliminar un chat y los mensajes nuevos hacen reaparecer
la conversación. Se probaron RLS, permisos, el esquema completo y la repetición
de la migración, además de confirmaciones, errores y diseño móvil.
[Recorrido de módulos y activación](docs/PRUEBAS_MODULOS_2026_12_15.md).


**Bienvenida antes del inicio — 15 de diciembre:** carrera e intereses se presentan
en una pantalla independiente antes de cargar el panel, sus menús y las sugerencias.
El paso se aplica a cuentas de estudiante/tutor sin preferencias, incluido el regreso
desde confirmación de correo o Google y los enlaces internos. «Guardar y continuar»
o «Ahora no» abre el destino previsto; la revisión de un conflicto permite ir al perfil.
Los errores ofrecen reintento y salida, y las cuentas con preferencias guardadas
entran directamente. Los paneles de administrador y profesor conservan su flujo.
Verificación: 93 pruebas de frontend y 19 comprobaciones de navegador aisladas, sin
escrituras en cuentas reales. [Bienvenida](docs/intereses-antes-del-inicio-2026-12-15/browser/browser-verification.json),
[roles e inicio público](docs/intereses-antes-del-inicio-2026-12-15/roles/browser-verification.json).


**Bienvenida de intereses — 14 de diciembre:** al ingresar al espacio de estudiante
o tutor, las cuentas sin preferencias pueden elegir carrera y hasta 12 temas, o
continuar con «Ahora no». El catálogo completo también está disponible en el
perfil, aunque aún no haya contenido sobre un tema. Compartir intereses es opcional
y está desactivado inicialmente. Guardarlos actualiza «Para ti» mediante las API
existentes, sin tablas ni migraciones nuevas. Las preferencias previas y la
desactivación de personalización se respetan. La carrera queda en el perfil; los
temas alimentan la afinidad y el modelo K-means existente cuando hay suficientes
perfiles públicos y grupos útiles. [Pruebas de navegador](docs/intereses-bienvenida-2026-12-14/browser/browser-verification.json).


**Usuarios: duración y confirmación — 14 de diciembre:** se retiraron los motivos
manuales al banear, quitar bans y eliminar cuentas. El servidor conserva el historial
automático. La eliminación permanente confirma el correo seleccionado. Entrar al
inicio con sesión abre el panel del rol; la portada sigue disponible sin sesión.

**El panel sigue al rol de la sesión — 14 de diciembre:** las sesiones abiertas
comprueban el rol vigente cada 10 segundos mientras la pestaña está visible y
vuelven a consultar permisos al regresar a la pestaña, recuperar la conexión o
renovar el token. Un cambio redirige al panel correspondiente sin cerrar sesión;
las pestañas ocultas evitan la consulta periódica.

**Roles con una selección — 14 de diciembre:** cada cuenta tiene un selector
Cambiar rol en su propia tarjeta. Guarda automáticamente sin motivo ni casillas;
el servidor registra el historial. La lista conserva su posición al guardar y
actualizar datos, y los errores se muestran en la misma tarjeta.

**Foro del profesor — 14 de diciembre:** un único botón Crear permite elegir
pregunta, duda, debate, aporte o desafío. Las publicaciones propias muestran
Editar y Eliminar; se pueden crear más publicaciones y ampliar los enlaces de
apoyo de los desafíos. Los desafíos con propuestas conservan sus aportes mediante
el cierre de participación. Este ajuste utiliza las operaciones existentes y no
requiere una migración SQL nueva.

**Gestión de usuarios unificada — 14 de diciembre:** el menú reúne Usuarios y
Roles en **Usuarios**, con las acciones Editar rol y Eliminar usuario. No se editan
datos personales. Materias incorpora eliminación de registros sin uso. Para activar
los borrados debe instalarse `backend/sql/043_admin_deletions.sql` en Supabase;
el script solo agrega operaciones y no elimina registros al instalarse. Hasta
entonces, la interfaz desactiva los botones de eliminación y conserva la edición
de roles. El historial registra los borrados atómicamente, y las dependencias
protegen acreditaciones, expedientes, archivos y contribuciones de otras personas.

**Catálogo simplificado — 14 de diciembre:** Administración muestra únicamente
«Materias» para buscar, agregar y editar asignaturas y consultar las mallas Duoc.
Se retiraron las pestañas de temas y propuestas y sus accesos del resumen. Los
22 intereses se conservan para personalización; el envío de propuestas de catálogo
se retiró de la aplicación y las API antiguas responden 410 al intentar enviarlas
o editar temas. No había propuestas pendientes al realizar el ajuste. Los datos
históricos permanecen guardados y no se requiere una migración nueva.

**Catálogo y limpieza — 14 de diciembre:** se aclaran las responsabilidades de
Materias, Temas de interés y Propuestas de tutores. Se retiraron de Supabase cuatro
materias DEMO, tres cuentas ficticias y su material, proyecto e hilo de prueba;
la retirada del hilo con una respuesta real contó con autorización explícita.
Quedan 1.462 materias y 22 temas. Se conservaron las cuentas reales, las tres rutas
y sus doce etapas, incluida la ruta al 50 %. La verificación comparó 1.606 registros
conservados con el respaldo y confirmó cero registros visibles marcados como
DEMO/PRUEBA. Se bloqueó la creación de nuevos nombres de catálogo con esas marcas
y se retiraron conexiones y componentes de demostración del cliente. Respaldos
privados excluidos de Git en `docs/cleanup-2026-12-14/*.local`; resultado verificable
en [verification.json](docs/cleanup-2026-12-14/verification.json).
[Catálogo y alcance de la limpieza](docs/CATALOGO_DUOC_UC.md).

**Foro por responsabilidades — 14 de diciembre:** el profesor conserva participación,
creación de desafíos y evaluación de sus propuestas. El administrador usa
«Moderación del foro» para consultar y retirar contenido con confirmación, motivo,
versión e historial; la API ya bloquea sus publicaciones, comentarios, votos y
decisiones académicas. La migración [042](supabase/migrations/042_forum_professors_and_admin_moderation.sql)
está probada y **pendiente de ejecutar en Supabase**: habilita las retiradas y
protege también escrituras directas. Hasta instalarla, la vista administrativa
permite consultar y mantiene las retiradas deshabilitadas. No agrega tablas ni
borra contenido por instalación. [Detalle y activación](docs/ADMINISTRADOR_2026_12_13.md).

**Administrador — 13 de diciembre:** roles y permisos con consulta exacta de cuenta,
confirmación de identidad y retirada de responsabilidades; directorio filtrado por
rol y acreditación de tutor; resumen de pendientes e historial paginado con
responsables, motivos y cambios de rol. Se conservan catálogo, propuestas,
suspensiones, filtro público de palabras, reportes, apelaciones y foro. No se
agregan tablas ni migraciones: Supabase ya tiene la versión 41 de permisos activa,
verificada por lectura. Guía, archivos y evidencias: [Panel de administrador](docs/ADMINISTRADOR_2026_12_13.md).

**Reorganización de roles — 12 de diciembre (041 confirmada el 13 de diciembre):** el administrador
gestiona materias, temas y propuestas; el profesor conserva acreditaciones y foro,
consulta tutores sin solicitar sesiones, publica sus propios apuntes, revisa sus
dictámenes y accede a talleres como colaborador sin inscripción ni cupos. Las mallas
Duoc del profesor son de consulta. El estudiante puede iniciar acreditación con su
carrera guardada, sin tener que ingresar una institución. No se agregan tablas ni
se reasignan cuentas. La migración 041 fue probada con PostgreSQL embebido, incluida
su repetición. El 13 de diciembre se confirmó por lectura que la versión 41 ya
está instalada en Supabase; esta intervención no ejecutó DDL remoto. Auditoría, archivos, matriz,
pruebas y activación: [Roles y permisos](docs/ROLES_Y_PERMISOS_2026_12.md).

Las entradas fechadas más abajo describen entregas anteriores; la reorganización
actual sustituye la asignación anterior del catálogo al profesor.

**Enfoque Duoc UC — 12 de diciembre:** catálogo exclusivo de Duoc, 9 escuelas,
91 carreras del índice público y 96 mallas al incluir especializaciones. Se
extrajeron 1.429 nombres de asignatura con códigos y fuentes; Supabase conserva
45 materias anteriores y suma 1.421 nuevas, para un total de 1.466. El perfil
utiliza Duoc UC como institución fija, la comunidad se organiza por sedes y el
profesor puede explorar las mallas. Usuarios, roles y acreditaciones se conservan.
[Fuentes, cobertura e importación](docs/CATALOGO_DUOC_UC.md).

**Foro y desafíos — 4 de diciembre (SQL 039 pendiente):** profesores y administradores incorporan «Foro y desafíos» dentro de sus propios paneles. Comparten el foro con estudiantes: preguntas, debates, respuestas y votos en publicaciones. Los desafíos reutilizan `forum_posts` y sus propuestas y comentarios reutilizan `forum_replies`; no se añaden tablas. Incluyen materia, categoría, dificultad, fecha límite opcional, hasta cinco enlaces públicos HTTPS, propuestas con razonamiento, debate por propuesta, retroalimentación y múltiples soluciones destacadas. El responsable y los administradores gestionan estados abierto, en revisión, resuelto y cerrado. Se impide destacar una solución propia y se conservan las propuestas destacadas y los desafíos con aportes. Este reconocimiento no concede acreditaciones de tutor.

Para habilitar las escrituras del personal y los desafíos, ejecutar [ACTIVAR_FORO_Y_DESAFIOS.sql](supabase/ACTIVAR_FORO_Y_DESAFIOS.sql) sobre una base con 038 instalada. El permiso de foro excluye el bloqueo por pertenecer al personal, pero respeta restricciones reales de comunidad y cuenta; otras áreas conservan sus permisos. Se verificó por lectura que los roles centralizados están instalados y que 039 aún falta. La instalación admite repetición y no carga desafíos de ejemplo ni altera publicaciones existentes. Se respaldaron los datos actuales del foro en un archivo privado `*.local`, excluido de Git. Para futuras delegaciones existe `admin_set_challenge_publisher`, reservada al servidor y auditada; actualmente la creación queda habilitada por defecto para profesores y administradores. Evidencias: `docs/forum-challenges-2026-12-04/`.

**Roles y limpieza — 4 de diciembre (activación remota pendiente):** se preparó una autoridad de permisos en `user_access`, con las áreas usuario, profesor y administrador. Las acreditaciones siguen siendo por materia. Profesores y revisores se conservan como vistas de compatibilidad, sin tablas de permisos paralelas; el administrador incorpora gestión de roles y revisión de reportes y apelaciones. La migración reduce el esquema observado de 53 a 51 tablas físicas y retira cuatro campos antiguos. La lectura conserva recibos por mensaje y archiva los cursores previos. Los apuntes nuevos guardan HTML como texto principal y generan Markdown para las respuestas y exportaciones; se mantienen los metadatos de presentaciones y la lectura de apuntes históricos.

**Aplicación sobre una base con 036 instalada:** ejecutar [ACTIVAR_ROLES_Y_LIMPIEZA.sql](supabase/ACTIVAR_ROLES_Y_LIMPIEZA.sql) en el SQL Editor. Reúne 037 y 038 en una transacción y admite repetición sin volver a importar roles desde Auth. Aborta si hay cuestionarios o campos antiguos con datos por migrar, o revisores delegados que requieren una decisión. Se creó un respaldo local privado de los datos afectados; no sustituye una copia completa de Supabase. Para regenerarlo: desde `backend`, ejecutar `node --import tsx src/scripts/prepareRoleMigration.ts`. El archivo `*.local` queda excluido de Git. Mientras falte la activación, la aplicación conserva los permisos anteriores y muestra la revisión administrativa de reportes pendiente. No reejecutar activadores de versiones anteriores después de instalar 037. Evidencias y prevalidación: `docs/database-cleanup-2026-12-04/`.

**Catálogo académico y desarrollo de tutores — 30 de noviembre:** cada cuenta utiliza un solo espacio: usuario y tutor en `/dashboard`, profesor en `/profesor` o administrador en `/admin`. Administración conserva usuarios, designación de profesores, suspensiones, filtro de palabras e historial. El profesor organiza materias y temas, revisa propuestas de tutores y acompaña sus ejercicios y nuevas entregas. El perfil personal incorpora «Mi desarrollo como tutor», con pasos basados en acreditaciones, correcciones y valoraciones reales. Los tutores acreditados pueden proponer contenidos y mejorarlos con la orientación docente; incorporar una propuesta no acredita al autor. Catálogo y propuestas conservan versiones, revisión independiente e historial. La cuenta Nazario fue designada como profesor mediante la función auditada existente, sin alterar contraseña ni acreditaciones.

**Activación:** se verificó por lectura que convivencia (035) ya está habilitada en Supabase. Falta la migración académica 036: ejecutar [ACTIVAR_AREA_ACADEMICA.sql](supabase/ACTIVAR_AREA_ACADEMICA.sql) en el SQL Editor sobre una base con migraciones hasta 034; reúne 035 y 036 en una transacción y admite repetición. No asigna roles ni concede acreditaciones. Mientras falte, el profesor puede consultar el catálogo y acompañar solicitudes existentes, pero no crear/editar contenidos ni tramitar propuestas. El filtro sigue limitado a contenido público de foro, proyectos, recursos y talleres; excluye mensajes privados e interior de archivos y no suspende automáticamente. El catálogo todavía es compartido: no hay asignación por institución o especialidad. Verificadas 186 pruebas de backend, 86 de frontend y 43 comprobaciones de navegador aisladas, incluidas vistas de 320 y 390 px. Evidencias en `docs/workspaces-2026-11-30/`; reproductor en `frontend/tests/browser/check-workspaces.mjs`.

**Espacios separados de administración y estudiantes — 29 de noviembre:** `/admin` tiene menú y diseño propios; las cuentas administradoras entran directamente a gestión y las cuentas normales conservan su portal. La revisión académica e inclusiva tiene secciones propias según el permiso. Verificadas 81 pruebas de frontend y 16 comprobaciones de navegador con servicios aislados. No requiere otro script SQL. [Alcance y evidencia](docs/AUDITORIA_INTEGRAL_2026_11_27.md).

**Administración del catálogo y contadores — 28 de noviembre:** intereses con cantidades disponibles y límite separados, actualización de inventario y panel `/admin` con permisos de catálogo y revisión académica independientes. Incluye entrega de ejercicios, control de versiones e historial privado. Activación de [ACTIVAR_ADMINISTRACION.sql](supabase/ACTIVAR_ADMINISTRACION.sql) confirmada y verificada por lectura en Supabase; la cuenta administradora aún no tiene permiso de validador académico. [Informe y alcance](docs/AUDITORIA_INTEGRAL_2026_11_27.md).

**Auditoría del 27 de noviembre, activación confirmada el 28:** correcciones de privacidad de mensajería, validación, historial, archivos ausentes y dependencias. Simuladores retirados de la interfaz; limpieza remota verificada con cero perfiles DEMO y cero contenidos vinculados. La captura del resultado SQL confirma `proteccion_activada=true`; no hace falta repetir el activador. Se conservan cuatro materias con referencias reales, cuyos nombres y duplicados quedan pendientes de normalizar sin perder historial. [Informe y pendientes](docs/AUDITORIA_INTEGRAL_2026_11_27.md). Abrir `ruta-validacion.bat` en la raíz del repositorio para seguir la [ruta de pruebas por módulo](docs/auditoria-2026-11-27/RUTA_VALIDACION.html). La presentación del 17 de noviembre queda como documentación histórica y no debe volver a cargarse para validar la aplicación.

**Alertas de clases — 16 de noviembre:** avisos para estudiantes y tutores, talleres, recordatorios automáticos de 24 horas/1 hora y correo opcional mediante una cola privada con reintentos. El envío por Resend queda desactivado hasta configurar remitente, clave privada y URL pública HTTPS. Activación de supabase/ACTIVAR_ALERTAS_DE_CLASES.sql confirmada y estructura comprobada; recordatorios internos activos. [Uso y configuración paso a paso](docs/ALERTAS_Y_CORREOS.md).

**Medidas de convivencia — 16 de noviembre:** advertencias y strikes por hechos confirmados, restricciones por materia/tutorías/comunidad/cuenta, vencimientos y apelación independiente. Incluye «Mis medidas», guardas SQL/API y cancelación informada de reservas afectadas. **219 pruebas aprobadas**, navegador y Docker verificados. Activación remota confirmada y estructura comprobada sin leer registros; responsables reales pendientes de designar. [Reglas, uso y activación](docs/MEDIDAS_DE_CONVIVENCIA.md).

**Incidencias y avisos — 16 de noviembre:** centro privado de reportes, revisión con permisos propios, apelación independiente y bandeja interna con avisos transaccionales de tutorías/incidencias. **216 pruebas aprobadas** y recorrido visual completo. Activación de supabase/ACTIVAR_INCIDENCIAS_Y_AVISOS.sql confirmada y estructura verificada; responsables de revisión pendientes de designar. [Uso, activación y alcance](docs/INCIDENCIAS_Y_AVISOS.md).

**Reputación verificable — 16 de noviembre:** cierre con asistencia o confirmación de ambos participantes, hitos de trayectoria preservados y reconocimientos de calidad de los últimos 90 días. Activación de Supabase confirmada y estructura comprobada sin leer registros. **213 pruebas aprobadas**, navegador y Docker verificados. [Uso, reglas y límites](docs/REPUTACION_Y_SESIONES_VALIDAS.md).

InterAula es una plataforma integral de tutorías universitarias, aprendizaje colaborativo neuroinclusivo (DUA) y acreditación docente entre pares. El sistema opera bajo una arquitectura desacoplada de **Frontend** (React 19 + TypeScript + Vite) y **Backend REST propio** (Node.js + Express + TypeScript + Zod), respaldada por servicios cloud en **PostgreSQL (Supabase)** para persistencia y almacenamiento de archivos privados.

**Revisión integral del 15 de noviembre de 2026:** corregidos el ciclo de cierre de tutorías, las valoraciones multicriterio de 1–10, las materias acreditadas en gestión/perfil público, los enlaces de agenda, búsquedas fuera de orden y estados de error. Se verificaron 179 pruebas automáticas, 35 rutas internas y 6 públicas; Docker actualizado y estructura de 19 tablas/vistas remotas comprobada sin leer registros. [Informe, matriz de módulos y pendientes](docs/PULIDO_Y_VALIDACION.md).

**Actualización del 16 de noviembre de 2026:** aplicación recuperada tras un borrado accidental de 482 archivos. «Para ti» ahora combina afinidad explícita, **K-Means de intereses públicos** y preferencias de institución/sede/comuna. Incluye un ejemplo aislado para comparar temas y cercanía, sin crear registros. El buscador de tutores conserva su K-Means de valoraciones. Se verificaron **210 pruebas automáticas**, navegador y comunicación entre contenedores. [Uso, arquitectura, restauración y límites del recomendador híbrido](docs/RECOMENDADOR_HIBRIDO.md).

**Estado del alcance:** el agrupamiento de intereses utiliza temas compartidos voluntariamente y materias acreditadas ofrecidas públicamente. La cercanía usa la sede/comuna de referencia elegida; no usa GPS. Hay además un piloto adaptativo de Cálculo y un orientador Google Gemini. La activación de supabase/ACTIVAR_RESERVAS_ACREDITADAS.sql fue confirmada por el usuario; esta ampliación no requiere SQL nuevo. Sigue pendiente validar utilidad con estudiantes y completar una tutoría entre dos cuentas reales. Las notas históricas siguientes documentan activaciones anteriores.

**Estado del 7 de noviembre de 2026:** las correcciones están implementadas y probadas localmente. Su activación remota requiere verificar el historial de la base, aplicar las migraciones 016 y 017 y configurar la clave administrativa exclusivamente en el backend. Las migraciones no se han aplicado al proyecto remoto durante esta revisión. Consulta [correcciones, activación y recomendaciones por intereses](docs/CORRECCIONES_Y_RECOMENDACIONES.md) antes de desplegar.

**9 de noviembre:** implementados **Perfil → Mis intereses** y **Para ti** en el portal, con selección por cuenta, recomendaciones explicadas, ocultar/deshacer y personalización opcional. Requiere la migración 018; el clustering queda para la siguiente fase. [Uso, activación y validación](docs/INTERESES_Y_PARA_TI.md).

**Activación confirmada:** el usuario ejecutó las migraciones 016–018 mediante el archivo único. La API devuelve 22 temas y permite consultar talleres. Los contenedores están saludables; abrir http://localhost, iniciar sesión y elegir temas en **Perfil → Mis intereses**. La configuración privada de acreditación automática sigue siendo un paso separado.

**Datos de demostración:** [carga SQL, retiro y matriz de pruebas para los 22 intereses](docs/PRUEBAS_RECOMENDACIONES.md). Los archivos DEMO son opcionales y no se ejecutan automáticamente con Docker ni con las migraciones.

**Buscador global:** la barra superior permite encontrar módulos y opciones con **Ctrl + K**, incluyendo «Quiero aprender», «Borradores» y «Mis postulaciones». [Uso y alcance](docs/BUSCADOR_GLOBAL.md).

**Mi comunidad académica:** recomendaciones por institución, sede, comuna de referencia y modalidad, con apoyos inclusivos compartidos de forma selectiva. Incluye correcciones de talleres, entregables, dictado y acreditación. [Uso y activación de 019–021](docs/MI_COMUNIDAD_ACADEMICA.md). La activación se realiza con `supabase/ACTIVAR_COMUNIDAD.sql` en Supabase; Docker no la ejecuta automáticamente.

---

## 🏛️ 1. Arquitectura del Sistema

```mermaid
graph TD
    Client["💻 Frontend (React 19 + Vite)<br/>Port: 5173"]
    API["🛡️ Backend REST (Node.js + Express)<br/>Port: 3001"]
    SupaAuth["🔑 Supabase Auth<br/>(JWT / PKCE Sessions)"]
    SupaDB[("🗄️ PostgreSQL Cloud<br/>(Supabase + RLS)")]
    SupaStorage["📦 Supabase Storage<br/>(Private Buckets)"]
    AIModel["🧠 Motor de Evaluación IA<br/>(Banco validado / Gemini opcional)"]

    Client -->|1. Inicia sesión| SupaAuth
    SupaAuth -->|2. Retorna Session Token| Client
    Client -->|3. HTTP + Bearer JWT| API
    API -->|4. Verifica Token + RBAC| SupaAuth
    API -->|5. Valida Esquemas Zod| API
    API -->|6. Consultas Autorizadas + RLS| SupaDB
    API -->|7. Evaluación Semántica| AIModel
    Client -->|8. Carga Documentos PDF| SupaStorage
```

### Tabla de Responsabilidades por Capa

| Capa | Tecnologías | Responsabilidades Clave |
| :--- | :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite, CSS | - Presentación visual, navegación y experiencia accesible (DUA / neuroinclusiva).<br/>- Formularios y validaciones inmediatas de UX.<br/>- Cliente HTTP centralizado (`apiClient.ts`) con inyección automática de Bearer Token.<br/>- Sin claves privadas ni decisiones administrativas basadas exclusivamente en el cliente. |
| **Backend Propio** | Node.js, Express, TypeScript, Zod | - API REST modular con prefijo `/api` y endpoint de salud `/api/health`.<br/>- Verificación criptográfica oficial de sesiones Supabase Auth.<br/>- Autorización estricta por rol, pertenencia de recurso y permisos.<br/>- Protección contra asignación masiva de campos (*anti-mass assignment*).<br/>- Reglas de negocio críticas (umbral de bot >= 70%, anti-solapamiento, anti-autotutoría).<br/>- Registro de auditoría no sensible y manejo centralizado de errores HTTP. |
| **Supabase Cloud** | PostgreSQL, Auth, Storage | - Base de datos PostgreSQL en la nube.<br/>- Políticas de seguridad a nivel de fila (RLS) como defensa en profundidad.<br/>- Gestión de identidades y ciclo de vida de tokens de autenticación.<br/>- Almacenamiento seguro de evidencias y certificados académicos privados. |

---

## 2. Estructura del Proyecto

```text
InterAula/
├── frontend/                      # Aplicación cliente (React 19 + TypeScript + Vite)
│   ├── public/                    # Activos estáticos públicos
│   ├── src/
│   │   ├── components/            # Componentes comunes, layout y sistema de iconos SVG
│   │   ├── constants/             # Endpoints REST y reglas de negocio centralizadas
│   │   ├── context/               # AuthContext y CalmModeContext (ajustes de accesibilidad)
│   │   ├── lib/                   # Cliente HTTP (apiClient.ts) y cliente Supabase
│   │   ├── pages/                 # Vistas (Home, LearningSpace, Dashboard, Tutoring, Projects, Forum, etc.)
│   │   ├── router/                # Enrutamiento SPA con carga diferida (AppRouter.tsx)
│   │   ├── services/              # Servicios del frontend (learningSpace, tutoring, projects, notes, etc.)
│   │   ├── styles/                # Hojas de estilo modulares (home.css, dashboard.css)
│   │   └── types/                 # Definiciones de tipos TypeScript
│   ├── tests/                     # Pruebas automatizadas del frontend
│   ├── Dockerfile                 # Construcción multi-stage con Nginx
│   ├── nginx.conf                 # Configuración SPA + proxy inverso /api
│   ├── package.json
│   └── vite.config.ts
├── backend/                       # Backend REST propio en Node.js + Express
│   ├── src/
│   │   ├── config/                # Carga y validación de variables de entorno
│   │   ├── controllers/           # Controladores HTTP (incluye learningSpace.controller.ts)
│   │   ├── lib/                   # Clientes Supabase; persistentStore solo para pruebas
│   │   ├── middlewares/           # Middlewares (requireAuth, validateRequest, errorHandler)
│   │   ├── routes/                # Enrutadores modulares (/learning-space, /profiles, /tutoring, /projects, etc.)
│   │   ├── schemas/               # Esquemas de validación estricta con Zod
│   │   ├── services/              # Lógica de negocio y motor de explicaciones adaptables
│   │   ├── tests/                 # Suite de pruebas automatizadas de la API
│   │   ├── app.ts                 # Configuración de Express, CORS, Helmet y rutas
│   │   └── server.ts              # Inicio del servidor HTTP y graceful shutdown
│   ├── Dockerfile                 # Construcción de contenedor del backend
│   ├── package.json
│   └── tsconfig.json
├── supabase/
│   └── migrations/                # Historial SQL y políticas RLS (001 a 018; revisar antes de aplicar)
├── docker-compose.yml             # Orquestación de contenedores frontend y backend
├── docker-start.bat               # Inicio con Docker Compose desde la ubicación del proyecto
├── docker-stop.bat                # Script de detención limpia
├── .env.example                   # Plantilla de variables de entorno
└── package.json                   # Scripts orquestadores en la raíz
```

---

## ⚙️ 3. Requisitos y Configuración de Entorno

### Requisitos Previos
- **Node.js**: v20.x o superior (comprobado localmente con v22.17.0)
- **npm**: v10.x o superior

### 1. Variables de Entorno del Frontend (`.env` en la raíz)
Copiar `.env.example` a `.env.local` o `.env`:
```bash
cp .env.example .env
```
Contenido requerido:
```ini
# URL del backend REST propio
VITE_API_URL=http://localhost:3001/api

# Conexión cliente a Supabase Cloud
VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=tu-clave-anonima-publica
```

### 2. Variables de Entorno del Backend (`backend/.env`)
Copiar `backend/.env.example` a `backend/.env`:
```bash
cp backend/.env.example backend/.env
```
Contenido requerido:
```ini
PORT=3001
NODE_ENV=development
CORS_ORIGIN=http://localhost:5173,http://localhost:3000

SUPABASE_URL=https://tu-proyecto.supabase.co
SUPABASE_ANON_KEY=tu-clave-anonima-publica
SUPABASE_SERVICE_ROLE_KEY=

# Opcional para habilitar IA de Google Gemini en el servidor
GEMINI_API_KEY=
```

---

## 🚀 4. Ejecución en Entorno Local

Puedes iniciar los servicios de forma individual o conjunta:

Instala primero las dependencias con `npm ci --prefix frontend` y `npm ci --prefix backend`. La acreditación automática necesita `SUPABASE_SERVICE_ROLE_KEY` solo en `backend/.env`; no se usa la clave pública como sustituto administrativo. Sin Gemini, las respuestas abiertas se presentan como no evaluadas. El banco determinista solo habilita asignaturas con al menos cinco preguntas y acredita el nivel básico.

### Iniciar el Backend REST
```bash
npm run dev:backend
# o desde la carpeta backend:
cd backend && npm run dev
```
*El backend iniciará en `http://localhost:3001` (Health Check: `http://localhost:3001/api/health`).*

### Iniciar el Frontend Vite
```bash
npm run dev
```
*La interfaz estará disponible en `http://localhost:5173`.*

---

## 🧪 5. Ejecución de Pruebas Automatizadas

El proyecto cuenta con suites de pruebas automatizadas que verifican autenticación, validación Zod, reglas de negocio, antifraude y control de acceso.

```bash
# Ejecutar todas las pruebas (Frontend + Backend)
npm run test:all

# Ejecutar únicamente pruebas del Backend API
npm run test:backend

# Ejecutar únicamente pruebas del Frontend
npm test

# Verificación de tipos TypeScript en Frontend y Backend
npx tsc --noEmit
npm run build:backend

# Verificación de Linting con Oxlint
npm run lint
```

---

## 📡 6. Catálogo de Endpoints de la API

Todos los endpoints tienen el prefijo `/api`.

### Estado del Sistema
| Método | Ruta | Autenticación | Descripción |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | Pública | Retorna salud, estado del servicio y uptime sin filtrar secretos. |

### Perfiles (`/profiles`)
| Método | Ruta | Autenticación | Permisos / Reglas |
| :--- | :--- | :--- | :--- |
| `GET` | `/me` | Requerida | Retorna perfil privado del usuario autenticado. |
| `PUT` | `/me` | Requerida | Actualiza perfil propio con validación Zod y protección anti-mass assignment. |
| `GET` | `/catalog/subjects` | Pública | Obtiene listado oficial de asignaturas del catálogo académico. |
| `GET` | `/:id` | Opcional | Retorna perfil público respetando preferencias de privacidad. |
| `GET` | `/:userId/offered-subjects` | Pública | Materias que un tutor ofrece. |
| `POST` | `/offered-subjects` | Requerida | Registra materia ofrecida (fuerza `is_verified = false`). |
| `DELETE` | `/offered-subjects/:subjectId`| Requerida | Elimina materia ofrecida por el usuario autenticado. |
| `GET` | `/:userId/needed-subjects` | Pública | Materias que un estudiante requiere reforzar. |
| `POST` | `/needed-subjects` | Requerida | Registra materia de interés formativo. |
| `DELETE` | `/needed-subjects/:id` | Requerida | El parámetro es el UUID de la asignatura; elimina la relación del usuario autenticado. |

### Tutorías Individuales (`/tutoring`)
| Método | Ruta | Autenticación | Permisos / Reglas |
| :--- | :--- | :--- | :--- |
| `GET` | `/tutors` | Pública | Explorar tutores disponibles con filtros y materias ofrecidas. |
| `GET` | `/my-sessions` | Requerida | Obtener sesiones del usuario con rol `student` o `tutor`. |
| `POST` | `/sessions` | Requerida | Solicitar tutoría. Valida anti-solapamiento y prohíbe auto-tutoría. |
| `PATCH`| `/sessions/:id/status` | Requerida | Transición de estado (`accepted`, `rejected`, `completed`, `cancelled`). |
| `POST` | `/sessions/:id/reviews` | Requerida | Calificar sesión completada (escala 1 a 5 con desglose cualitativo). |
| `POST` | `/sessions/attendance` | Requerida | Registro de asistencia y permanencia en sala de clase virtual. |

### Talleres Grupales (`/workshops`)
| Método | Ruta | Autenticación | Permisos / Reglas |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | Opcional | Lista de talleres próximos o en curso con estado de inscripción. |
| `GET` | `/:id` | Opcional | Detalle de taller por UUID o código amigable de sala (`room_id`). |
| `POST` | `/` | Requerida | Crear taller grupal (fuerza `tutor_id = user.id`, cupo mínimo 2). |
| `POST` | `/:id/enroll` | Requerida | Inscripción de estudiante con control estricto de cupo y anti-dueño. |
| `DELETE`| `/:id/enroll` | Requerida | Cancelar inscripción a taller. |
| `PATCH`| `/:id/status` | Requerida | Cambiar estado del taller (solo tutor propietario). |
| `DELETE`| `/:id` | Requerida | Eliminar taller (solo tutor propietario). |
| `GET` | `/me/as-student` | Requerida | Talleres donde el estudiante está inscrito. |
| `GET` | `/me/as-tutor` | Requerida | Talleres creados por el tutor autenticado. |

### Acreditación y Validación Docente (`/verification`)
| Método | Ruta | Autenticación | Permisos / Reglas |
| :--- | :--- | :--- | :--- |
| `GET` | `/my-requests` | Requerida | Solicitudes de verificación del postulante autenticado. |
| `GET` | `/for-validator` | Requerida | Panel docente (exclusivo para validador académico o admin). |
| `POST` | `/requests` | Requerida | Crear solicitud formal de acreditación técnica en una asignatura. |
| `POST` | `/attempts` | Requerida | Inicia un intento; conserva las respuestas correctas en el servidor. |
| `POST` | `/attempts/:id/answers` | Requerida | Procesa una respuesta del intento propio y calcula el resultado. |
| `POST` | `/bot-grant` | Requerida | Recibe únicamente `attempt_id`; confirma un intento aprobado con al menos 70%, nivel básico. |
| `POST` | `/endorsements` | Requerida | Registra una solicitud en el panel de un validador registrado; no envía correos. |
| `POST` | `/requests/:id/practical-exercise` | Requerida | Asignar caso práctico (solo docente validador). |
| `POST` | `/requests/:id/practical-submission`| Requerida | Entrega de solución técnica y defensa conceptual del postulante. |
| `POST` | `/requests/:id/review` | Requerida | Dictamen resolutivo (`approved`, `rejected`, `requires_reevaluation`). **Prohíbe auto-evaluación docente**. |
| `POST` | `/requests/:id/certificate` | Requerida | Registrar metadatos y extracción OCR del certificado académico en PDF. |
| `DELETE`| `/requests/:id` | Requerida | Cancelar postulación pendiente. |

### Foro Académico (`/forum`)
| Método | Ruta | Autenticación | Permisos / Reglas |
| :--- | :--- | :--- | :--- |
| `GET` | `/posts` | Pública | Consultar publicaciones por categoría o término de búsqueda. |
| `POST` | `/posts` | Requerida | Publicar consulta (asigna autor verificado por sesión). |
| `POST` | `/posts/:id/upvote` | Requerida | Alternar el voto propio de utilidad mediante una operación transaccional. |
| `PATCH`| `/posts/:id/solved` | Requerida | Marcar pregunta como resuelta (solo autor o moderador). |

### Proyectos Colaborativos (`/projects`)
| Método | Ruta | Autenticación | Permisos / Reglas |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | Pública | Explorar proyectos abiertos en el Hub de Colaboración. |
| `GET` | `/me` | Requerida | Proyectos creados por el usuario en sesión. |
| `GET` | `/my-applications` | Requerida | Postulaciones enviadas por el estudiante. |
| `GET` | `/:id` | Opcional | Detalle de proyecto y sus vacantes. |
| `POST` | `/` | Requerida | Crear proyecto colaborativo con sus vacantes iniciales. |
| `POST` | `/:id/positions/:positionId/apply` | Requerida | Postular a vacante (prohíbe postular al propio proyecto). |
| `PATCH`| `/applications/:id/withdraw` | Requerida | Retirar postulación pendiente. |
| `PATCH`| `/applications/:id/review` | Requerida | Resolver postulación (`accepted`, `rejected` - solo dueño del proyecto). |
| `DELETE`| `/:id` | Requerida | Eliminar proyecto propio. |

### Mi espacio de aprendizaje (`/learning-space`)
| Método | Ruta | Autenticación | Permisos / Reglas |
| :--- | :--- | :--- | :--- |
| `GET` | `/overview` | Requerida | Retorna configuración privada, rutas activas, tareas con subtareas y evaluaciones de temas del estudiante. |
| `PUT` | `/config` | Requerida | Actualiza preferencias del perfil de aprendizaje en 4 categorías estructuradas. |
| `POST` | `/paths` | Requerida | Crea ruta de aprendizaje personalizada y genera sus etapas paso a paso. |
| `PATCH`| `/paths/:pathId/stages/:stageId` | Requerida | Marca o desmarca una etapa y recalcula el progreso porcentual real. |
| `DELETE`| `/paths/:pathId` | Requerida | Elimina una ruta de aprendizaje del propietario. |
| `POST` | `/tasks` | Requerida | Crea una tarea de estudio desglosada en subtareas con intervalos configurables. |
| `PATCH`| `/tasks/:taskId` | Requerida | Actualiza subtareas, intervalos o estado de la tarea (`pending`, `in_progress`, `paused`, `completed`). |
| `DELETE`| `/tasks/:taskId` | Requerida | Elimina una tarea de estudio propia. |
| `POST` | `/assessments` | Requerida | Registra comprobación de comprensión y clasifica dominio del tema (`consolidado`, `en_desarrollo`, `necesita_practicar`). |
| `POST` | `/explain` | Requerida | Genera explicación adaptable ("Aprende a tu manera") en 6 modos (`sencilla`, `paso_a_paso`, `ejemplos`, `visual`, `profunda`, `comprobar`). |

### Inteligencia Artificial Segura (`/ai`)
| Método | Ruta | Autenticación | Permisos / Reglas |
| :--- | :--- | :--- | :--- |
| `POST` | `/evaluate-answer` | Requerida | Evaluación semántica de respuestas abiertas con rúbrica pedagógica, protegiendo secretos de IA en el servidor. |

---

## 🔒 7. Medidas de Seguridad Implementadas

1. **Tokens Criptográficos Seguros**: La identidad del usuario se verifica en cada solicitud mediante `supabase.auth.getUser(token)` oficial, rechazando identificadores inyectados en cabeceras o cuerpos.
2. **Defensa en Profundidad**: El backend crea clientes Supabase con el token del usuario (`getAuthenticatedSupabase(token)`), garantizando que las políticas de seguridad a nivel de fila (RLS) en PostgreSQL se sigan evaluando bajo la identidad real del usuario.
3. **Protección Anti-Mass Assignment**: Los esquemas Zod con modo `.strict()` rechazan campos privilegiados como `is_admin`, `role`, `is_verified` o `id`, impidiendo escalamiento de privilegios.
4. **Reglas de Integridad Académica**:
   - Umbral de acreditación del Bot: mínimo estricto del 70%.
   - Prohibición de auto-tutoría (un usuario no puede agendar sesiones consigo mismo).
   - Prohibición de auto-evaluación docente (un docente validador no puede dictaminar su propia solicitud).
5. **Cabeceras de Seguridad y CORS**: Implementación de `Helmet` para prevenir ataques de Clickjacking y MIME-sniffing, y configuración explícita de orígenes autorizados para CORS.
6. **Manejo de Errores Limpio**: Los errores no exponen nombres de tablas internas, trazas de pila (stack traces) ni claves secretas en ambientes productivos.
7. **Política Estricta Anti-Hardcoding**:
   - **Variables de Entorno Centralizadas**: Puertos, URLs de backend y credenciales públicas se configuran en `.env` (tipadas en `src/config/env.ts` para frontend y `backend/src/config/env.ts` para backend). Claves privadas (como `GEMINI_API_KEY` o `SUPABASE_SERVICE_ROLE_KEY`) nunca se exponen al cliente.
   - **Endpoints Centralizados**: Catálogo único en `src/constants/apiEndpoints.ts` que elimina URLs repetidas y cadenas mágicas.
   - **Reglas de Negocio Centralizadas**: Módulo de dominio en `backend/src/constants/businessRules.ts` y `src/constants/businessRules.ts` (umbrales de aprobación >= 70%, capacidades mínimas/máximas de talleres, límites de duración y miembros de proyectos).
   - **Roles y Permisos**: Las operaciones corregidas verifican identidad, propiedad y roles registrados. Las migraciones antiguas 009 y 010 contienen eliminación de tablas y cambios sobre cuentas concretas; no deben repetirse sobre una base existente sin revisar su historial.
   - **Persistencia de Producción**: Los módulos corregidos usan PostgreSQL y comunican los errores de guardado. El respaldo JSON está limitado a `NODE_ENV=test`; no importa ni sincroniza automáticamente archivos locales anteriores.

Estas medidas requieren las políticas y funciones SQL correspondientes instaladas. Las cuotas de API viven en memoria por proceso; varias réplicas necesitan un contador compartido. Las pruebas con PostgreSQL embebido no sustituyen la validación con cuentas reales y Storage en el entorno de despliegue.

---

## 🐳 8. Docker Compose

Con Docker Desktop/Engine y Compose disponibles, `docker-start.bat` utiliza la ubicación del proyecto y `backend/.env`. `docker-stop.bat` detiene los contenedores sin eliminar volúmenes. El inicio comprueba que Docker esté instalado y que su motor responda; si está apagado, indica abrir Docker Desktop y esperar a que aparezca `Engine running`.

El 8 de noviembre la descarga de imágenes falló con `tls: bad record MAC`. **El 9 de noviembre la descarga, construcción y ejecución se completaron correctamente**: frontend y backend están `healthy` y la aplicación responde en http://localhost. No se modificó la configuración TLS de Docker ni de Windows. El script abre Docker Desktop en segundo plano y espera hasta dos minutos si el motor está apagado.

Docker utiliza Supabase externo. Para activar las funciones nuevas, ejecutar una vez [ACTIVAR_INTERESES.sql](supabase/ACTIVAR_INTERESES.sql) en el SQL Editor del proyecto; reúne las migraciones 016–018. Mientras falte esa activación, la aplicación indica que las sugerencias todavía no están habilitadas.

Configuración incluida:
- El backend expone configuración completa por variables de entorno y maneja apagado elegante (*graceful shutdown*).
- Los artefactos de compilación se generan en `dist/` tanto para el frontend como para el backend.
- La separación de puertos (`5173` para Frontend y `3001` para Backend) permite orquestarlos mediante un archivo `docker-compose.yml` con red interna y proxy inverso Nginx.

