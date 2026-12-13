# Panel de administrador completo — 13 de diciembre de 2026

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
| Foro y desafíos | Participación y herramientas existentes dentro del panel |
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
  exacta y bitácora operativos. No se necesitan migraciones nuevas para esta entrega.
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
