# Panel de administrador completo — 13 de diciembre de 2026

## Acciones sobre usuarios sin motivos manuales

En Usuarios, banear muestra la duración (1, 7 o 30 días, o hasta retirar el ban)
y un botón de confirmación. Quitar el ban requiere confirmar. La eliminación
permanente se confirma escribiendo el correo de la cuenta seleccionada.
Los formularios y las tarjetas de Usuarios ya no muestran campos ni textos de
motivo. Las API de estas tres acciones tampoco requieren ese campo: el servidor
genera un registro descriptivo de la acción confirmada para el historial.

Se mantienen las restricciones sobre la cuenta propia, otras cuentas
administradoras, las apelaciones y las dependencias del borrado. La instalación
existente de eliminación se comprobó disponible; este ajuste no requiere SQL nuevo.

El inicio público ahora redirige a las cuentas con sesión hacia su panel.
Se verificó el caso de Profesor, Administrador y Estudiante, y la portada continúa
disponible para visitantes sin sesión. Esto cubre una entrada que antes podía
mostrar la portada general a una cuenta con rol docente.

## Actualización del panel de las sesiones abiertas

Guardar un rol y actualizar el directorio no basta para actualizar otra sesión.
El contexto de acceso ahora consulta el rol efectivo de la sesión mediante
`GET /api/session/access`, autenticado, sin caché y sin consultar el directorio.
El servidor resuelve permisos en cada petición y devuelve únicamente el rol
de quien realiza la consulta, sin aceptar otra identidad desde el cliente.

La consulta se realiza cada diez segundos mientras la pestaña está visible.
Volver a la pestaña, recuperar la conexión, recibir una notificación de otra
pestaña o renovar el token también vuelve a consultar permisos. El panel toma
el rol del servidor como autoridad y las rutas redirigen a Estudiante, Profesor
o Administrador cuando cambia. No requiere cerrar sesión, cambiar metadatos
del JWT ni migraciones SQL.

Se verificaron cambios y revocaciones en una misma sesión, con identidad y carga
de sesión constantes, además de pestañas ocultas, vuelta a primer plano,
notificaciones entre pestañas, reconexión y renovación del token. Las comprobaciones
no modificaron roles de cuentas reales.

## Cambio de rol directo en la tarjeta

Cada usuario muestra un selector **Cambiar rol**. Elegir Usuario, Profesor o
Administrador guarda inmediatamente; no abre otro panel ni pide motivo,
comprobación de identidad o botón adicional de guardado. La API recibe correo,
rol elegido y rol anterior; el servidor genera el texto del historial y mantiene
la autorización administrativa y el control de cambios concurrentes del RPC.

El directorio actualiza la tarjeta y conserva los elementos durante las
actualizaciones en segundo plano. Un fallo conserva el selector y muestra su
mensaje en esa cuenta; un conflicto vuelve a consultar los roles vigentes.
Los datos personales y las acreditaciones no se modifican.

Se verificó el flujo HTTP completo con PostgreSQL aislado, incluida la
persistencia de los tres roles y su auditoría automática, y la estabilidad del
selector y de la posición en una lista extensa. La comprobación de Supabase
confirmó permisos y disponibilidad del RPC usando un correo inexistente:
no se cambiaron roles de cuentas reales.

## Ajuste del 14 de diciembre: Usuarios unificados y eliminación

El menú muestra un único apartado **Usuarios**. El directorio conserva búsqueda,
paginación y filtros por rol; sus únicas acciones sobre cuentas son **Editar rol**
y **Eliminar usuario**. La edición integrada solo asigna Usuario, Profesor o
Administrador: no modifica datos personales ni acreditaciones. Los enlaces
antiguos de roles se redirigen al mismo apartado. Las medidas de convivencia
mantienen su seguimiento en Reportes y apelaciones.

El catálogo conserva altas y edición e incorpora eliminación de materias sin uso.
Los borrados requieren motivo, confirmación y una versión/identidad vigente;
se rechazan cambios sobre la cuenta propia y dependencias que comprometan
acreditaciones, contribuciones ajenas, archivos o historiales. Las operaciones
SQL registran el borrado y su auditoría en una sola transacción.

