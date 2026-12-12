# Auditoría y reorganización de roles

## Auditoría previa (12 de diciembre de 2026)

Se revisaron rutas y guardas de workspace, navegación de administración/profesor,
perfil y acreditación, catálogo/propuestas, notas, talleres y aula virtual; además
de middlewares, servicios y las migraciones de roles, convivencia y foro.

| Área | Situación encontrada | Cambio requerido |
| --- | --- | --- |
| Estudiante/tutor | Institución bloqueada en UI/API, pero la acreditación aún exige institución en el perfil | Exigir carrera; Duoc UC sigue fijo |
| Catálogo | Edición y propuestas reservadas al profesor; admin devuelve 403 | Administrador gestiona materias, temas y propuestas |
| Profesor | Valida solicitudes y formación inclusiva; foro embebido | Conservar esas capacidades |
| Historial | Se muestran dictámenes de solicitudes visibles, no necesariamente propios | Filtrar por `reviewed_by`, estado y texto |
| Tutores | Consulta existente sin tarjetas completas de disponibilidad | Mantener lectura con materias, nivel y formación inclusiva |
| Talleres | Workspace excluye profesores; acceso a señales exige inscripción/propiedad | Acceso docente limitado a talleres programados/en curso, sin inscripción ni cupos |
| Tutorías privadas | API no comprueba expresamente el rol de quien solicita | Rechazar solicitudes de personal también en SQL |
| Apuntes | Editor y API reutilizables; convivencia considera al profesor personal bloqueado | Permiso específico para publicar apuntes sin habilitar otros módulos de estudiante |

Decisión de alcance: materias, temas y revisión de propuestas permanecen juntos en
administración; incorporar una propuesta nunca acredita a su autor. El profesor
puede consultar las mallas, pero no editarlas ni resolver propuestas del catálogo.

## Condiciones de ejecución

Se conservan las modificaciones Duoc UC anteriores, el estado de usuario/tutor,
los roles exclusivos y el historial. No se crean commits ni se ejecuta DDL remoto.
Las ampliaciones que necesitan permisos SQL deben mostrar su activación pendiente
hasta instalar la nueva migración. La 040 de institución fija también sigue
pendiente de activación administrativa remota.

## Resultado por rol

| Área | Usuario / tutor | Profesor | Administrador |
| --- | --- | --- | --- |
| Portal | Espacio personal existente | Panel docente | Panel administrativo |
| Institución | Duoc UC fijo; carrera editable | No modifica la institución | No modifica la institución |
| Acreditación de tutor | Postula; requiere carrera guardada | Revisa, pide correcciones, aprueba/rechaza; nunca su solicitud | Sin aprobación de acreditaciones |
| Acompañamiento inclusivo | Postula y corrige evidencias | Revisa, solicita correcciones y revoca con motivo | Sin dictamen académico |
| Materias y temas | Consulta; tutor acreditado propone | Consulta mallas, sin edición ni revisión de propuestas | Busca, crea, modifica y revisa propuestas con auditoría |
| Tutores disponibles | Conserva exploración y solicitudes 1:1 | Consulta materias acreditadas, nivel, disponibilidad y sello; sin solicitar sesiones | Sin solicitudes 1:1 |
| Talleres | Estudiante se inscribe; tutor gestiona los propios | Colabora en programados/en curso sin inscripción ni cupos | Sin acceso docente a salas |
| Historial docente | Sus propias postulaciones | Solo dictámenes aprobados/rechazados por el profesor conectado, con búsqueda | Bitácora administrativa existente |
| Apuntes | Biblioteca y editor existentes | Publica/edita/elimina los propios desde el panel | Sin nuevo permiso para publicar apuntes comunitarios |
| Foro y desafíos | Participa con sus permisos existentes | Foro embebido y desafíos existentes | Foro embebido, desafíos y gestión existente |
| Cuentas y convivencia | Soporte, reportes, apelaciones | Mantiene su espacio académico | Usuarios, roles, suspensiones, reportes, filtro e historial |

