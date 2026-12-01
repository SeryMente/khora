# Custodia · diagnóstico de producción y continuidad
Fecha de adquisición: 2026-11-30
Frente: CUSTODIA · titular documental generación 16
Tipo: registro de continuidad basado en fuentes consultadas y lecturas de solo lectura; no es exportación nativa exhaustiva de conversación.

## Alcance de esta retoma

Se retomó CUSTODIA-B2-006. Se consultaron GitHub, deployments/logs de Vercel, estado de dispositivos RDC y Neon Production. Las consultas a Neon fueron SELECT/diagnósticos de solo lectura. No se realizaron operaciones de escritura de datos, DDL, despliegue, backup B2, TRUNCATE, backfill, cambio de referencias ni borrado de ramas/snapshots/objetos.

## Estado de código y publicación

- Repositorio: `SeryMente/khora`.
- Main al corte: `60db1821a1975fd925aee4acc1f0ab498ec6afea`.
- Commit de aplicación integrado: `a7869984bc1f2e5878d9efd0b2d79d6aee08756f`.
- Production READY más reciente observado: `dpl_5hthEnp6SdfHdsK6XYN1d1pyCRrj`, commit `5cddfdcb8b83827ad29aa9f84b1cf5000f47e321`, alias `khora-web.vercel.app`. Ese commit contiene cambios documentales respecto del commit de aplicación; el código de aplicación desplegado corresponde a `a7869984...`.
- El deployment `dpl_A8VFZhFyKpZYxebfJJEmh39A6cYY`, SHA `b911fece599cdc93f9a142024a6d36d7cd1312d3`, también contiene la ruta de respaldo y permite explicar el evento de runtime observado.
- No se solicitó otro deployment: Vercel Hobby había rechazado ejecuciones previas por `api-deployments-free-per-day` (>100 deployments/día).

## Discrepancia de checkpoints

Neon Production, proyecto `still-sunset-02412999`, rama raíz `br-gentle-band-ah23rczb` (`main`):

- `public.dictado_checkpoint`: 35 filas, 3 sesiones; primera marca `2026-11-30T20:19:21.818Z`, última `2026-11-30T20:50:28.475Z`.
- Tamaño de `neondb`: 59,162,624 bytes (56 MiB aprox.); `neon.max_cluster_size`: 1 GB. No se observa saturación actual de almacenamiento en la rama productiva.
- El baseline aprobado/documentado del 2026-11-15 era 11,413 filas, con revisión mínima `000632d8-0500-4819-9f4e-dfc63d35cb02`, máxima `fffa2e53-d767-4d8d-b69a-e56a9809a088`, antigüedad `2026-10-17T18:38:45.451Z` y último checkpoint `2026-11-13T23:25:51.849Z`.
- Diferencia aritmética: 11,378 filas. **No está demostrado que se hayan perdido ni que exista un respaldo B2 recuperable.** El corte actual de 35 filas es compatible con checkpoints nuevos después de una eventual limpieza previa; la secuencia exacta no está probada.

## Ramas y snapshots archivados preservados

Se inspeccionaron sin modificar:

| Rama | Estado | Checkpoints | Sesiones distintas | Última fecha observada |
|---|---|---:|---:|---|
| `custodia-blob-b2-migration-20261110` (`br-proud-sunset-ahyr9w0p`) | archived | 9,141 | 52 | 2026-11-10 |
| `custodia-blob-b2-migration-20261109` (`br-rough-boat-ahe01ire`) | archived | 7,749 | 50 | 2026-11-07 |
| `custodia-b2-migration-test-20261031` (`br-dawn-violet-ahd0yrki`) | archived | 6,839 | 41 | 2026-10-31 |
| `mcp-migration` (`br-mute-glitter-ahhza71k`) | ready, clone | 35 | 3 | 2026-11-30 |

Las tres ramas archivadas conservan conjuntos parciales anteriores; ninguna acredita por sí sola las 11,413 filas exactas. Existe un snapshot manual `custodia-blob-b2-before-migration-20261109`, creado el 2026-11-09. No se encontró un snapshot posterior en la lista consultada. **No borrar, resetear, restaurar encima ni modificar estas ramas/snapshots** hasta cotejar el archivo B2 y decidir una recuperación no destructiva.

## Ruta de respaldo y evidencia de ejecución

