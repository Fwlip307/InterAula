# InterAula para la comunidad Duoc UC

El catálogo activo contiene exclusivamente Duoc UC. Se retiraron los catálogos
multiinstitución y las asignaturas genéricas que no estaban vinculadas a una malla.
Las sedes conservan sus identificadores anteriores para respetar las preferencias
guardadas. Casa Central se excluye de la selección de sedes académicas.

## Catálogo simplificado

El apartado administrativo queda únicamente en **Materias**: búsqueda, creación,
edición y consulta de mallas Duoc UC. Se retiraron las otras dos pestañas y sus
contadores del resumen. Los enlaces antiguos de temas y propuestas llevan al
catálogo de materias, sin reabrir esas vistas.

Los intereses existentes conservan su función interna de búsqueda y
recomendaciones. El envío de propuestas se retiró del portal de tutor y la API
rechaza nuevas propuestas y la edición de temas con 410; se verificó que no había
propuestas pendientes. Se conserva la consulta histórica y los datos anteriores;
no se borraron tablas ni preferencias y no hace falta una migración nueva.

Las capacidades de acreditación y desarrollo del tutor continúan disponibles.
Los apartados siguientes documentan la estructura previa y la limpieza realizada.

## Gestión del catálogo y limpieza del 14 de diciembre

- **Materias:** asignaturas utilizadas en acreditaciones, tutorías, talleres y
  recursos; el administrador mantiene sus nombres y áreas. Los profesores
  evalúan la preparación de los tutores.
- **Temas de interés:** etiquetas y palabras relacionadas para búsquedas,
  preferencias y recomendaciones de la comunidad.
- **Propuestas de tutores:** solicitudes para incorporar materias o temas,
  revisadas por administración con incorporación, correcciones o rechazo.

La pantalla explica el propósito de cada pestaña y conserva los cambios
versionados internamente, sin mostrar el número de versión como información
principal de cada registro.

Se retiraron de Supabase cuatro materias DEMO, tres cuentas de muestra, tres
apuntes, un proyecto con su vacante y un hilo de prueba con su respuesta. El
usuario aprobó expresamente la retirada completa de ese hilo. También se
retiraron tres intentos de evaluación fallidos, sin puntos ni acreditación,
y tres ofertas sin verificar vinculadas a esas materias ficticias.

Se preservaron las tres rutas y sus doce etapas. Dos rutas dejaron de depender
de identificadores DEMO: Desarrollo Web apunta a la materia real y Python
mantiene su nombre como tema sin una asignatura ficticia asociada. Dos registros
de evaluación conservaron sus puntuaciones y normalizaron el nombre de materia.
No se transfirieron ni concedieron acreditaciones y el avance del 50 % se conservó.

El catálogo actual tiene **1.462 materias y 22 temas**, con cero cuentas ficticias
y cero registros visibles con marcas DEMO/PRUEBA en la verificación final. Se
compararon 1.606 registros conservados con el respaldo. Las cifras de importación
más abajo describen el estado anterior a esta limpieza.

El respaldo de datos y archivos está en `docs/cleanup-2026-12-14/*.local`,
excluido de Git; no equivale a una copia completa de PostgreSQL. El plan
comprobó identidades de origen, permisos, referencias, intentos y acreditaciones.
La ejecución dejó puntos de control para reanudarse sin repetir operaciones y
un registro operativo en la bitácora. Se reconocen únicamente los cambios de
contadores y fechas provocados por los borrados de hijos ya confirmados;
un cambio de contenido ajeno o un nuevo aporte detiene la retirada.

Código de mantenimiento:

- `backend/src/lib/syntheticDataCleanup.ts`: plan verificable y protección del
  progreso, acreditaciones e interacciones reales.
- `backend/src/scripts/retireSyntheticData.ts`: aplicación sobre respaldo revisado,
  comprobación de cambios, archivos privados y puntos de control.
- `backend/src/lib/catalogNames.ts`: impide reintroducir marcas ficticias en los
  nombres del catálogo y las propuestas mediante las API.
- Los comandos de creación de cuentas de presentación y de la muestra breve
  están retirados; las pruebas siguen usando datos aislados.
- Se retiró el componente sin uso de demostración de recomendaciones y sus
  métodos, tipos y referencias de API del cliente. Los endpoints antiguos
  continúan respondiendo 404.
- Las evidencias históricas y los fixtures de pruebas no se cargan en producción.