Tutor sigue siendo una capacidad académica de una cuenta base con materia
verificada, no un cuarto rol de acceso. Aprobar una propuesta de catálogo no
acredita a su autor. Las restricciones reales de cuenta, comunidad y tutoría
siguen aplicándose al profesor; pertenecer al personal solo deja de bloquear
las capacidades específicas autorizadas.

## Archivos y cambios

### Servidor

- `backend/src/lib/roleAreas.ts`: autoridad de rol registrada y comprobación de
  versión SQL. Una metadata de cliente que diga “admin” no otorga permisos.
- `backend/src/middlewares/auth.middleware.ts` y
  `backend/src/routes/academic.routes.ts`: catálogo reservado al administrador;
  acreditación reservada al profesor y contribuciones conservadas para tutores.
- `backend/src/services/academic.service.ts` y `admin.service.ts`: reutilizan
  las operaciones atómicas, versiones e historial existentes para materias,
  temas y propuestas. Lectura del catálogo disponible mientras se habilita SQL.
- `backend/src/services/tutoring.service.ts`: rechaza al personal al solicitar
  o abrir una tutoría individual.
- `backend/src/services/workshop.service.ts` y `routes/workshop.routes.ts`:
  contexto de habilitación y entrada docente específica; no inserta matrícula
  ni asistencia certificada y no entrega controles del tutor propietario.
- `backend/src/services/verification.service.ts` y
  `routes/verification.routes.ts`: `GET /api/verification/my-decisions`,
  filtro por identidad del revisor y estados, orden estable y lectura paginada.
  La cola general conserva también decisiones propias aunque cambie la asignación.
  Se retiraron excepciones basadas en campos antiguos de rol.
- `backend/src/services/remote/notes.service.ts` y `services/notes.service.ts`:
  guardas docentes para escribir apuntes, con propiedad, saneamiento y
  versiones existentes. Producción conserva la implementación remota.

### Base de datos

`supabase/migrations/041_role_areas_catalog_and_professor_participation.sql`
cambia la autorización de las RPC del catálogo al administrador y su política
de lectura de propuestas; conserva operaciones transaccionales y auditoría.
Agrega capacidades específicas para apuntes y supervisión docente, la validación
de acceso a las salas de talleres, protección contra reservas/inscripciones del
personal y un índice para dictámenes propios. Expone la versión de permisos para
que el servidor evite operaciones prematuras.

No crea tablas, no elimina historiales, no modifica roles de cuentas y no
concede acreditaciones. La instalación repetida está cubierta por pruebas.

### Interfaz

- `frontend/src/navigation/adminNavigation.ts`, `professorNavigation.ts` y
  `components/layout/AdminLayout.tsx`: navegación exclusiva y responsabilidades.
- `pages/admin/Administration.tsx`, `components/academic/AcademicCatalog.tsx`,
  `CatalogManagement.tsx` y `TutorCatalogContributions.tsx`: catálogo y propuestas
  en administración, sin enlace administrativo a acreditaciones docentes.
- `pages/professor/ProfessorWorkspace.tsx`: mallas de consulta, tutores informativos
  y composición de las secciones docentes.
- `components/academic/ProfessorWorkshops.tsx` y `ProfessorDecisions.tsx`:
  talleres con habilitación explícita e historial propio aprobado/rechazado.
- `pages/resources/Resources.tsx`: modo embebido para reutilizar biblioteca,
  editor y gestión de apuntes sin abandonar el panel docente.
- `components/routing/ClassroomRoute.tsx`, `WorkspaceRoute.tsx`,
  `LegacyManagementRoute.tsx` y `router/AppRouter.tsx`: guardas por área,
  enlaces anteriores y acceso docente exclusivamente a talleres.
- `pages/tutoring/VirtualClassroom.tsx`: carga docente separada de las sesiones
  privadas, identidad de profesor colaborador y regreso a sus talleres.
- `pages/profile/ProfileView.tsx`, `utils/academicProfile.ts`: acreditación con
  carrera guardada sin exigir que el usuario ingrese institución; bloqueo Duoc
  de la entrega anterior conservado.
- `services/verification.service.ts` y `workshop.service.ts`: consumen los
  endpoints de dictámenes propios y supervisión.

## Validación