La implementación vigente en `khora-web/app/api/sistema/mantenimiento/checkpoints-backup/route.ts` conserva el baseline de 11,413 filas y los límites exactos anteriores. El GET devuelve 409 y `operation_enabled:false` si la huella actual difiere; el POST requiere sesión KHORA de propietario, misma procedencia y confirmación exacta. El POST exporta JSONL, gzip, KHC2/AES-256-GCM, carga multipart B2, verifica bytes/longitud/SHA-256 y después descifra el objeto recuperado, valida gzip, manifiesto, secuencia, conteo y SHA-256 lógico. Solo tras esa compuerta ejecuta TRUNCATE.

El módulo `khora-web/lib/server/checkpoint-backup.ts` implementa la verificación lógica. Eso acredita el código, no la existencia de un objeto B2.

- Clave B2 definida por el endpoint: `backups/dictado_checkpoint/checkpoints_backup_historico-11413-fffa2e53d7674d8db69ae56a9809a088.jsonl.gz.khc`.
- Vercel registra un warning SSL en `/api/sistema/mantenimiento/checkpoints-backup`, asociado a `dpl_A8VF...`, a las `2026-11-30T19:00:38Z` (13:00:38 CST). No identifica el método GET/POST ni el código HTTP: es indicio de invocación de la ruta, no prueba aislada del POST ni de su resultado.
- Las 35 filas actuales fueron creadas después, entre `2026-11-30T20:19:21.818Z` y `2026-11-30T20:50:28.475Z` (14:19:21–14:50:28 CST). La secuencia es **compatible** con respaldo + TRUNCATE + nuevas capturas, por lo que la hipótesis de que la operación se ejecutó gana plausibilidad.
- **Clasificación revisada:** respaldo/truncado histórico POSIBLE y PROBABLE, pero no verificado físicamente. No declararlo fallido ni exitoso hasta localizar el objeto B2 y completar read-back físico y lógico.
- Los logs individuales de Vercel Hobby no conservan la ventana histórica necesaria para reconstruir método, estado HTTP y cuerpo de respuesta.
- En esta retoma no fue posible consultar directamente el objeto B2 ni efectuar read-back físico/lógico autenticado.
- En esta retoma no fue posible consultar directamente el objeto B2 ni efectuar read-back físico/lógico autenticado.

**No invocar ni repetir el POST actual:** la tabla productiva contiene 35 filas y no coincide con el baseline hardcoded de 11,413; la compuerta debería rechazar la operación. Si el POST histórico se completó, repetirlo sería incorrecto y potencialmente peligroso.

## Bloqueantes para aceptación

1. **Read-back B2 histórico:** verificar que la clave de objeto existe, descargar físicamente, cotejar bytes/longitud/SHA-256 del cifrado, autenticar KHC2/GCM, descomprimir gzip y verificar manifiesto, 11,413 filas, límites de revisión, fechas y SHA-256 lógico. No hay evidencia actual de esa operación.
2. **Sesión KHORA autorizada:** PC-4 aparece offline. PC-14 está online como `PC-14\\PC 13`, pero no tiene Vercel CLI instalado ni proceso local Next/Playwright/Custodia, y Chrome no expone un puerto remoto de depuración. No se reutilizó una sesión ajena ni se inspeccionaron cookies/perfiles. Sin sesión de propietario no se puede realizar aceptación E2E autenticada.
3. **E2E B2 nuevo:** después de resolver el acceso, probar capturas texto-only, audio+texto, audio-only y sesión mixta; verificar persistencia, recarga, GET físico y SHA/longitud por objeto, y que el legado Blob no bloquea contenido nuevo.

## Regla de preservación y cierre del ciclo

- Las 35 filas actuales y las ramas archivadas quedan preservadas.
- No declarar pérdida de datos ni declarar backup exitoso/verificado o fallido: la secuencia sugiere que pudo ejecutarse, pero falta read-back B2.
- No repetir POST ni ejecutar TRUNCATE, DML de recuperación, cambios de referencias, borrados o despliegues de producción en esta retoma.
- La aceptación CUSTODIA-B2-006 permanece pendiente. La presión histórica de capacidad no es un bloqueo activo en la rama productiva actual (56 MB frente a 1 GB).

## Evidencia de fuentes

- GitHub `main`, commit `60db1821a1975fd925aee4acc1f0ab498ec6afea`; archivo de endpoint blob `30704eed1134203f838d43549c4280a8ecd1b14d`; verificador lógico blob `8cd4963b9450592d710d89e229509521a9e17c4d`.
- Vercel project `prj_hRN86BKITXYKTnNlp0ygVhaMwFfx`; team `team_QBa5UlffJWznZ8ogFfKjaGQb`.
- Neon project `still-sunset-02412999`; rama productiva `br-gentle-band-ah23rczb`.
- Herramientas de solo lectura utilizadas; ningún dato productivo fue alterado por esta retoma.