Ver `docs/cleanup-2026-12-14/verification.json` para cantidades y conservación.
No se necesitó una migración nueva para ejecutar esta limpieza. Pasaron 237 pruebas
de backend, 88 de frontend y 62 comprobaciones de navegador. Docker quedó
actualizado con los tres servicios saludables. La API pública confirmó 1.462
materias sin marcas ficticias, un hilo real y una biblioteca sin apuntes de muestra.

## Fuentes y cobertura

Fuente: https://malla.duoc.cl/malla/ y los HTML públicos enlazados desde las mallas
de https://www.duoc.cl/. Consulta realizada el 12 de diciembre de 2026.

- 9 escuelas y 91 entradas de carrera del índice público.
- 96 mallas procesadas al incluir las cinco especializaciones de Informática.
- 1.429 nombres de asignatura, con los códigos y las relaciones carrera/escuela.
- Los bloques flexibles sin código de asignatura se conservan como metadatos del
  plan y no se convierten en asignaturas inventadas.
- Cada malla conserva su URL de fuente y la huella SHA-256 del HTML consultado.

La consulta de una malla no identifica por sí sola el año de ingreso, su vigencia
para un estudiante, una equivalencia oficial ni su oferta en cada sede. Las
relaciones carrera/sede no se deducen de coincidencias de nombres.

## Aplicación

El perfil muestra Duoc UC como institución fija y permite elegir carrera y sede.
El servidor rechaza otras instituciones en las actualizaciones del perfil.
El campo está deshabilitado visualmente con candado en perfil, comunidad y
solicitud de respaldo docente. La API solo acepta el valor exacto `Duoc UC` y
el servicio lo fija también al guardar otros cambios del perfil.
Esto no restringe los correos con los que se inicia sesión ni otorga roles.

El bloqueo de escrituras directas en PostgreSQL está preparado y probado en
`supabase/migrations/040_locked_duoc_institution.sql`. **Su activación remota
está pendiente:** requiere ejecutarlo desde una conexión SQL administrativa o
el SQL Editor de Supabase. La clave REST del servidor no permite ejecutar DDL.
El script fija el valor predeterminado, normaliza esa columna de los perfiles
existentes y crea una restricción y un trigger para las nuevas cuentas y los
cambios directos. No modifica roles ni acreditaciones.

La comunidad permite explorar todo Duoc, la misma sede o sedes de la misma comuna.
Las preferencias antiguas de otras instituciones se normalizan al consultar el
formulario, sin cambiar la identidad pública de una cuenta automáticamente.
Las recomendaciones excluyen orígenes explícitos de otras instituciones.

El profesor puede consultar mallas por escuela/carrera, buscar nombres y códigos,
ver periodos y abrir la fuente oficial. La gestión de materias, temas y propuestas
corresponde al administrador con la migración 041; el profesor conserva la consulta
y la acreditación de tutores. Se reutilizan las materias persistidas y sus identidades.

## Importación realizada

Se conservaron las 45 materias previamente existentes. El importador añadió
1.421 materias ausentes y dejó 1.466 registros en Supabase. Las ocho coincidencias
por nombre conservaron sus identidades; las 37 materias anteriores restantes se
mantienen para respetar el catálogo histórico y sus referencias. No se modificaron
usuarios, roles, contraseñas ni acreditaciones.

Los respaldos del catálogo anterior y de los registros insertados están en
`docs/duoc-catalog/*.local`, excluidos de Git. No son un respaldo completo de la base.

La consulta pública pagina en bloques de 500 para superar el límite habitual de
1.000 filas por respuesta sin perder asignaturas. Los códigos y las fuentes se
añaden a la respuesta sin sustituir los UUID de los registros existentes.

## Mantenimiento

Desde la raíz de la aplicación:

```powershell
# Volver a extraer las fuentes ya descargadas, sin red:
python tools/catalog/import_duoc_catalog.py
# Consultar de nuevo las fuentes oficiales:
python tools/catalog/import_duoc_catalog.py --refresh
```

El extractor usa únicamente la biblioteca estándar de Python, valida la estructura
y mantiene el catálogo anterior si una malla no se puede extraer. Genera los JSON
del frontend y del backend desde las mismas fuentes. La caché local se excluye de Git.

Desde `backend`, con la configuración privada del entorno correspondiente:

```powershell
# Consultar diferencias; no modifica la base:
node --import tsx src/scripts/importDuocSubjects.ts
# Añadir únicamente materias ausentes, con respaldo previo:
node --import tsx src/scripts/importDuocSubjects.ts --apply
```

El importador no borra ni renombra registros. Las equivalencias y acreditaciones
requieren los procesos académicos de la plataforma.

Para actualizar los contenedores con la configuración habitual:

```powershell
docker compose --env-file backend/.env up -d --build
```