- Backend: `npm run lint`, `npm test` y `npm run build`; **214 pruebas aprobadas**.
  Se repitió además la prueba específica de áreas tras la revisión final:
  **4 pruebas aprobadas**, incluida denegación de consulta de sesión privada.
- Frontend: `npm run lint`, `npm test` y `npm run build`;
  **88 pruebas aprobadas**.
- Ambos linters terminan sin errores; conservan advertencias, incluidas reglas
  de efectos React en componentes de consulta. La compilación avisa de bundles
  grandes, particularmente catálogo y documentación inclusiva.
- Navegador con servicios aislados: **62 comprobaciones de regresión y 8 de
  flujos nuevos**, sin excepciones JavaScript; pantallas de 320 y 390 px.
  Ver `docs/role-areas-2026-12-12/browser/browser-verification.json` y
  `focused-browser/browser-verification.json`, con capturas.
- SQL probado en PostgreSQL embebido con migraciones completas, repetición de
  041, roles reales y RLS: administrador edita catálogo sin aprobar tutores;
  propuestas no conceden acreditación; profesor entra a taller lleno sin matrícula;
  no abre salas individuales; apuntes conservan propiedad y moderación.
- Los fixtures están exclusivamente en `frontend/tests/browser/workspaces.tsx`;
  no se insertan contenidos ficticios en la aplicación o Supabase.
- Reproductores: `frontend/tests/browser/check-workspaces.mjs` y
  `check-role-areas.mjs`; requieren Vite local y Chrome CDP en los puertos
  configurados en sus variables de entorno. Bloquean solicitudes externas.

Las pruebas aisladas no verifican audio/video real de Jitsi ni sesión y Storage
con cuentas reales en Supabase; esas comprobaciones deben realizarse después de
activar los permisos en el entorno de destino.

## Activación pendiente y comprobación remota

El 12 de diciembre se consultó Supabase en modo lectura: existe
`academic_catalog_proposals`, existen las columnas específicas de desafíos
`challenge_state` y `challenge_version`, y falta la RPC
`role_area_policy_version` (respuesta `PGRST202`). No se aplicó DDL remoto.

Para habilitar los permisos nuevos:

1. Verificar una copia recuperable de la base y su historial de migraciones.
   La 041 requiere catálogo académico 036 y roles centralizados 037 ya instalados;
   las funciones de foro/desafíos requieren además 039. Respetar el orden ascendente:
   si falta 039 y se necesita foro docente, instalarla antes de 041. No repetir activadores
   antiguos sobre una base que ya tiene los roles centralizados.
2. Ejecutar únicamente la nueva migración **041** en el SQL Editor del proyecto.
   Conserva datos y roles. Si falla la transacción, no deja una activación parcial.
3. Comprobar `SELECT public.role_area_policy_version();` = `41`, actualizar el
   panel y validar con una cuenta real de cada rol. Mantener una cuenta
   administrativa separada de las cuentas docentes.
4. La migración **040** del bloqueo directo de institución sigue siendo un
   pendiente independiente de la entrega Duoc. UI y API ya fijan Duoc UC; la 040
   extiende esa garantía a escrituras directas de base de datos.

Hasta instalar la 041, el panel permite consultar talleres y catálogo; la entrada
docente y las escrituras que requieren el nuevo permiso quedan bloqueadas.
El editor conserva el texto si el servidor rechaza publicar por falta de activación.
La consulta del historial propio reutiliza el esquema existente.

## Docker local

Se reconstruyeron frontend y backend con la configuración privada habitual:

```powershell
docker compose --env-file backend/.env --parallel 1 build backend frontend
docker compose --env-file backend/.env up -d --no-deps backend frontend
```

La reconstrucción y actualización terminaron correctamente. Docker Desktop detuvo
su motor durante la verificación; se recuperó en segundo plano y se comprobó que
frontend, backend y ML quedaron `running / healthy`. Las respuestas de `/`,
`/api/health` y `/api/profiles/catalog/subjects` fueron HTTP 200; el catálogo
conserva **1.466 materias**. Se cerraron únicamente Chrome aislado y Vite de pruebas.

Nunca ejecutar Compose sin el archivo de entorno de esta instalación. No se
modificaron volúmenes ni configuración de otros proyectos. El servicio ML conserva
su implementación.

