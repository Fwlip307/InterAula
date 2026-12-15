# Pruebas de módulos de InterAula — 15 de diciembre de 2026

**Actualización:** las cuentas ya tienen datos simulados en tres materias y la migración
044 de chats figura activa. Consulta [el conjunto y sus flujos](DATOS_SIMULADOS_3_MATERIAS_2026_12_15.md).
Las instrucciones siguientes describen también el recorrido manual desde cero.


Las cuatro cuentas fueron creadas a petición del propietario. Son cuentas de prueba
identificadas como tales, con correo confirmado para entrar sin enviar emails.
Los administradores anteriores se conservaron.

| Cuenta | Correo de acceso | Estado |
| --- | --- | --- |
| Tutor de pruebas | qa.tutor@interaula.example.invalid | Usuario con acreditación por materia |
| Alumna de pruebas | qa.alumno1@interaula.example.invalid | Alumna, sin acreditación |
| Alumno de pruebas | qa.alumno2@interaula.example.invalid | Alumno, sin acreditación |
| Profesor de pruebas | qa.profesor@interaula.example.invalid | Profesor designado |

Correos y contraseñas están en `docs/pruebas-modulos-2026-12-15.local/ACCESOS.local`.
El archivo está excluido de Git. Se comprobó el ingreso de las cuatro cuentas.

El tutor está acreditado en **Programación de Algoritmos**, una materia existente.
Se recorrieron solicitud de aval docente, ejercicio, entrega, defensa y aprobación
con las cuentas de tutor y profesor. Tanto la evidencia como el dictamen señalan
que se trata de una simulación funcional, sin certificar a una persona real.
La disponibilidad para tutorías quedó activada; configura los horarios desde su perfil.

Utiliza navegadores o perfiles separados para mantener las sesiones simultáneas.
Varias pestañas del mismo perfil comparten la sesión.

## Recorrido manual sugerido

1. **Bienvenida y perfil:** entra con cada alumno, elige carrera e intereses y comprueba
   que llegue después al inicio. Edita perfil, avatar y preferencias de aprendizaje.
2. **Tutorías:** con un alumno busca Programación de Algoritmos, abre al tutor y solicita
   una sesión futura. Desde el tutor acepta o rechaza; comprueba las agendas de ambos.
3. **Aula y seguimiento:** entra con ambos a una sesión aceptada, comprueba la sala,
   los estados de asistencia y el cierre. Valora una sesión que cumpla los requisitos.
4. **Talleres:** publica un taller desde el tutor, inscríbete desde un alumno y comprueba
   cupos y acceso. Desde el profesor revisa su acceso como colaborador.
5. **Apuntes y recursos:** crea un apunte, prueba edición, adjuntos y visibilidad;
   abre el contenido desde otra cuenta y comprueba la descarga cuando corresponda.
6. **Foro y desafíos:** publica una pregunta desde un alumno. Responde y vota desde
   otro. Desde el profesor crea un desafío, recibe propuestas y entrega retroalimentación.
7. **Proyectos:** crea un proyecto, publica vacantes y solicita participación desde otro
   alumno. Revisa las solicitudes y las funciones del equipo.
8. **Aprendizaje:** crea una ruta, avanza etapas y revisa tareas, evaluaciones y progreso.
   Comprueba también el orientador y las opciones de accesibilidad y Modo Calma.
9. **Para ti:** configura intereses diferentes y verifica coincidencias reales de apuntes,
   foro, proyectos, talleres y personas. Con pocos perfiles funciona la afinidad;
   no se garantiza un agrupamiento K-means con este conjunto pequeño.
10. **Mensajería:** inicia un chat alumno–tutor, envía y lee mensajes desde ambos perfiles.
    Tras activar la migración 044, prueba eliminar solo para ti y anular un envío propio.
11. **Profesor:** usa al segundo alumno para iniciar otra acreditación y recorrer la
    asignación de ejercicio, entrega, defensa y dictamen desde la interfaz.
12. **Administrador:** revisa usuarios, roles, materias, moderación del foro, reportes,
    filtro de palabras e historial. Para probar bans o eliminación usa las cuentas
    de alumnos; esas acciones pueden impedir que sigan el recorrido.

Esta lista es un recorrido manual propuesto: no afirma que todos los módulos se hayan
validado con estas cuentas. Se verificaron su acceso, roles y acreditación simulada.

## Activar las acciones de mensajería

Ejecuta `supabase/migrations/044_direct_chat_deletion.sql` en el SQL Editor de Supabase.
La instalación agrega dos campos de estado por participante y operaciones protegidas;
no borra chats al instalarse y puede ejecutarse de nuevo.

- **Eliminar chat para mí:** conserva la copia del interlocutor. El historial anterior
  deja de devolverse para quien lo eliminó, incluso al reabrir. Los mensajes nuevos
  hacen reaparecer la conversación.
- **Anular envío:** retira únicamente un mensaje propio para ambos y recalcula la vista
  previa. La otra sesión se sincroniza al volver a la ventana o en un máximo habitual
  de ocho segundos con la pestaña visible.
- Ambas acciones solicitan confirmación. Un tercero no puede usarlas en chats ajenos.
- Mientras no se instale la migración, las acciones permanecen deshabilitadas.

Se probaron permisos y RLS en PostgreSQL aislado, el esquema histórico completo y la
repetición de la migración, además de confirmaciones, errores y diseño móvil en navegador.
