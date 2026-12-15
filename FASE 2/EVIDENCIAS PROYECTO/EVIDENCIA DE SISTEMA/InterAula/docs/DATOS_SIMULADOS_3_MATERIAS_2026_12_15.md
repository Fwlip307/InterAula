# Datos simulados: tres materias — 15 de diciembre de 2026

El conjunto `qa-modulos-3m-20261215` está cargado en Supabase. Utiliza exclusivamente
las cuatro cuentas de prueba y las materias existentes siguientes; no agrega materias
ni modifica las cuentas de otras personas.

| Materia | Temas de los ejemplos |
| --- | --- |
| CÁLCULO DIFERENCIAL | Funciones, límites y derivadas |
| Programación de Algoritmos | Variables, condiciones y ciclos |
| Programación de Base de Datos | SELECT, JOIN y transacciones |

Se incluyó Cálculo porque el piloto adaptativo actual trabaja con esa materia.
Los títulos y textos de los ejemplos llevan `[PRUEBA CALCULO]`,
`[PRUEBA ALGORITMOS]` o `[PRUEBA DATOS]`.

## Qué quedó cargado

Hay tres ejemplos principales por materia y módulo, distribuidos entre las cuentas
según sus permisos. Los registros relacionados respetan las restricciones del sistema.

| Módulo o relación | Ejemplos |
| --- | ---: |
| Apuntes y recursos | 9, con 3 PDF descargables |
| Foro | 9: 3 preguntas, 3 debates y 3 desafíos |
| Respuestas y propuestas | 27 |
| Proyectos colaborativos | 9 |
| Vacantes | 27 |
| Postulaciones a proyectos | 18: 9 pendientes, 6 aceptadas y 3 rechazadas |
| Entregables | 27, con 9 comentarios de seguimiento |
| Rutas de aprendizaje | 9, con 27 etapas |
| Tareas de estudio | 9 |
| Ideas y dudas privadas | 9 |
| Evaluaciones de temas | 9 resultados simulados |
| Tutorías | 9: 3 pendientes, 3 aceptadas y 3 canceladas |
| Talleres | 9: 5 programados, 1 en curso y 3 completados |
| Inscripciones a talleres | 15 |
| Chats | 9, con 27 mensajes |
| Avisos preparados | 9, además de los generados por los flujos |
| Reportes para administración | 9 casos abiertos, sin sanciones |
| Filtro de palabras | 3 reglas de prueba desactivadas |
| Acompañamiento docente | Tutor acreditado en las 3 materias y 3 postulaciones pendientes de un alumno |
| Formación inclusiva | 1 solicitud pendiente, de acuerdo con el límite de una por tutor |
| Aprendizaje adaptativo | 9 respuestas simuladas de Cálculo: 3 por cuenta de alumno/tutor |

El plan base tiene 319 registros; las operaciones normales agregaron también
acreditaciones, miembros de equipos, resultados y otros registros derivados.
No se precargaron valoraciones de tutorías: requieren una sesión realizada y confirmada.
Las tres reglas del filtro están **desactivadas**, por lo que no cambian la moderación
del contenido existente.

## Con qué cuenta recorrerlo

Los accesos siguen en
`docs/pruebas-modulos-2026-12-15.local/ACCESOS.local`, excluido de Git.
Usa navegadores o perfiles distintos para mantener las sesiones simultáneas.

- **Alumna de pruebas:** tiene una ruta y una tarea por materia, con estado inicial
  pendiente; ve el contenido público, tutorías, talleres, proyectos y conversaciones.
- **Alumno de pruebas:** tiene rutas parcialmente avanzadas y tareas en progreso,
  participa en proyectos y talleres y tiene tres postulaciones de acreditación pendientes.
- **Tutor de pruebas:** ofrece las tres materias, recibe solicitudes, gestiona los
  talleres y tiene rutas al 67 % y tareas completadas.
- **Profesor de pruebas:** revisa las postulaciones del alumno y la solicitud de
  formación inclusiva, gestiona los desafíos y puede colaborar en el taller en curso.
- **Administrador existente:** puede revisar los nueve casos de prueba, el historial,
  las materias, los usuarios y las tres reglas desactivadas.

Las cuentas de prueba tienen carrera e intereses configurados para alimentar
las recomendaciones. La bienvenida inicial se omite porque ya guardaron preferencias;
los intereses siguen siendo editables desde el perfil.

## Flujos preparados para continuar

1. **Apunte → aprendizaje:** abre un resumen, descarga su PDF y continúa una ruta.
   Completa la etapa pendiente y comprueba el porcentaje.
2. **Pregunta → solución:** las preguntas tienen una respuesta aceptada y los debates
   conservan aportes de varias cuentas. Prueba editar un aporte propio o crear otro.
3. **Desafío → propuesta → revisión:** Cálculo está resuelto con una solución destacada;
   Algoritmos permanece abierto y Base de Datos está en revisión.