**Habilitación pendiente en Supabase:** instalar `backend/sql/043_admin_deletions.sql`
mediante una conexión administrativa. La instalación agrega funciones y no borra
cuentas ni materias. El servidor consulta su versión y la interfaz mantiene los
botones de eliminación desactivados hasta que estén disponibles. Las funciones
solo se conceden a `service_role`; las llamadas pasan por autenticación y
autorización del backend. La edición de roles existente sigue operativa.

Se verificaron 248 pruebas del backend, 89 del frontend y los recorridos
aislados de roles y eliminación en escritorio y móviles de 390/320 px.
No se eliminaron cuentas ni materias reales durante estas comprobaciones.

## Ajuste final del catálogo: solo Materias

El menú administrativo y el catálogo muestran únicamente **Materias**. Se
conservan búsqueda, altas, edición y consulta de mallas. Se retiraron las pestañas
de temas y propuestas, sus accesos y contadores. Los intereses siguen en la
personalización; se retiró el envío de propuestas del portal del tutor y de las
API de escritura. Se comprobó que no había propuestas pendientes. Las consultas
históricas y las preferencias existentes se conservan; este ajuste no modifica
el esquema SQL.

## Ajuste del 14 de diciembre: separación del foro

El administrador usa **Moderación del foro**: consulta publicaciones, desafíos,
propuestas y comentarios, y puede retirarlos con motivo, confirmación y control
de versión. No publica, comenta, vota, cambia estados académicos ni destaca
soluciones. Los profesores conservan el foro académico y la creación y seguimiento
de sus desafíos; estudiantes y tutores conservan su participación.

La API bloquea las acciones académicas del administrador incluso antes de
instalar la nueva política SQL. Para completar la protección de las escrituras
directas y habilitar las retiradas auditadas, ejecutar
`supabase/migrations/042_forum_professors_and_admin_moderation.sql` en el SQL Editor
del proyecto, sobre las funciones de 037, 039 y 041 existentes. La consulta remota
del 14 de diciembre devolvió `PGRST202` para `forum_moderation_policy_version`:
**042 todavía no está instalada**. Este entorno no tiene una conexión de
administración SQL y no se aplicó la migración remotamente. Hasta instalarla,
el panel permite consultar y mantiene deshabilitados los botones de retirada.

La instalación no elimina contenido, cambia cuentas ni agrega tablas. Las
retiradas que un administrador confirme posteriormente usan una RPC exclusiva del
servidor: conserva la copia de revisión y los aportes asociados en el historial,
retira comentarios dependientes en orden y actualiza los contadores. Si se retira
la última solución destacada de un desafío resuelto, vuelve a revisión para su
responsable académico. Retirar una respuesta aceptada de una pregunta elimina
la referencia y su estado de resuelta. Una retirada no suspende al autor.

Archivos principales:

- `frontend/src/components/admin/ForumModeration.tsx`: vista de consulta y retirada.
- `frontend/src/pages/admin/Administration.tsx` y `navigation/adminNavigation.ts`:
  reemplazan el foro participativo del administrador por moderación.
- `frontend/src/pages/forum/Forum.tsx`: el seguimiento académico deja de incluir
  la excepción administrativa.
- `backend/src/lib/forumPermissions.ts`, `routes/forum.routes.ts` y
  `services/forumChallenge.service.ts`: bloquean participación y publicación
  administrativa y corrigen su contexto de permisos.
- `backend/src/services/forumModeration.service.ts` y `routes/admin.routes.ts`:
  contexto de habilitación y endpoint de retirada con confirmación, motivo y
  fecha de la versión revisada.
- `backend/src/services/admin.service.ts` y `components/admin/AdminHistory.tsx`:
  incorporan las retiradas al historial y sus filtros, sin exponer las copias
  completas en las respuestas del listado.
- `supabase/migrations/042_forum_professors_and_admin_moderation.sql`:
  defensa ante REST/RPC directos, autorización, transacción y auditoría.

Pruebas nuevas en `backend/src/tests/forumModeration*.test.ts`, migración repetida,
protección ante ajustes falsificados del cliente y retiradas de contenido cerrado,
destacado, con comentarios y votos. Navegador aislado:
`frontend/tests/browser/check-forum-moderation.mjs`. Evidencias en
`docs/forum-moderation-2026-12-14/`; no se borraron publicaciones reales.