4. **Proyecto → postulación → equipo:** compara una postulación pendiente con una
   aceptada y una rechazada. Revisa el cupo de la vacante, el equipo y los entregables.
5. **Tutoría → aceptación → cierre → valoración:** acepta una solicitud pendiente o
   usa una aceptada cuando corresponda. El sistema exige al menos 15 minutos desde
   el horario acordado y la evidencia o las confirmaciones del cierre. Después
   permite valorar. Las fechas son las del conjunto al cargarse; si pruebas otro día,
   crea una solicitud nueva en lugar de intentar alterar un horario inmutable.
6. **Taller → inscripción → aula:** hay un taller en curso, talleres con cupos y
   talleres completos. Revisa también el historial y el acceso del profesor.
7. **Chat:** abre una conversación de las tres materias. Puedes eliminarla solo para ti
   o anular un mensaje propio para ambos participantes, con confirmación.
8. **Profesor:** revisa una postulación pendiente, asigna ejercicio, recibe la entrega
   desde el alumno y registra el dictamen. La formación inclusiva está pendiente,
   con evidencia identificada como simulada y sin afirmar una certificación real.
9. **Administración:** abre un reporte de prueba y prueba su seguimiento. Para probar
   el filtro, puedes activar una de las reglas `qa-…-expresion` y publicar ese texto
   desde una cuenta de prueba; inicialmente todas están apagadas.
10. **Personalización:** cambia intereses y compara «Para ti». Se comprobaron
    coincidencias por afinidad; el conjunto todavía no alcanza los datos necesarios
    para activar K-means. No se fabricaron agrupaciones.

## Verificación y mantenimiento

Pasaron 21 comprobaciones sobre las API reales: contenido visible, tutor disponible,
talleres, rutas, mensajes, avisos, casos propios, revisión docente, aula del profesor,
progreso adaptativo, recomendaciones y los tres PDF. También se comprobó que un alumno
no pudiera abrir la tutoría privada de otro ni entrar en administración.

Se verificó la conservación de 1.595 registros anteriores. Los cambios de configuración
se limitaron a las cuentas QA; los datos del catálogo y los demás usuarios se conservaron.
La migración 044 de mensajería figura instalada en la verificación.

[Resultado detallado](datos-simulados-3-materias-2026-12-15/verification.json).

El generador está en `backend/src/scripts/moduleQaData.ts` y el ejecutor en
`backend/src/scripts/seedModuleQa.ts`. Desde `backend` se puede verificar con:

```powershell
node node_modules/tsx/dist/cli.mjs src/scripts/seedModuleQa.ts verify
```

El plan, el respaldo previo, el manifiesto de operaciones y las copias de verificación
se guardan en `docs/datos-simulados-3-materias-2026-12-15.local`, excluido de Git.
La ejecución usa un registro de operaciones completadas para evitar duplicados.
No elimina datos y no debe regenerarse el plan de un conjunto ya aplicado.

## Complemento de trayectoria, metas adaptativas y perfiles QA

Para cubrir también los módulos que habían quedado en cero tras la carga base sin alterar cuentas reales ni evadir los triggers de integridad de PostgreSQL, se agregó el script idempotente `backend/src/scripts/seedModuleQaComplement.ts`:

- **Tutoría completada, asistencia, reseña e insignia:** se completó la sesión aceptada de **CÁLCULO DIFERENCIAL** (una vez cumplida su ventana mínima real de 15 minutos), registrando asistencia verificada en `tutoring_attendance`, una valoración en `tutoring_reviews` (promedio `9.67/10`) y el otorgamiento automático por trigger SQL de la insignia `tutoring_1` (*Primera tutoría realizada*), poblando `tutor_reputation_public` y `tutor_statistics_view`. Las otras dos sesiones aceptadas (**Programación de Algoritmos** y **Programación de Base de Datos**) permanecen en estado `accepted` respetando su horario programado y pueden completarse/valorarse desde la interfaz o re-ejecutando el script una vez cumplidos sus 15 minutos.
- **Metas adaptativas (`adaptive_learning_goals`):** 3 objetivos activos en el piloto de Cálculo (`chain`, `power-rule` y `optimization`) para `qa.alumno1`, `qa.alumno2` y `qa.tutor`.
- **Perfiles QA completos y avatares:** las 4 cuentas QA quedaron con `profile_completed = true`, sede, biografía marcada `[PRUEBA]` y avatares genéricos de InterAula (`/avatars/preset-1.svg`, `preset-2.svg`, `preset-4.svg` y `preset-5.svg`).

Comandos de validación desde `backend`:

```powershell
node node_modules/tsx/dist/cli.mjs src/scripts/seedModuleQaComplement.ts plan
node node_modules/tsx/dist/cli.mjs src/scripts/seedModuleQaComplement.ts apply
node node_modules/tsx/dist/cli.mjs src/scripts/seedModuleQaComplement.ts verify
```