Validación del ajuste del 14: **232 pruebas de backend**, **88 de frontend** y
**69 comprobaciones de navegador** (62 de regresión y 7 específicas), todas
aprobadas; compilaciones y lint sin errores, con advertencias existentes y de
efectos React en consultas. Las pruebas SQL se ejecutaron con código actual y
migraciones históricas en una copia aislada excluida de Git, conservando los
archivos eliminados previamente del workspace. Docker local quedó actualizado con
frontend, backend y ML saludables; inicio y salud responden HTTP 200 y el contexto
de moderación exige autenticación. La retirada sigue pendiente de 042 en Supabase.

Las cifras y condiciones que siguen corresponden a la entrega del 13 de diciembre.

## Resultado

Se completa el panel existente; no se crea otra autoridad de roles ni se trabaja
en nuevas funciones del profesor en esta entrega. Los roles de acceso continúan
siendo Usuario, Profesor y Administrador. Tutor es una capacidad académica de
Usuario con al menos una materia verificada.

| Área | Función disponible |
| --- | --- |
| Resumen | Usuarios, profesores, administradores, materias, temas y expresiones activas |
| Pendientes | Reportes por atender, apelaciones, propuestas de tutores y suspensiones que vencen en los siguientes 7 días |
| Usuarios | Búsqueda, paginación, filtro por rol, tutores acreditados, materias verificadas, suspensiones y acceso a gestión de rol |
| Roles y permisos | Consulta exacta de cuenta y correo confirmado; asignar Profesor/Administrador o volver a Usuario |
| Materias y temas | Consulta, creación y modificación del catálogo; propuestas de tutores con aprobación, rechazo o correcciones |
| Reportes y apelaciones | Filtros de pendientes/apelaciones, asignación de revisión, seguimiento y decisiones justificadas existentes |
| Filtro de palabras | Crear, modificar, activar/desactivar expresiones en publicaciones públicas; no suspende automáticamente |
| Moderación del foro | Consulta y retirada auditada; creación y evaluación en el panel del profesor |
| Historial | Responsable, cuenta afectada en cambios de rol, rol anterior/nuevo, motivo, fecha, filtros y paginación |

Los contadores representan datos reales. Un módulo no habilitado se muestra con
“—”, sin convertir un error o ausencia de esquema en cero pendientes.
El resumen administrativo no incluye una cola de acreditaciones: corresponde
al profesor.

## Cómo asignar o retirar un rol

1. Entrar como administrador y abrir **Roles y permisos**. También se puede abrir
   **Usuarios → Gestionar rol**, que preselecciona el correo de esa cuenta.
2. Consultar el correo exacto de una cuenta existente. El servidor comprueba la
   identidad en Supabase Auth, el rol registrado y las restricciones vigentes.
3. Seleccionar Profesor o Administrador. Para retirar esos permisos, seleccionar
   **Usuario · retirar permisos de gestión**.
4. Registrar un motivo de al menos 30 caracteres, confirmar la identidad y guardar.
   La operación conserva el rol anterior y queda registrada en Historial.

La cuenta necesita correo confirmado y no puede estar suspendida. El administrador
no puede modificar su propia cuenta; otro administrador debe hacerlo. Un conflicto
con otro cambio exige consultar de nuevo antes de guardar. Cambiar de rol no
concede ni elimina acreditaciones y el dominio del correo no asigna roles.

Para ser tutor, la persona completa una vía de validación existente y acredita
una materia. La cuenta sigue en el portal de Usuario; no hay opción “Tutor” en
el selector de roles de acceso. El filtro de tutores del directorio sí permite
encontrar usuarios con materias acreditadas.

## Auditoría y cambios técnicos

Se encontró gestión central de roles ya implementada, pero poco visible; la
descripción del profesor todavía le atribuía el catálogo. La búsqueda del
formulario dependía del directorio general y no comprobaba visualmente el correo
confirmado. El resumen solo mostraba dos contadores y el historial excluía
materias, temas y propuestas.

- `backend/src/services/admin.service.ts`: consulta exacta de identidad,
  decoración de cuentas desde `user_access`, filtros por relaciones explícitas,
  acreditaciones paginadas en bloques de 500, contadores de pendientes,
  historial paginado y filtrado sin exponer instantáneas completas. Los registros
  de inicialización con identificadores no UUID se conservan sin romper la
  consulta de nombres de responsables. Los cambios de rol reutilizan la RPC
  auditada, con control de rol previo y las protecciones SQL existentes.
- `backend/src/routes/admin.routes.ts`: añade
  `GET /api/admin/accounts/lookup?email=...` y `GET /api/admin/history`.
  Ambos requieren sesión y autorización administrativa. Se conserva la API
  anterior de auditoría por compatibilidad.
- `frontend/src/components/admin/AccountRoleManagement.tsx`: flujo completo de
  asignación/retirada, guía de responsabilidades y restricciones visibles.
- `frontend/src/components/admin/UserDirectory.tsx`: filtro de rol y acreditación
  de tutor, manteniendo suspensiones y búsqueda paginada.
- `frontend/src/components/admin/AdminOverview.tsx` y `AdminHistory.tsx`:
  resumen operativo, accesos a pendientes y bitácora legible.
- `frontend/src/pages/admin/Administration.tsx`, `services/admin.service.ts`,
  `navigation/adminNavigation.ts` y `styles/administration.css`: integran los
  componentes en el panel, conservando rutas anteriores, tokens y diseño móvil.
- `frontend/src/pages/SupportCenter.tsx`: filtros de reportes y apelaciones solo
  en modo administrativo; conserva los flujos personales existentes.
- `frontend/src/utils/inventoryUpdates.ts`: las medidas, el filtro de palabras
  y las decisiones de soporte también actualizan los contadores del panel.

No se añaden tablas, no se asignan roles a cuentas reales durante las pruebas y
no se ejecuta DDL remoto.

## Verificación

- **222 pruebas de backend aprobadas**, incluidas ocho nuevas de administración.
- **88 pruebas de frontend aprobadas**.
- **62 comprobaciones de navegador de regresión** y **9 específicas del panel**,
  sin excepciones JavaScript y con vistas de 320 y 390 px.
- Lint y build de ambos proyectos correctos. Los linters conservan advertencias;
  el build avisa de bundles grandes ya existentes.
- Consulta remota de solo lectura: roles centralizados disponibles, versión
  **41** de permisos activa, contadores, filtros por todos los roles, consulta
  exacta y bitácora operativos. No se necesitaron migraciones nuevas para la entrega del 13 de diciembre; el ajuste del 14 requiere la 042 indicada arriba.
- El filtro de tutores y el conteo de acreditaciones están probados también
  con más de mil registros; no dependen del límite por defecto de PostgREST.
- Reproductor de navegador:
  `frontend/tests/browser/check-admin-completion.mjs`.
  Evidencias en `docs/admin-completion-2026-12-13/browser/` y
  `regression-browser/`, usando exclusivamente cuentas sintéticas locales.

El workspace ya contenía eliminados 65 archivos SQL históricos. Se conservaron
esas eliminaciones. Para ejecutar toda la regresión SQL se materializó una copia
aislada del código actual con los SQL del commit `ac747be` en
`.catalog-tools/admin-validation.local/`, excluida de Git. No se restauraron
archivos sobre el trabajo del usuario. Las suites SQL del workspace principal
requieren esos archivos o una copia equivalente para volver a ejecutarse.

La prueba de asignación/retirada utiliza fixtures de navegador y la regresión
SQL comprueba la autoridad real en PostgreSQL embebido. No se cambiaron roles
de personas reales para probar el formulario. La cola existente de reportes
mantiene su límite de 100 incidencias recientes y lo informa en la vista; sus
contadores del resumen sí consultan el total.

## Despliegue local

Se utiliza la configuración habitual de Docker sin modificar sus volúmenes:

```powershell
docker compose --env-file backend/.env --parallel 1 build backend frontend
docker compose --env-file backend/.env up -d --no-deps backend frontend
```

Frontend y backend se reconstruyeron y actualizaron. Se recuperó Docker Desktop
en segundo plano cuando su motor no respondía. La comprobación final confirmó los
tres servicios saludables y respuestas HTTP 200 en inicio, salud y catálogo de
1.466 materias; consulta de cuentas e historial responden 401 sin autenticación.

El servicio ML no cambia. Los procesos temporales de navegador y Vite de pruebas
se cerraron después de la validación. El resumen verificable está en
`docs/admin-completion-2026-12-13/verification-summary.json`.
