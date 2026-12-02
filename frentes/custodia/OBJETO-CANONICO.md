<!-- METACANON_VERSION=1.29; OBJECT_VERSION=0.61; OBJECT_SEAL=CUSTODIA-v0.61; SINGLE_LIVE_OBJECT=true -->
# Custodia · Objeto canónico de persistencia del frente de trabajo

> **ESTADO · VIVO · GENERACIÓN 16 · CUSTODIA-01/03/04 ABIERTAS · CUSTODIA-B2-006 ÚNICA TAREA OPERATIVA ACTIVA · RESPALDO HISTÓRICO B2 LEÍDO Y VALIDADO: 11,413 REGISTROS · NEON ACTUAL: 35 CHECKPOINTS EN 3 SESIONES · INVENTARIO DE SESIONES: 57 CHECKPOINT / 57 COMPLETE / 93 UPLOADING · RECONCILIACIÓN EXACTA ENTRE FUENTES PENDIENTE · E2E AUTENTICADO C1–C4 PENDIENTE · TRES RAMAS HISTÓRICAS Y SNAPSHOT PRESERVADOS · SIN TRUNCATE, BACKFILL, CAMBIOS DE REFERENCIAS NI BORRADO.** Identidad: CUSTODIA. Versión documental: CUSTODIA-v0.60 (candidata en rama documental; main permanece en v0.55). Metacanon: 1.29. La validación del archivo B2 acredita su contenido y 11,413 filas; no acredita por sí sola que cada fila esté reconciliada con Neon ni que el flujo nuevo haya superado E2E.
## ROADMAP EJECUTIVO · PRINCIPIO, RECORRIDO Y FINAL · 2026-12-01 · CUSTODIA-v0.53

**Este es el mapa principal para entender el esfuerzo.** El alcance operativo inmediato es **CUSTODIA-B2-006**. Este roadmap no cierra ni absorbe CUSTODIA-01, CUSTODIA-03 o CUSTODIA-04, que conservan su estado independiente.

### Dónde empieza

Partimos de tres hechos ya comprobados:

1. El archivo histórico guardado en Backblaze B2 se descargó y validó: cifrado autenticado, gzip correcto, manifiesto JSONL correcto y **11,413 registros**. El archivo tiene 712,301,997 bytes cifrados. El SHA-256 del contenido descifrado se calculó, pero el archivo no guarda un SHA lógico previo con el que compararlo.
2. La base Neon productiva muestra **35 registros** de `dictado_checkpoint`, repartidos en 3 sesiones.
3. La tabla de sesiones contiene **207 sesiones**: 57 en `checkpoint`, 57 en `complete` y 93 en `uploading`. Los números describen registros y sesiones; no son todavía el número de transcripciones únicas ni se deben sumar entre sí.

**Punto importante:** la diferencia entre 11,413 y 35 no demuestra pérdida. Primero debemos identificar qué representa cada conjunto y cotejar sus elementos.

### Qué significa terminar CUSTODIA-B2-006

La entrega estará terminada únicamente cuando:

- Las 11,413 entradas del archivo histórico estén reconciliadas por identidad con las fuentes que correspondan, o cada diferencia tenga una explicación documentada y comprobable.
- Cada transcripción candidata y su audio asociado, cuando exista, tenga una clasificación individual y una fuente identificada.
- Todo contenido declarado recuperado haya sido leído de vuelta y cotejado con su identidad e integridad; un registro, referencia o estado histórico por sí solo no cuenta como recuperación.
- Los cuatro escenarios E2E autenticados del flujo nuevo (texto solamente, audio y texto, solo audio y sesión mixta), incluida la prueba de fallo cerrado, hayan pasado.
- No queden diferencias sin explicar. Una limitación real de Vercel Blob podrá permanecer como bloqueo externo documentado para el MP3 correspondiente; nunca se etiquetará como pérdida sin prueba.

**El cierre no exige ejecutar TRUNCATE.** No se borrarán fuentes, ramas ni snapshots para declarar terminado el trabajo.

### Recorrido ciclo a ciclo

Los rótulos R0–R10 son números de lectura de este roadmap, no folios oficiales ni identificadores nativos. Cada ciclo se informará aquí y en las actualizaciones del OCP con objetivo, resultado, evidencia, límites y siguiente paso.

| Ciclo | Qué se resuelve | Estado al 2026-12-01 |
|---|---|---|
| **R0 · Preservar** | Mantener intactos el archivo B2, las ramas históricas, el snapshot y los 35 registros actuales. No ejecutar operaciones destructivas mientras exista una diferencia sin explicar. | **CERRADO** · preservación vigente; no se ha ejecutado TRUNCATE, backfill ni cambio de referencias en esta retoma. |
| **R1 · Comprobar el respaldo** | Descargar el objeto histórico exacto, autenticar su cifrado, comprobar gzip y manifiesto, y contar sus filas. | **CERRADO** · 11,413/11,413 filas verificadas. El SHA lógico calculado no tiene un SHA lógico almacenado para comparación independiente. |
| **R2 · Hacer el inventario** | Contar y clasificar las fuentes actuales y los cortes históricos, sin sumar snapshots que se solapan. | **CERRADO A NIVEL DE INVENTARIO** · 35 checkpoints actuales; 207 sesiones (57/57/93); tres ramas históricas preservadas. La coincidencia exacta entre filas del archivo B2 y filas actuales aún no está demostrada. |
| **R3 · Leer los 57 checkpoints** | Usar la lectura autenticada del servidor para comprobar qué textos cifrados pueden descifrarse y si su SHA coincide. Se registrarán resultados sin exponer el texto privado. | **BLOQUEADO POR ACCESO AUTENTICADO** · las 57 sesiones tienen texto cifrado, SHA y datos de propietario; KHORA dispone de la herramienta de lectura y validación, pero exige la sesión autenticada del propietario. No se ha descifrado ni leído el contenido en esta retoma. |
| **R4 · Revisar las 57 sesiones finalizadas** | Comprobar sus transcripciones vinculadas en `volcado`, identidad y huellas. Investigar las diferencias de SHA sin asumir corrupción. | **INVENTARIO PARCIAL COMPLETADO; LECTURA DESCIFRADA PENDIENTE** · las 57 tienen transcripción archivada; 40 conservan checkpoint cifrado y SHA. De esos 40, 37 SHA almacenados coinciden con el SHA del archivo y 3 difieren; 17 no tienen SHA de checkpoint. Son diferencias de metadatos, no prueba de corrupción. Falta cotejo tras descifrado. |
| **R5 · Aclarar las 93 sesiones en carga** | Comprobar si tienen partes de audio u otra evidencia asociada y determinar su relación con una transcripción. | **INVENTARIO DE METADATOS COMPLETADO; LECTURA FÍSICA PENDIENTE** · ninguna tiene texto de checkpoint ni `volcado_id`; 81 conservan 244 partes apuntando al Blob histórico y 12 no tienen partes registradas. No hay total esperado declarado. De las 244 partes, 25 tienen marca almacenada de verificación y 219 están pendientes; ninguna se declara recuperada físicamente. |
| **R6 · Cotejar el histórico** | Comparar identidades exactas del archivo de 11,413 filas con Neon actual y los cortes históricos. Explicar cada diferencia y evitar duplicados. | **PARCIAL** · ya se verificó que los 35 registros actuales son del 30 nov. y que el archivo B2 llega al 13 nov.; la diferencia 11,378 no representa por sí sola una pérdida. Las marcas de checkpoint de 57 sesiones caen en tres grupos temporales (35 anteriores, 20 dentro y 2 posteriores a la ventana B2). Falta cotejar los IDs exactos del archivo contra las fuentes. |
| **R7 · Probar el flujo nuevo** | Ejecutar con una sesión KHORA autenticada los cuatro escenarios E2E y comprobar lectura de vuelta desde B2, longitud y SHA. | **EVIDENCIA PARCIAL DE ESCRITURA REAL; E2E NO ACEPTADO** · el 30 nov. se registraron tres sesiones nuevas, 35 revisiones y 13 partes de audio B2 en dos sesiones; el código exige GET posterior a la subida, descifrado y cotejo de tamaño/SHA antes de marcarlas verificadas. Una sesión finalizada tiene MP3 completo. Falta la prueba autenticada de recarga/lectura y cerrar C1–C4. |
| **R8 · Preparar la solución segura** | Con los resultados anteriores, escribir un plan concreto por unidad: fuente, destino, identidad, comprobación, duplicados y forma de revertir. | **PENDIENTE** · no se diseñará un backfill a ciegas. |
| **R9 · Aplicar solo lo aprobado** | Probar primero en entorno aislado. Cualquier escritura o recuperación que cambie datos requiere autorización específica antes de ejecutarse. | **BLOQUEADO POR AUTORIZACIÓN Y PRUEBAS** · no hay permiso implícito para alterar producción, hacer backfill, cambiar referencias o borrar fuentes. |
| **R10 · Verificar y cerrar** | Volver a leer lo recuperado, cotejar evidencias, explicar todas las diferencias y emitir el cierre de CUSTODIA-B2-006. | **PENDIENTE** · solo se cierra cuando se cumpla la definición de terminado de esta sección. |

### Qué queda fuera de este cierre

- **CUSTODIA-01, CUSTODIA-03 y CUSTODIA-04:** siguen abiertos con sus propios objetivos y evidencia; no se cierran al completar B2-006.
- **CUSTODIA-B2-002 y CUSTODIA-B2-005:** siguen diferidas mientras Vercel Blob no permita lectura y el operador no autorice expresamente la migración histórica.
- **CUSTODIA-B2-007 y CUSTODIA-RES-001/002:** siguen diferidas.
- **CUSTODIA-02:** permanece retirada; su identificador no se reutiliza.

### Regla de comunicación: ningún ciclo se omite

En cada actualización visible se indicará siempre: **ciclo actual → qué buscamos → qué quedó comprobado → qué no se tocó → siguiente ciclo**. Si un ciclo no puede avanzar, se mostrará como bloqueado o pendiente y se dirá qué evidencia o autorización falta. No se presentará una suposición como resultado.

**Siguiente ciclo operativo:** R3 · lectura autenticada de los 57 checkpoints. El roadmap queda incorporado al único OCP; la lista provisional no se convierte en un segundo documento de estado vivo.

---

## Diagnóstico de recuperación R3–R5 · 2026-12-01 · CUSTODIA-v0.54

### Resultado de lectura no destructiva

- **Neon consultado:** rama productiva `br-gentle-band-ah23rczb`, base `neondb`, rol `khora_lector`. Solo consultas SELECT y lectura de esquema; no se ejecutaron DML ni DDL.
- **R3 — 57 sesiones en checkpoint:** las 57 conservan `checkpoint_text` cifrado, `checkpoint_sha256` y metadatos de propietario. Solo una tiene filas en `dictado_checkpoint`; 56 no tienen filas de revisión, pero sí mantienen el checkpoint cifrado en `dictado_session`. El código de KHORA permite leer ese último checkpoint, descifrarlo y comprobar SHA/snapshot; la operación requiere una sesión autenticada que confirme al propietario. No se obtuvo esa sesión en esta retoma. No se leyó ni se expuso el texto.
- **Audio de R3:** 44 sesiones tienen 1,643 partes registradas; 1,389 partes de 5 sesiones apuntan a B2 y 254 partes de 39 sesiones a Vercel Blob. Todas tienen URL registrada, bytes positivos y SHA-256 con formato válido; todas las 1,643 tienen marca de metadata `verificado`, que no equivale a lectura física actual. Dos sesiones muestran tres índices ausentes dentro de sus rangos observados. No hay total esperado declarado para este grupo.
- **R4 — 57 sesiones completas:** las 57 tienen vínculo a un registro `volcado` con texto cifrado. 40 tienen además checkpoint cifrado y SHA. Treinta y siete de esos 40 valores SHA almacenados coinciden entre checkpoint y volcado; tres difieren y 17 sesiones no tienen SHA del checkpoint. Estas comparaciones son de metadatos, no de contenido descifrado. Las 28 sesiones que tienen partes de audio reúnen 896 partes: 770 en B2 (8 sesiones) y 126 en Blob (20 sesiones). De las 896, 797 tienen marca almacenada `verificado` y 99 `pendiente`. Dos registros usan índice 0, incompatible con el verificador de partes 1-based; no se corrigen ni alteran aquí. Todas las 28 sesiones con audio tienen un total esperado que coincide con el conteo de partes registrado. Las otras 29 sesiones no tienen partes de audio registradas; eso no prueba por sí solo que nunca hayan tenido audio asociado.
- **R5 — 93 sesiones en carga:** ninguna tiene checkpoint cifrado, SHA de checkpoint o `volcado_id`. 81 sesiones conservan 244 partes registradas, todas apuntando a Vercel Blob; 12 no tienen partes. De las 244 partes, 25 tienen marca almacenada `verificado` y 219 `pendiente`. No hay `total_partes` declarado, por lo que no puede determinarse completitud a partir del inventario. Once sesiones contienen índice 0 (once partes); una sesión tiene un hueco dentro del rango observado. Las URLs y huellas almacenadas existen, pero no se han releído los objetos físicos.
- **MP3:** hay 5 objetos B2 en estado disponible con bytes, SHA y `captura_completa=true`; 15 objetos Blob en estado disponible con bytes y SHA, pero sin captura completa acreditada; 2 B2 fallidos conservan URL/bytes/SHA pero sin captura completa; 27 fallidos no tienen URL. El estado disponible no sustituye la relectura física del MP3.
- **R6 — comparación histórica:** los cortes de ramas de 31 oct, 9 nov y 10 nov se solapan; no se suman. La comparación anterior confirmó igualdad de IDs en sus días comunes. El archivo B2 validado contiene 11,413 filas hasta 13 nov, 2,272 más que el corte de 10 nov; el endpoint de lectura de vuelta solo entrega conteo y límites, no el conjunto completo de IDs ni un digest comparable. La reconciliación exacta del archivo B2 con Neon/ramas sigue pendiente.

### Hallazgo metodológico que evita un falso diagnóstico

`volcado.texto` se conserva cifrado mediante `cifrarTexto`. Por tanto, calcular SHA directamente sobre el contenido almacenado cifrado y compararlo con el SHA del texto en claro es una comparación inválida. El intento de SQL sobre ciphertext no se toma como fallo de integridad, mismatch ni evidencia de corrupción. La comprobación válida debe descifrar dentro de KHORA con la sesión de propietario y recalcular SHA sobre el texto claro, tal como hace la herramienta protegida.

### Acceso necesario para continuar

- Las herramientas de solo lectura `khora_custodia_leer_recuperacion`, `khora_custodia_verificar_integridad`, `khora_custodia_leer_archivo` y `khora_custodia_leer_audio` ya existen en el código. Verifican propietario, descifran o releen el objeto, calculan SHA/bytes y devuelven resultado sin requerir mutación.
- Estas herramientas requieren un Bearer/sesión de KHORA del propietario y scopes específicos. Esta conversación no dispone de ese contexto MCP autenticado. El dispositivo autorizado PC-14 aparece offline; no se utilizó otro dispositivo o perfil.
- En consecuencia, R3, lectura física de audio R3–R5, contenido descifrado R4 y E2E real C1–C4 permanecen sin aceptación. El siguiente paso efectivo es reanudar la sesión de propietario autorizada en KHORA y ejecutar las herramientas de lectura y verificación por sesión/página. No pegar secretos o tokens en la conversación.

### Integridad y límites

No se ejecutó INSERT, UPDATE, DELETE, TRUNCATE, backfill, cambio de referencias, restore, alteración de ramas/snapshots, modificación de objetos B2/Blob ni despliegue manual. No se declaró recuperada ninguna parte de audio solo por su metadata. Ningún texto privado de transcripción se incorporó a este documento.

## Diagnóstico temporal y evidencia de escritura reciente R6–R7 · 2026-12-01 · CUSTODIA-v0.55

### R6 · Qué significa la diferencia entre 11,413 y 35

- Las 35 filas actuales de `dictado_checkpoint` se crearon entre 2026-11-30 20:19:21.818Z y 20:50:28.475Z y pertenecen a 3 sesiones.
- El archivo B2 contiene 11,413 revisiones, con ventana de creación desde 2026-10-17 18:38:45.451Z hasta 2026-11-13 23:25:51.849Z.
- Por tanto, **35 y 11,413 describen periodos distintos**. La resta 11,413−35=11,378 no acredita pérdida ni un conjunto esperado contra el que comparar.
- En las 57 sesiones cuyo estado actual es `checkpoint`, la marca más reciente `checkpoint_en` se distribuye así: 35 antes del inicio temporal del archivo B2; 20 dentro de su ventana; 2 después de su última marca temporal. Las 57 mantienen texto cifrado y SHA en `dictado_session`. Esto permite identificar fuentes candidatas, pero no acredita por sí solo la inclusión/exclusión de cada sesión del archivo: falta comparar identidades exactas.
- El endpoint de lectura de B2 entrega conteo, límites y validación de estructura, pero no expone el listado completo de IDs ni un digest de conjunto que permita hacer aquí el cotejo exacto contra Neon. Las ramas históricas 31 oct., 9 nov. y 10 nov. son cortes acumulativos con datos solapados; no se suman.

### R7 · Evidencia real reciente de escritura B2

- En las sesiones creadas el 2026-11-30 hay 3 sesiones: 1 en estado `checkpoint` y 2 en `complete`. Las 3 conservan texto cifrado; las 2 completas tienen `volcado_id`.
- En 2 de esas sesiones se registraron 13 partes de audio, todas con localizador B2, bytes positivos, SHA-256 válido y marca `estado_verificacion='verificado'`. Una de las sesiones completas tiene un MP3 con `captura_completa=true`.
- La implementación vigente de `khora-web/app/api/audio/route.ts` (blob `af7a1f3dcffc4c96f734ee06d746d91820567fea`) realiza GET del objeto inmediatamente después de la subida, descifra los bytes recuperados y compara longitud y SHA-256 antes de llamar a `registrarParteAudio` con estado verificado. Ante fallo, conserva el original en cuarentena y no lo marca verificado.
- `khora-web/lib/server/audio-mp3.ts` relee/verifica cada parte fuente y también relee el MP3 recién cargado antes de marcar la derivación disponible y completa.
- Esta evidencia demuestra que hubo escritura B2 reciente y que el código implementa read-back post-escritura. **No demuestra todavía la recarga del navegador y recuperación en una segunda lectura autenticada**, ni sustituye los cuatro casos de aceptación C1–C4. No etiquetar los cuatro casos como aprobados.

### Efecto sobre los ciclos

- **R3:** 57 fuentes de texto cifrado localizadas; lectura descifrada sesión por sesión bloqueada por la ausencia de sesión autenticada del propietario.
- **R6:** ventana temporal reconciliada; identidades exactas del archivo histórico todavía pendientes.
- **R7:** escritura reciente y read-back inmediato demostrados por metadata y código; prueba integral post-recarga C1–C4 pendiente.

No se ejecutaron escrituras, backfill, TRUNCATE, restauraciones, cambios de referencias, reintentos MP3, migración Blob→B2 ni alteraciones de originales, ramas o snapshots. El análisis fue de lectura y revisión de código; no se expusieron transcripciones ni URLs privadas.

## Diagnóstico de producción y discrepancia de checkpoints · 2026-11-30 · CUSTODIA-v0.52

- Registro: [originales/ChatGPT-CUSTODIA-20261130-DIAGNOSTICO-PRODUCCION.md](originales/ChatGPT-CUSTODIA-20261130-DIAGNOSTICO-PRODUCCION.md), blob Git `cf32fb6c98e4d7ef14dc62295f1b3ae074852605`.
- **Producción Neon:** `public.dictado_checkpoint` contiene 35 filas en 3 sesiones (2026-11-30T20:19:21.818Z–2026-11-30T20:50:28.475Z). El baseline histórico del 2026-11-15 era 11,413: diferencia 11,378 sin reconciliar. No se puede declarar pérdida ni backup exitoso con la evidencia actual.
- **B2:** el endpoint conserva la huella hardcoded de 11,413 y solo permite TRUNCATE tras read-back físico y lógico. El código verificador está integrado, pero no se obtuvo read-back de un objeto B2 en esta retoma. Vercel registró warning SSL en la ruta a las 2026-11-30T19:00:38Z; las 35 filas actuales fueron creadas después, entre 20:19Z y 20:50Z. La secuencia es compatible con backup + TRUNCATE + nuevas capturas, por lo que la ejecución histórica es probable pero no acreditada. No repetir POST ni TRUNCATE.
- **Preservación:** tres ramas archivadas mantienen cortes de 9,141, 7,749 y 6,839 checkpoints, respectivamente; ninguna acredita por sí sola las 11,413 filas exactas. Se conserva también el snapshot manual del 2026-11-09. No borrar ni alterar ramas, snapshots u objetos.
- **Capacidad Neon:** base actual 56 MB con límite efectivo 1 GB; la saturación anterior no aparece activa en la rama productiva actual.
- **Publicación:** Production READY `dpl_5hthEnp6SdfHdsK6XYN1d1pyCRrj`, SHA `5cddfdcb8b83827ad29aa9f84b1cf5000f47e321`; contiene la misma aplicación que `a7869984...` con cambios documentales. No se disparó otro deployment.
- **Acceso:** PC-4 offline; PC-14 online como `PC-14\\PC 13`, sin Vercel CLI ni depuración remota de Chrome. Sin sesión KHORA autenticada de propietario no se puede aceptar el E2E productivo.
- **No ejecutado en esta retoma:** ningún DML/DDL, backup B2, read-back B2, TRUNCATE, backfill, cambio de referencias, limpieza de ramas/snapshots ni despliegue. La ejecución histórica de backup/truncado es probable por cronología, pero pendiente de read-back.
- **Condición de reanudación:** obtener read-back auténtico del objeto B2 histórico y una sesión de propietario autorizada; preservar los 35 checkpoints actuales y completar los casos E2E C1–C4 por separado.


## Retoma y transferencia de responsabilidad · 2026-11-30 20:05 CST

- **Transferencia:** generación 15→16. El control previo fue leído en blob `869bc53a26ec18a0dc37fe9d6c6ac828f5cfe2c6`; el nuevo control y su lectura de vuelta se registran en este mismo commit. Alias operativo `chatgpt-custodia-01a22f5d-b491-7be1-b028-748a56abe0d5`, instancia `chatgpt-custodia-INSTANCE-20261130-01A22F5D`, UUIDv7 locales `01a22f5d-b491-7dab-b311-8d5cd4dd4d59` y `01a22f5d-b491-7be1-b028-748a56abe0d5`. ID nativo no expuesto; folio pendiente. Búsqueda de colisión: 0 resultados en SeryMente/khora; unicidad global no verificada.
- **Registro de conversación:** [ChatGPT-CUSTODIA-20261130-2005.md](originales/ChatGPT-CUSTODIA-20261130-2005.md), blob Git `05d1ad60497698d00e909e4fa1510f91e4bd285a`. Es un registro de continuidad de mensajes visibles y fuentes cotejadas; no una exportación nativa exhaustiva de la conversación.
- **Gobernanza adquirida:** Samantha v400 · NX-400m; Metacanon 1.29; GOW 2.25; DUG blob `eae4e4d80e4d198b3417235c1e9f218a9ab9dd8e`. MCP normativo DESACTIVADO. No se usó RDC porque GitHub ya contenía las fuentes necesarias. No se utilizó TinyFish.
- **PR #371:** fusionada en `ebdd49c4ad07f113b964679656beecc35044e09d`; integra siete herramientas MCP Custodia solo lectura. La descripción del PR registra migración 034 de Neon producción aplicada y read-back con `khora_lector`: 72/105 columnas necesarias, cero adicionales, cero SELECT de tabla completa, cero DML y guardias true. Esta retoma no volvió a consultar Neon.
- **PR #368:** fusionada en `4211c36dd1e932442b690e87a3545919cd149245`; código de backup condicionado integrado. El propio PR declara que el backup B2, read-back físico/lógico, TRUNCATE, prueba reversible y T-05 no se habían ejecutado al cierre de la PR. 11,413 permanece como línea base histórica del 2026-11-15, no como conteo actual.
- **PR #377:** fusionada; commit de aplicación integrado en main `a7869984bc1f2e5878d9efd0b2d79d6aee08756f`. El workflow inicia deployment con `--no-wait`, espera la URL específica hasta 50m y después verifica procedencia y smoke check. La ejecución del SHA actual fue rechazada por Vercel: `api-deployments-free-per-day`, más de 100 deployments al día; no se creó deployment para ese SHA.
- **Último Production READY observado:** `dpl_A8VFZhFyKpZYxebfJJEmh39A6cYY`, SHA `b911fece599cdc93f9a142024a6d36d7cd1312d3`, alias `khora-web.vercel.app`. No corresponde al HEAD actual `a7869984...`. Una deployment anterior `dpl_GBxbwaPKNCzdsnCpRBegoeVH6Cdj` quedó CANCELED; los logs no demuestran la causa.
- **CI del SHA actual:** calidad, api-tests, khora-web-gate, UI Contract y CodeQL (JS/TS, Python, Actions) PASS. UI E2E: 17 PASS, 3 FAIL (encabezado Ingreso y botón de accesibilidad del grafo desktop/móvil). `refresh`: FAIL por referencia inexistente `khora-web/tests/unit/system_navigation.test.ts`. `deploy-and-notify`: FAIL por cuota Vercel. `npm ci` reportó 22 vulnerabilidades (12 moderadas, 9 altas, 1 crítica); no se ejecutó auditoría/remediación en esta retoma.
- **Estado funcional que no cambia:** CUSTODIA-B2-006 sigue siendo la única tarea técnica activa inmediata y su E2E autenticado está pendiente; CUSTODIA-01/03/04 siguen abiertos con sus identidades; B2-002/005/007 y RES-001/002 continúan diferidas; CUSTODIA-02 continúa retirada. El IndexedDB cifrado local de PC4 y la incidencia de audio 117 no se resolvieron ni se inspeccionaron aquí.
- **Límites:** no hubo operación de datos, TRUNCATE, backfill, cambio de referencias, cambios de credenciales ni borrado de Blob. La transferencia no elimina ninguna compuerta de producción ni de integridad.

## Decisión operativa vigente · 2026-11-10

Esta decisión sustituye, para la ejecución actual, toda instrucción anterior que colocaba el backfill histórico Blob→B2 como prioridad inmediata:

1. **Histórico Vercel Blob:** los objetos permanecen en sus localizadores actuales. Si el proveedor no permite leerlos, KHORA los identifica por archivo como temporalmente no disponibles y con recuperación/migración pendiente. No ses por la sola indisponibilidad del proveedor.
2. **Contenido nuevo:** todas las nuevas escrituras van exclusivamente a Backblaze B2. Cada escritura debe completar GET/read-back físico y comparar bytes, longitud y SHA-256 antes de registrarse como verificada. Si B2 falla, la operación falla cerrada; nunca se escribe ese contenido en Blob como fallback.
3. **Aislamiento funcional:** el bloqueo de objetos Blob históricos no debe bloquear nuevas capturas, texto, checkpoints, versiones ni edición textual. Una sesión mixta conserva el estado individual de cada parte.
4. **Lectura histórica:** permanecerá desactivada mientras Vercel Blob esté suspendido. Solo se habilitará después de reactivar el almacén y confirmar GET; esa activación no implica migración.
5. **Migración histórica:** CUSTODIA-B2-002 y el diagnóstico previo CUSTODIA-B2-005 quedan DIFERIDOS. No copiar bytes, cambiar referencias SQL/JSONB, aplicar ledger/backfill ni borrar fuentes hasta que el operador reactive/pague Blob, se confirme acceso físico y autorice explícitamente la fase de migración.
6. **Trabajo activo único de esta entrega:** CUSTODIA-B2-006. CUSTODIA-B2-007 y RES-001/002 permanecen diferidos. Los expedientes CUSTODIA-01/03/04 conservan su identidad y estado independiente.

La implementación está integrada en `main` (commit `f0224c1368fb15a3452335a44305c6efa85eef79`) y publicada en Vercel Production. El preflight B2 de solo lectura y el build de producción pasaron; la aceptación E2E autenticada permanece pendiente. Esta anotación distingue código integrado, deployment READY y prueba de persistencia en sesión real: no son estados equivalentes.

## Directriz operativa del operador · 2026-11-14 · recuperación por unidades

Esta instrucción fija cómo se cuenta, prioriza y declara la recuperación. Prevalece sobre métricas técnicas o redacciones anteriores que mezclen transcripciones, sesiones, referencias y componentes de audio.

### Unidad de custodia: definición obligatoria

Una unidad de custodia es **una transcripción individual y el MP3 que le corresponde, si ese MP3 existe**. El MP3 puede no estar presente. Por tanto:

- Una transcripción equivale a una unidad; sus fragmentos de audio, partes, filas, referencias, localizadores, archivos auxiliares o registros técnicos no crean unidades adicionales.
- La falta de un MP3 solo se registra como «sin MP3 asociado» cuando la evidencia de origen confirma que no existe o no corresponde a esa transcripción. La ausencia en una pantalla, snapshot o checkpoint no basta para afirmarlo.
- Si la transcripción está recuperada y no hay MP3 asociado, la unidad puede quedar recuperada con texto solamente.
- Si existe un MP3 asociado pero no puede leerse, registrar el estado por componente: «transcripción recuperada; MP3 pendiente/bloqueado». No duplicar ni fraccionar la unidad.
- Los informes de avance y cierre se expresan en unidades de transcripción. Los conteos de partes, referencias, filas, localizadores o archivos se conservan, cuando hagan falta, solo como diagnóstico técnico; nunca se presentan como número de unidades recuperables.

### Objetivo y regla de cierre

Recuperar todas las unidades cuyo texto y, cuando exista, MP3 asociado estén disponibles mediante fuentes y accesos autorizados. La meta es que **la única parte de contenido que quede pendiente por una limitación de proveedor sea el MP3 histórico cuyo origen permanece en Vercel Blob**.

No intentar desbloquear, reactivar, sustituir ni migrar Vercel Blob desde KHORA o desde esta asistencia. Tampoco crear un almacén sustituto, cambiar referencias ni alterar los originales. El bloqueo de Blob se mantiene como excepción temporal externa; solo se reevalúa si Vercel devuelve acceso de lectura al almacén existente o habilita una exportación oficial.

Una excepción adicional solo puede quedar pendiente cuando se identifique la unidad afectada y se documente la limitación concreta, la evidencia, las vías autorizadas ya evaluadas y la condición objetiva que permitiría reconsiderarla. Se clasificará como «bloqueada temporalmente por limitación», no como pérdida definitiva. No convertir una tarea sin ejecutar, una prueba pendiente o una falta de acceso actual en una declaración de irrecuperabilidad.

### Clasificación y validación

- **RECUPERADA:** transcripción leída de vuelta desde el destino y cotejada con su identidad/huella; si existe MP3 asociado, también debe verificarse su lectura física y su integridad.
- **RECUPERADA CON TEXTO, MP3 BLOQUEADO:** transcripción recuperada, pero su MP3 asociado permanece inaccesible por Vercel Blob.
- **RECUPERADA SIN MP3 ASOCIADO:** texto recuperado y evidencia suficiente de que esa unidad no tiene MP3 asociado.
- **BLOQUEADA TEMPORALMENTE:** limitación externa o de identidad/acceso acreditada, con condición de reanudación explícita.
- **NO DETERMINADA:** no se ha probado la identidad, la relación transcripción–MP3 o la existencia del original. No contarla como recuperada ni declararla perdida.

Los metadatos, marcas históricas de verificación, referencias o un deployment READY no sustituyen la lectura de vuelta. Para B2, no declarar recuperado un MP3 por el mero hecho de que tenga localizador o estado histórico verificado.

### Excepciones y barreras conocidas al corte

1. **Vercel Blob histórico — limitación externa confirmada.** En el corte del 2026-11-10, el almacén `khora-audio` constaba suspendido por cuota. Las pruebas de lectura de muestra terminaron sin bytes descargados y con `blob_read_forbidden`; no se obtuvo fecha de reactivación. No es una limitación que esta asistencia pueda desbloquear. Mantener los MP3 asociados como pendientes de Blob, sin marcarlos como perdidos o corruptos. Reconsiderar únicamente ante acceso de Vercel o exportación oficial.
2. **Unidades prioritarias identificadas el 2026-11-14.** El registro conservado informa 35 notas de dictado con texto cifrado y huella registrada, cada una con referencia de audio. Esto acredita material textual cifrado y asociación registrada, pero no equivale a haber leído el texto en claro ni a haber recuperado físicamente el MP3. Priorizar la recuperación/lectura autorizada del texto; clasificar el MP3 por separado bajo la limitación Blob. No asumir que este conjunto coincide con las tarjetas sin checkpoint del inventario del panel del 2026-11-10: la identidad entre ambos conjuntos no está demostrada.
3. **Capturas sin propietario o sin checkpoint en el inventario del panel del 2026-11-10.** Son barreras para el flujo normal de recuperación. No reasignar propietario sin evidencia y no inferir una unidad por cada sesión o registro. No están declaradas irrecuperables: primero se debe establecer la relación con una transcripción concreta y buscar una vía autorizada de lectura/recuperación alternativa. Solo si esa vía está demostrablemente impedida se registrará una excepción temporal.
4. **Aceptación E2E autenticada de B2 — validación pendiente, no pérdida de contenido.** El preflight de B2 y el build de producción constan aprobados, pero falta demostrar con una sesión KHORA autenticada la captura, persistencia, recarga y read-back. La falta de esa sesión impide certificar el flujo; no es una limitación de proveedor declarada irresoluble ni convierte por sí sola una unidad en perdida. Mantener la aceptación como compuerta técnica separada de la recuperación de unidades.
5. **Registros en `en_revision`.** El conjunto ya identificado como persistido y disponible para revisión no debe reingestarse ni archivarse de nuevo por el mero hecho de estar pendiente de revisión. Mantenerlo separado de las 35 unidades prioritarias hasta cotejar identidades; revisión y recuperación son estados distintos.

En consecuencia, el corte actual **no permite afirmar todavía que Blob sea el único pendiente de todo el frente**: además del bloqueo de Blob, permanecen barreras de identidad/checkpoint sin resolver y la aceptación E2E de B2 sin certificar. Ninguna de estas últimas se declara irrecuperable. La meta operativa es resolverlas por fuentes accesibles y dejar como única excepción de contenido el MP3 realmente dependiente de Blob, salvo una limitación adicional que cumpla expresamente el criterio anterior.



## 1. Control e identidad

- **Frente:** Custodia.
- **Identidad canónica:** CUSTODIA.
- **Propietario documental:** SeryMente/khora, rama main.
- **Directorio OCP:** frentes/custodia/.
- **Único núcleo operativo:** este OBJETO-CANONICO.md.
- **Control único de responsabilidad:** [CONTROL-RESPONSABILIDAD.json](CONTROL-RESPONSABILIDAD.json). Titularidad documental/operativa transferida 15→16; alias operativo `chatgpt-custodia-01a22f5d-b491-7be1-b028-748a56abe0d5`; instancia `chatgpt-custodia-INSTANCE-20261130-01A22F5D`; UUIDv7 local de conversación `01a22f5d-b491-7dab-b311-8d5cd4dd4d59`; UUIDv7 local del evento `01a22f5d-b491-7be1-b028-748a56abe0d5`; ID nativo del hilo NO EXPUESTO; folio PENDIENTE/NO ASIGNADO. El control previo leído fue generación 15, blob `869bc53a26ec18a0dc37fe9d6c6ac828f5cfe2c6`; nuevo control blob `5deecfb9c547e204970afbcc0f627e04b0071507`, cotejado en el siguiente commit documental; la lectura de vuelta del registro de continuidad se certificó contra 0b30a68466bf8deaf5cd5945b9322f4e5aed4715.
- **Registro de continuidad de esta retoma (2026-11-30 20:05):** [originales/ChatGPT-CUSTODIA-20261130-2005.md](originales/ChatGPT-CUSTODIA-20261130-2005.md), blob Git `05d1ad60497698d00e909e4fa1510f91e4bd285a`; registro de mensajes visibles y fuentes comprobadas, no exportación nativa completa. Transferencia documental/operativa 15→16, evento `CUSTODIA-TRANSFER-20261130-01a22f5d-b491-7be1-b028-748a56abe0d5`.
- **Propósito literal aprobado:** [originales/PROPOSITO-OPERADOR-2026-10-28.md](originales/PROPOSITO-OPERADOR-2026-10-28.md). La sección 4 también conserva el texto aprobado íntegro para que el propósito sea visible en el núcleo.
- **Lista de tareas:** [LISTA-TAREAS-PROVISIONAL.md](LISTA-TAREAS-PROVISIONAL.md), materialización auxiliar provisional de los pendientes; versión 0.32, alineada con persistencia nueva B2-only, estado por archivo Blob legacy y migración histórica diferida. CUSTODIA-03 y CUSTODIA-01 continúan abiertas; CUSTODIA-02 continúa retirada y su identificador no se reutiliza.
- **Inventario provisional de hallazgos:** [evidencias/INVENTARIO-RECUPERABILIDAD-INGRESOS.md](evidencias/INVENTARIO-RECUPERABILIDAD-INGRESOS.md), materialización de evidencia para CUSTODIA-01; no es un segundo estado vivo.
- **Versión y sello vigentes:** CUSTODIA-v0.55. Es una versión documental del objeto; no es una versión del producto.
- **Registro de la retoma anterior:** [originales/ChatGPT-CUSTODIA-20261106-1424.txt](originales/ChatGPT-CUSTODIA-20261106-1424.txt), instrucción textual parcial original y diagnóstico estático del límite de archivado.
- **Original de esta retoma:** [originales/ChatGPT-CUSTODIA-20261107-1157.txt](originales/ChatGPT-CUSTODIA-20261107-1157.txt), exportación preservada en main; SHA-256 `7E256B9888F2A0227632D39D22B98E9BD1316548E057E83514ADE61376A93CC5`, 42,629 bytes; lectura de vuelta exacta.
- **Original de esta retoma (2026-11-08 11:21):** [originales/ChatGPT-CUSTODIA-20261108-1121.md](originales/ChatGPT-CUSTODIA-20261108-1121.md), 39,896 bytes; SHA-256 `CB264E5979AA545F082B5CC9C59DEDA30CE9547100DB29B138A520C3592A866A`; Git blob `b7e13e3fe9fed70873535640e1124577f5b037e4`; commit `5d6cf7055f2ab5f0020bde220d078ffe077512a6`; lectura de vuelta idéntica.
- **Original de la retoma (2026-11-15 16:41):** [originales/ChatGPT-CUSTODIA-20261115-1641.md](originales/ChatGPT-CUSTODIA-20261115-1641.md), exportación completa de 2,799 líneas y 158,744 bytes; SHA-256 `4A386F6BEE4198235CA33AE8F3B910A8AA1F7152065669F746DE4EFDD95D8DFD`; Git blob `a29809023efa67ad4f6147e703be50d8778f2774`; commit `1bd2cf41b004d65b37d594cc6d1ce03fb87c6e7d`; lectura de vuelta exacta, coincidente con el archivo fuente en Downloads.
- **Copia de continuidad sanitizada de la retoma (2026-11-16 10:00):** [originales/ChatGPT-CUSTODIA-20261116-1000-SANITIZADO.md](originales/ChatGPT-CUSTODIA-20261116-1000-SANITIZADO.md), 2,801 líneas y 158,943 bytes; SHA-256 `42BF0B51CBD59BB278B9FCA7C35C5A8881C5B07C2CB435A2B2864D936C3979D6`; Git blob `05fb273e4958839e9db28b056ecc83f3f978f775`; commit `adb9f443f36650459935037bc07572667f5d324d`; read-back exacto. La fuente original completa en Downloads permanece intacta, 2,799 líneas y 158,836 bytes; SHA-256 `7B42070718E37207BF14B7281068685E1DD633743C8F0A5BEC8B3C637C8BCB0C`. La copia de repositorio omite la URL privada de conversación y dos UUID internos de filas checkpoint.
- **Instrucción de prioridad histórica:** [originales/INSTRUCCION-REORDENAMIENTO-PRIORIDAD-RECUPERACION-20261106.md](originales/INSTRUCCION-REORDENAMIENTO-PRIORIDAD-RECUPERACION-20261106.md), conserva su alcance original; no altera la decisión híbrida vigente.
- **Instrucción B2 KHORA y backfill Blob→B2 (histórica; supersedida para la fase actual):** [originales/INSTRUCCION-B2-KHORA-Y-BACKFILL-BLOB-20261109.md](originales/INSTRUCCION-B2-KHORA-Y-BACKFILL-BLOB-20261109.md), A UUIDv7 local `01a1c28e-d442-7dc9-a18f-c1fdac28de01`, blob `4f3abd8e4b2912062d3e87b9b66402bf4adf5d6d`; evento de autorización local `01a1c28e-d442-7297-911a-c7b0b5da5be1` registrado en el control de responsabilidad generación 11, blob `c29349fc4d2e07d40cd6efe583171482578db6d3`.
- **Relación con frentes existentes:** este frente es transversal. No sustituye ni duplica el objeto de Dictado de voz ([docs/frentes/dictado-voz/OBJETO-CANONICO.md](../../docs/frentes/dictado-voz/OBJETO-CANONICO.md)) ni su contrato de implementación ([khora-web/docs/CUSTODIA-DICTADOS.md](../../khora-web/docs/CUSTODIA-DICTADOS.md)).
- **Visibilidad del repositorio:** la consulta inicial de GitHub devolvió public; dos consultas posteriores devolvieron private y coinciden con el README. El estado más reciente observado es private. El momento y la causa de la diferencia, así como una posible exposición pública anterior, no están verificados.

## 2. LEER PRIMERO

1. Adquirir este objeto completo, el control de responsabilidad y los originales vigentes de instrucciones; comprobar su versión, estado y enlaces antes de continuar.
2. Consultar la fuente central de Metacanon vigente indicada en la sección 3. La metodología gobierna la forma documental; este objeto no la reemplaza ni la copia como norma paralela.
3. Para cambios relacionados con dictados, leer el [Objeto canónico de Dictado de voz](../../docs/frentes/dictado-voz/OBJETO-CANONICO.md) y [Custodia continua de dictados](../../khora-web/docs/CUSTODIA-DICTADOS.md). Ese contrato marca la implementación como presente en rama y no certificada en producción; no convertir código, mocks, compilación o respuestas HTTP en una garantía de persistencia.
4. Separar siempre propósito deseado, diseño propuesto, código inspeccionado, pruebas ejecutadas, restauración demostrada y aceptación operativa.
5. No crear otro almacén principal, espejo, tablero ni contrato paralelo para resolver un fallo de custodia. Identificar primero los sistemas existentes, sus propietarios, sus datos y sus consumidores.
6. No realizar cambios de producto, de seguridad, de credenciales, de proveedor ni de despliegue por el mero hecho de que el propósito los mencione.
7. La consulta inicial de GitHub devolvió public y dos comprobaciones posteriores devolvieron private. Aunque el estado actual observado es private, no se verificaron la causa ni el periodo de la diferencia; no guardar secretos, credenciales ni datos personales reales en este repositorio mientras no se aclare la exposición histórica.
8. El estado detallado de las tareas se mantiene provisionalmente en `LISTA-TAREAS-PROVISIONAL.md`, enlazada desde el núcleo. Es una materialización auxiliar y no un segundo estado vivo. La lista permanece provisional; CUSTODIA-02 fue retirada del plan activo y no se presenta su retirada como aprobación metodológica.
9. El inventario técnico y las evidencias minimizadas de CUSTODIA-01 se enlazan en `evidencias/INVENTARIO-RECUPERABILIDAD-INGRESOS.md`. Este archivo clasifica evidencia y límites; el estado vivo sigue en este objeto. No copiar al repositorio datos reales de dictados, audio, UUID de sesión, cookies, credenciales ni URLs privadas.

## 3. Referencia metodológica

- **Fuente normativa consultada durante la primera actualización del ciclo:** [METAPROMPT-CANONICO-SAMANTHA.html](https://github.com/SeryMente/metodologia/blob/main/gobernanza/METAPROMPT-CANONICO-SAMANTHA.html), rama main, blob a4c90bd8ff1cd360b1f1662ff55371bd1b56b4cd, Samantha v348 · NX-348m.
- **Última revalidación metodológica del ciclo 2 (histórica):** Samantha v352 · NX-352m, Metacanon 1.21, GOW v2.3; blob de archivo 94473eccb6fa71303d5908ce678f7efeb191c215.
- **Cláusulas aplicadas a este ciclo:** §3 (pendientes ordenados dentro del estado vivo); §§27 y 46 (núcleo único y materializaciones necesarias del OCP); §28 (instrucción original, crónica, evidencia y lectura de vuelta); §§39 y 48 (conservar el propósito y la ruta canónica, sin crear controles u objetos paralelos).
- **Fuente normativa actualizada para el ciclo de inventario:** Samantha v356 · NX-356m; Metacanon 1.22; GOW v2.6; blob `c364e179e8e9b6a3d566a8e690dfa1a7cce91798` de `SeryMente/metodologia/main:gobernanza/METAPROMPT-CANONICO-SAMANTHA.html`.
- **Fuente normativa histórica adquirida en C005:** Samantha v358 · NX-358m; Metacanon 1.23; GOW v2.7; blob `89a28e4d05f5baab9c4b86abdb9fbfc532690c75` de `SeryMente/metodologia/main:gobernanza/METAPROMPT-CANONICO-SAMANTHA.html`.
- **Fuente normativa revalidada en C009 (histórica):** Samantha v359 · NX-359m; Metacanon 1.24; GOW 2.8; blob `b2ff2845a5a99dc4ce3cafafc4f8e43607d48145`. Revisión manual; MCP-NORMATIVO permanece desactivado.
- **Fuente normativa revalidada en C013 (histórica):** Samantha v373 · NX-373m; Metacanon 1.26; GOW 2.14; blob `cac4525de77d4f47a8a59c25201968ecf2056b90`.
- **Gobierno vigente leído en la retoma 2026-11-06:** Samantha v377 · NX-377m; Metacanon 1.28; GOW 2.17; blob DUG `54064c8fe00f872023a455f06596061ed69062ae`; commit main `8ee2482866b3dd085e58e05006727256d0274376`. Se leyó §ARR como secuencia de adquisición, la cascada y P001/P004/P005/P037/P038/P039/P041/P042/P043, Metacanon §§4, 28, 29, 38, 41, 42, 44, 46–47 y entradas GOW de Persistencia documental, OCP, SPDF y ciclo. MCP-NORMATIVO: DESACTIVADO. No se modificó el DUG.
- **Gobierno de la retoma anterior (histórico):** Samantha v379 · NX-379m; Metacanon 1.29; GOW v2.18; DUG blob `cad464717c43733aa84b49f8c9c3af0875597fbd`. Su nota de adquisición y sus límites se conservan como antecedente histórico.
- **Gobierno vigente adquirido en la retoma actual (2026-11-09):** Samantha v384 · NX-384m; Metacanon 1.29; GOW v2.18; DUG blob `2f320e5e6e4768e9a77bc34d24b0639b47f2128d`. Se leyó §ARR completo como vocabulario de entrada; se revisaron la cascada, el CNP (P001/P004/P005/P038/P043), P012/P013, P035/P036/P039/P041/P042 y P043. MCP-NORMATIVO: DESACTIVADO.
- **Gobierno revalidado para la actualización CUSTODIA-v0.44 (2026-11-14):** Samantha v398 · NX-398m; Metacanon 1.29; fuente `SeryMente/metodologia/main:gobernanza/METAPROMPT-CANONICO-SAMANTHA.html`, blob `410c85c9afd36202c1e56cb519c677f3bc0205a`. Se adquirió §ARR y se revisaron los principios pertinentes de precedencia, autorización, no simulación, canon del repositorio y anti-ineficiencia. MCP-NORMATIVO: DESACTIVADO.
- **Gobierno adquirido para CUSTODIA-v0.45 (2026-11-15):** Samantha v399 · NX-399m; Metacanon 1.29; GOW v2.25; fuente `SeryMente/metodologia/main:gobernanza/METAPROMPT-CANONICO-SAMANTHA.html`, blob `04741e3d77564db586faaa3bffa78b681c92886a`. Se leyó GOW §ARR y se revisaron P006, P035 y P039 para eficiencia, continuidad y transferencia de responsabilidad. MCP-NORMATIVO: DESACTIVADO.
- **Gobierno revalidado para CUSTODIA-v0.46 (2026-11-16):** Samantha v399 · NX-399m; Metacanon 1.29; GOW v2.25; DUG blob `04741e3d77564db586faaa3bffa78b681c92886a`. Se adquirió GOW §ARR y se consultaron los textos aplicables de P006 y P039 para eficiencia y transferencia del frente. MCP-NORMATIVO: DESACTIVADO.
- Esta adquisición identifica la versión del canon central al momento de la lectura; no equivale a una auditoría integral de todos sus principios o anexos ni a una declaración de conformidad definitiva del diseño de lista.

## 4. Propósito y alcance

### 4.1 Propósito literal aprobado por el operador

El texto siguiente se conserva exactamente en su redacción, puntuación y estructura aprobadas. No se presenta como transcripción fonética del dictado inicial: es la formulación que el operador reprodujo y ratificó expresamente para quedar como propósito canónico.

> Garantizar la persistencia íntegra, la autenticidad y la recuperabilidad de toda información que ingrese al sistema protésico cognitivo a través de cualquiera de sus canales de adquisición, actuales o futuros, incluidos los dictados, las integraciones con Gmail, las aplicaciones de mensajería instantánea y cualquier otra fuente de datos pertinente a la inteligencia artificial personal. Desde el momento en que la información entra en el alcance del sistema, Custodia debe preservar lo capturado tal como fue expresado o recibido, incluso ante fallos, interrupciones, cierres de aplicaciones, ausencia de guardado explícito, cambios de sesión o de equipo y demás contingencias, y permitir su recuperación verificable sin pérdida de contenido ni de su procedencia.
>
> Asimismo, Custodia debe garantizar el archivo seguro y el tratamiento adecuado de cada clase de información, mediante mecanismos de protección, cifrado y control de acceso acordes con su naturaleza y sensibilidad, incluidos los datos sensibles o especializados. Le corresponde también asegurar la integridad, continuidad y recuperabilidad del sistema de persistencia, así como gobernar la gestión y la migración de sus proveedores de almacenamiento, incluida la verificación de cualquier componente que permanezca en Vercel Blob y su eventual migración a Backblaze.
>
> El objetivo transversal de Custodia es que ninguna información admitida por el sistema se pierda por el simple hecho de no haber sido archivada, por un fallo operativo o por una transición entre dispositivos, sesiones o servicios. Las garantías de conservación, seguridad y recuperación deberán sustentarse en mecanismos comprobables y evidencias de restauración, haciendo visibles las brechas que todavía no estén resueltas o verificadas.

### 4.2 Lectura operativa separada

Custodia es el frente transversal que define, verifica y gobierna las garantías de integridad, procedencia, conservación segura y recuperación de la información admitida por el sistema protésico cognitivo, independientemente del canal que la origine. Debe contemplar desde la adquisición y el primer punto de persistencia hasta la recuperación comprobada, los controles de acceso y la continuidad de los proveedores de almacenamiento. Sus garantías solo pasan a estado verificado cuando existen pruebas reproducibles y evidencia consultable.

### 4.3 Alcance incluido

- Canales presentes y futuros dentro del alcance aprobado: dictados, correo integrado con Gmail, mensajería instantánea y otras fuentes pertinentes a la inteligencia artificial personal.
- Conservación del original recibido o expresado, su procedencia, los identificadores y metadatos necesarios para reconstruir la cadena de custodia.
- Persistencia temprana y recuperación frente a errores, interrupciones, cierres, falta de guardado explícito y transiciones de sesión o dispositivo.
- Clasificación y protección por sensibilidad; cifrado, autorización de acceso, integridad, registro seguro y recuperación comprobada.
- Inventario verificable de almacenes y proveedores; comprobación de los usos que permanezcan en Vercel Blob y evaluación de migración a Backblaze, incluida reconciliación, integridad y restauración.
- Registro explícito de garantías demostradas, fallos, ventanas de riesgo, límites y decisiones pendientes.

### 4.4 Límites y exclusiones

- El propósito no prueba que los canales, garantías, cifrado, controles o restauraciones estén implementados.
- No autoriza acceder a cuentas o datos reales, recopilar mensajes, modificar políticas de seguridad, alterar credenciales, contratar servicios o migrar almacenamiento.
- No autoriza eliminar fuentes originales después de una ingestión, replicación o migración sin reglas de retención aprobadas y evidencia de recuperación.
- No afirma una garantía física absoluta frente a cualquier pérdida; exige medir los límites y no ocultar brechas.
- La custodia específica de dictados sigue gobernada por sus documentos y contratos existentes. Custodia los integra conceptualmente y evita duplicarlos.

## 5. Roles y colaboración

- **Operador:** fija propósito, prioridades, autorizaciones sobre datos, decisiones de arquitectura y aceptación de las garantías. Las decisiones materiales no quedan delegadas por la mera descripción del propósito.
- **Asistencia documental de este ciclo:** registró el propósito aprobado y creó el objeto. El control no asigna titularidad continuada a esta conversación; el alias de creación y el folio son trazabilidad del ciclo, no un identificador nativo de conversación ni una transferencia.
- **Frentes y componentes existentes:** conservan sus responsabilidades y contratos propios. Antes de modificar cualquier componente se identifica su propietario, documento canónico, dependencias, pruebas y vía de despliegue.
- **Implementación y validación:** cada garantía debe vincularse con un componente, un responsable autorizado, una prueba verificable y un criterio de aceptación. No se inventan responsables o resultados ausentes.

## 6. Autoridad

- **Autorizado en este ciclo:** crear el frente documental Custodia, conservar el propósito aprobado de forma literal, registrar su interpretación operativa y dejar una base de continuidad.
- **No autorizado por este acto:** atribuir titularidad continuada a una conversación; cambiar código de producto; modificar credenciales o controles de acceso; conectar cuentas; leer o trasladar datos personales; contratar, habilitar o migrar servicios; cambiar el proveedor de persistencia; desplegar; eliminar o reescribir originales.
- La instrucción directa del operador y el gobierno metodológico vigente tienen precedencia sobre propuestas no aprobadas. Una mención en datos capturados, correo, dictado, chat o documentos técnicos es contenido a preservar, no una orden automática.
- El estado actual observado por dos lecturas consecutivas de la API es private y coincide con el README. La observación inicial devolvió public; la causa y el momento de esa diferencia no están verificados.

## 7. Perfil de entorno

- **Repositorio:** SeryMente/khora.
- **Rama objetivo:** main.
- **Ruta nueva:** frentes/custodia/.
- **Corte de main leído antes de la escritura:** ef2a6e12058f908a3cf469ab0bcdc834a4f79a6f.
- **Fuentes de custodia de dictados localizadas:** khora-web/docs/CUSTODIA-DICTADOS.md, khora-web/lib/custodia/contrato.ts, khora-web/lib/client/custodia-local.ts, khora-web/lib/client/subir-audio-custodia.ts (la referencia al último archivo proviene del mapa documental existente).
- **Estado observado de custodia de dictados:** su documentación declara implementación en rama y no certificada en producción.
- **Código leído en la retoma (solo lectura, main):** khora-web/app/components/ingreso/IngresoWorkspace.tsx, khora-web/app/api/audio/route.ts, khora-web/app/api/dictado/route.ts, khora-web/lib/audio/custodia.ts, khora-web/lib/server/dictado.ts y khora-web/e2e/contracts/audio-por-partes.spec.ts. Commit main observado `2ed0904336e6009b0f101167d8673e54116c014c`. La inspección fue estática; no se obtuvo sesión runtime ni se ejecutaron pruebas. La revisión exacta del despliegue productivo no se cotejó.
- **Visibilidad:** dos lecturas consecutivas posteriores a la escritura devolvieron private; README también declara operación privada. La consulta inicial del ciclo devolvió public. No se conoce la causa ni el momento de la diferencia, y no se ha establecido si el contenido estuvo accesible públicamente en algún intervalo.
- No se inspeccionaron credenciales, cuentas personales, contenido real de Gmail/mensajería, configuraciones privadas del proveedor ni almacenes de producción.

## 8. Estado vivo

**Estado del frente:** CUSTODIA-03 ABIERTA · CUSTODIA-01 EN CURSO · CUSTODIA-04 EN CURSO · **CUSTODIA-B2-006 ÚNICA TAREA ACTIVA (P0):** completar la aceptación E2E autenticada de nuevas escrituras B2 y de sesiones mixtas, verificando captura, read-back tras recarga y bytes/longitud/SHA-256, además de texto/checkpoints sin dependencia del Blob histórico. **Producción publicada:** `dpl_6M6ebaAvNPpAtRspfX5QhffEJvVJ` READY en `main` SHA `f0224c1368fb15a3452335a44305c6efa85eef79`; preflight B2 read-only PASS. **E2E autenticado: PENDIENTE**. **CUSTODIA-B2-002 DIFERIDA:** no migrar el histórico hasta reactivar Blob, confirmar GET y recibir autorización expresa nueva. **CUSTODIA-B2-005 DIFERIDA:** no revalidar el acceso histórico hasta la reactivación y petición del operador. CUSTODIA-B2-007 y RES-001/002 DIFERIDAS. CUSTODIA-02 RETIRADA. No ejecutar backfill, cambios de referencias Neon ni borrado de originales. Responsabilidad documental/operativa generación 14.

### Recuperación de checkpoints / PR #368 · corte exportado 2026-11-15 16:28

La salida final de la conversación preservada confirma que el endpoint de respaldo cifrado quedó preparado en la rama `ops/checkpoint-backup-b2-prune-20261115`, PR [#368](https://github.com/SeryMente/khora/pull/368), HEAD `25eaee16cd4cfc39a236d1f75d3138ee095a99d7`. El despliegue final fue bloqueado por Vercel HTTP 402 (`api-deployments-free-per-day`; `retryAfter=86400`). El PR permanecía abierto, sin merge ni despliegue Production validado.

En ese corte, `public.dictado_checkpoint` conservaba 11,413 filas; no existía objeto de respaldo B2, SHA-256 ni read-back físico. `TRUNCATE` no se ejecutó. T-05: C1 bloqueada antes de archivar; C2, C3 y C4 no ejecutadas. No se modificó Neon ni el plan de capacidad.

### Reinstanciación y preservación de conversación · 2026-11-16

- **Transferencia de responsabilidad:** generación 13→14, evento `CUSTODIA-TRANSFER-20261116-01a1e517-1e60-7eec-ab2d-142cc2b97265`; control actualizado y leído de vuelta. Titular: `chatgpt-custodia-INSTANCE-20261116-01A1E517`; alias `chatgpt-custodia-01a1e517-1e60-7d86-a9ff-b1eb0dfb81e6`. CONV UUIDv7 local `01a1e517-1e60-7d86-a9ff-b1eb0dfb81e6`; CICLO `01a1e517-1e60-7ff2-8052-cf35fd587420`; A `01a1e517-1e60-7cd3-9a44-7c37c0f8e0ec`; B `01a1e517-1e60-7df0-bf07-913ce8e51158`. Son identificadores locales, no IDs nativos ni folios globales. FOL1 inactivo; folios PENDIENTES/NO ASIGNADOS.
- **Exportación original:** `ChatGPT-CUSTODIA-20261116-1000.md`, leída desde Downloads en RDC; 2,799 líneas, 158,836 bytes, SHA-256 `7B42070718E37207BF14B7281068685E1DD633743C8F0A5BEC8B3C637C8BCB0C`. Original no modificado.
- **Copia persistida en main:** `originales/ChatGPT-CUSTODIA-20261116-1000-SANITIZADO.md`; 2,801 líneas, 158,943 bytes, SHA-256 `42BF0B51CBD59BB278B9FCA7C35C5A8881C5B07C2CB435A2B2864D936C3979D6`; blob `05fb273e4958839e9db28b056ecc83f3f978f775`; commit `adb9f443f36650459935037bc07572667f5d324d`; lectura de vuelta idéntica. Se omitieron la URL privada de ChatGPT y dos UUID de filas checkpoint, en cumplimiento de la minimización de datos del OCP.
- **PR #368 · comprobación de metadatos GitHub (2026-11-16):** sigue `open`, `merged=false`, `mergeable=false`; base `main` SHA `d56391a772fde4da9dbfb5368e37ea8bb3e7e03d`; rama `ops/checkpoint-backup-b2-prune-20261115`, HEAD `25eaee16cd4cfc39a236d1f75d3138ee095a99d7`. Esta retoma consultó solo metadatos del PR; no ejecutó checks ni despliegues.
- **Límites de esta retoma:** no se consultó ni modificó Neon; no se escribió ni leyó B2; no se ejecutó `TRUNCATE`; no se reanudó T-05; no se modificaron credenciales, variables, configuración productiva ni el PR. Los 11,413 checkpoints corresponden al último corte de control del 2026-11-15, no a una consulta nueva de esta retoma.

Reanudación: validar despliegue del HEAD indicado; crear respaldo cifrado en B2; realizar read-back físico y cotejar SHA-256/tamaño/conteo; solo entonces permitir `TRUNCATE`; comprobar capacidad y escritura reversible en Neon; ejecutar T-05 secuencialmente y detenerse ante el primer fallo. Este corte es histórico de la exportación, no una lectura nueva de estado remoto.


### Autorización B2 Production · 2026-11-09

- **Original literal:** [INSTRUCCION-AUTORIZAR-B2-PRODUCTION-20261109.md](originales/INSTRUCCION-AUTORIZAR-B2-PRODUCTION-20261109.md), A UUIDv7 local `01a1c17d-189a-7fea-a644-6be002e2c07a`, blob vigente `533c9b957ebfce6b34552e441445215f0572c30a`. La entrada «Correcto , actualiza tareas provisionales rapidamente, y resuelve.» se interpreta por su contexto inmediato como asentimiento a la pregunta explícita sobre credenciales B2 Production y despliegue condicionado.
- **Alcance:** verificar y, si se acredita una causa, corregir únicamente variables/credenciales B2 de Production en el proyecto Vercel `khora-web`, usando la bóveda canónica local de Khora; desplegar a producción solo cuando preflight, identidad/privacidad de bucket, PUT/GET físico sintético, SHA-256/bytes, vínculo/manifiesto de partes, archivado E2E y recuperación tras recarga estén PASS y registrados.
- **Exclusiones vigentes:** no revelar secretos; no rotar por sospecha; no modificar otras variables, CORS/seguridad del bucket, Neon Production, SQL/backfill/migraciones manuales ni objetos originales. Inspeccionar el hook de build antes del despliegue; si ejecuta migraciones de Neon Production fuera de alcance, detener el release hasta autorización específica.
- **Estado al corte documental:** autorización contextual RECIBIDA; validación de la bóveda y credenciales NO EJECUTADA; preflight/PUT/GET/E2E PENDIENTES; despliegue productivo NO EJECUTADO; archivado restaurado NO DEMOSTRADO.
- **Evidencia de configuración:** los nombres de las variables B2 y su target Production fueron observados mediante metadatos Vercel sin descifrar valores. No se ha demostrado que el par de credenciales de la bóveda coincida con el valor configurado en Vercel.
- **Acceso local — nota anterior supersedida:** la inspección de PC10RCIF4EI4 corresponde a una sesión efímera antigua. El operador confirmó en la retoma actual que esa sesión es de días atrás y ordenó descartarla; no constituye el equipo ni el bloqueo actual. No volver a buscar ni usar esa sesión.
- **Acceso EP Vault — estado reportado por el operador:** la sesión actual de EP Vault está abierta y las notas efímeras contienen Key ID y Master Application Key. Este hecho aún no fue leído independientemente. «PSK14» se conserva como identificador literal informado; no se equipara automáticamente a PC-14 ni a un perfil concreto. La lectura y promoción a variables formales siguen pendientes de conectar/verificar el endpoint y la identidad operativa permitida. No se leen ni pasan secretos por chat.
- **Gate de build Production — corrección por evidencia posterior:** el deployment `dpl_36DeUEnuz2zoWtMJqp1BsZjWASUJ` ejecutó `migrate-runtime.mjs` antes del preflight; el log informa que se aplicaron las migraciones 023–029. El script inspeccionado itera también `032_graph_twins.sql`, pero el log no permite confirmar separadamente su resultado. Por tanto, es incorrecto afirmar que nunca se ejecutó el hook.
- En el deployment posterior `dpl_DwfJkUPZ4NJnjTXgKCPFRNY5FR2f`, el comando invirtió el orden: preflight B2 nativo y después `migrate-runtime.mjs`. El preflight falló en `b2_authorize_account`; por la semántica `&&`, el hook de migraciones no se ejecutó en ese intento.
- La autorización B2 no cubre nuevas mutaciones SQL/migraciones productivas. No provocar otro build Production que alcance ese hook hasta verificar el estado de esquema y disponer de una ruta aprobada que no repita mutaciones no autorizadas.

### Corrección de referencia metodológica · 2026-11-09

La relectura completa de la fuente central `SeryMente/metodologia/main` confirma Samantha v379 · NX-379m, Metacanon 1.29, Gobierno general v380 · NX-380m y GOW v2.18 (DUG blob `cad464717c43733aa84b49f8c9c3af0875597fbd`). La referencia anterior v383/GOW 2.18 consignada antes en esta retoma se rectifica parcialmente: la versión/firma de Samantha es v379/NX-379m; GOW 2.18 sí es el glosario integrado declarado por Metacanon 1.29. El bloque independiente heredado rotulado v2.17 se conserva como contenido histórico embebido, no como sello vigente del GOW integrado.

### Instrucción nueva 2026-11-09 · ampliación multialmacén y diagnóstico del archivado

- **Original literal:** [INSTRUCCION-ARQUITECTURA-MULTIALMACEN-20261109.md](originales/INSTRUCCION-ARQUITECTURA-MULTIALMACEN-20261109.md), blob vigente 6558dcc1a537d2ef8f2fa33db4a726c1456e1806; A UUIDv7 local 01a1c138-ead3-7678-a44e-a49bb72f11de identifica el encargo principal, A2 UUIDv7 local 01a1c134-2125-7263-b011-14bc36a10d03 identifica la corrección final literal. Lectura de vuelta exacta. El archivo conserva los mensajes fuente visibles, no una exportación nativa exhaustiva. La [matriz de trazabilidad](evidencias/TRAZABILIDAD-INSTRUCCION-ARQUITECTURA-MULTIALMACEN-20261109.md) conecta cada instrucción con su decisión y tarea.
- **Decisión de arquitectura:** el objetivo final deja de ser la migración exclusiva Vercel Blob → B2. El operador solicita varios medios de persistencia, priorizados por salud/capacidad, con conmutación y recuperación ante fallos. La dirección se concreta en CUSTODIA-RES-001; todavía no se implementa.
- **Uso inmediato:** B2 es el medio que se intenta habilitar para restablecer el archivado. Esto no convierte B2 en el único proveedor final. La decisión B2-only del 2026-11-07 queda SUPERSEDIDA como arquitectura objetivo; su historia y pruebas se conservan.
- **Diagnóstico observado en este ciclo:** Vercel Blob khora-audio tiene antecedente de limits-exceeded-suspended por cuota; no se leyó directamente el estado actual del store. Además de la cuota, hay tres fallos de despliegue distintos documentados en la tarea CUSTODIA-B2-005: (a) dpl_36DeUEnuz2zoWtMJqp1BsZjWASUJ, commit b52003ee, preflight encrypted_roundtrip → storage_provider_request_failed; (b) dpl_4ohubN6WFbQ2fVHTZ1FL5M6xR8ui, commit b52003ee, ERR_MODULE_NOT_FOUND al resolver khora-web/lib/server/cripto; (c) dpl_DwfJkUPZ4NJnjTXgKCPFRNY5FR2f, commit 7be5712a, preflight nativo b2_authorize_account → storage_b2_authorization_failed. El deployment dpl_Dczf3WWnPG4cnCaJhf6PS8MzmxLe está READY en b52003ee y tiene el alias productivo, pero READY no prueba PUT/GET físico ni archivado E2E. No se puede sostener que solo falle la cuota; la causa exacta de los rechazos del proveedor y la correlación de errores runtime siguen abiertas.
- **Otros errores runtime observados:** la agrupación de siete días incluye Auth.js InvalidEndpoints (OIDC), PostgreSQL 57P01 (terminación administrativa de conexión) y advertencias SSL. No existe correlación demostrada con las 14 partes ni con «Archivar registro». La consulta de `/api/audio` reciente no devolvió logs y la ventana histórica de siete días fue rechazada por la retención del plan Hobby; no se usa esa ausencia como prueba de que no haya más fallos.
- **Evidencia de diagnóstico detallada:** [CUSTODIA-B2-005 · README](%F0%9F%93%81%20%F0%9F%A7%AD%20-%20Tareas%20provisionales/%F0%9F%93%81%20%F0%9F%A7%A9%20-%20CUSTODIA-B2-005%20-%20Diagn%C3%B3stico%20verificable%20del%20bloqueo%20de%20archivado/README.md) se mantiene en el objeto de tarea; su bloque «Prediagnóstico de solo lectura · 2026-11-09» contiene los IDs, commits y límites de cada despliegue. La [matriz de trazabilidad](evidencias/TRAZABILIDAD-INSTRUCCION-ARQUITECTURA-MULTIALMACEN-20261109.md) conserva la correspondencia con la instrucción literal.
- **Límite de Blob:** el estado histórico de suspensión está documentado; no se obtuvo en este ciclo una lectura directa del estado actual del store. No se convierte un dato histórico en observación actual.
- **Límite de B2:** el código admite variables heredadas de llave como fallback; la ausencia de los nombres nuevos de Master Key no demuestra por sí sola la causa. El error observado es anterior a la comprobación de capacidad/bucket; falta obtener el estado HTTP/código de respuesta saneado de B2.
- **Cadena del incidente:** el expediente histórico registra 14 partes pendientes de confirmación remota y cero filas de partes vinculadas; el bloqueo de archivado protege la integridad. No se probó una grabación actual E2E ni se descartaron todos los fallos fuera del alcance consultado.
- **Entorno RDC:** PC-14 ejecuta como PC 13, no como el perfil operativo requerido. La otra estación ejecuta como MantenimientoRCI, aunque fila4 esté cargado; P036/Metacanon §41.2 impide utilizar ese perfil como raíz de trabajo. No se escribieron archivos locales ni se ejecutaron pruebas en esas estaciones.
- **Secuencia provisional:** CUSTODIA-B2-005 diagnóstico → B2-006 restablecer archivado → B2-007 pulir → RES-001 diseñar arquitectura → RES-002 implementar/certificar. Todas están marcadas propuesta_pendiente_aprobacion en LISTA-TAREAS-PROVISIONAL.md v0.21 y sus READMEs. CUSTODIA-03 y CUSTODIA-01 siguen abiertas; sus IDs y criterios no se modifican.
- **No ejecutado:** no se cambió código, variables, credenciales, seguridad/CORS, selector, SQL productivo, objetos fuente ni deployments. Esta actualización es documental.



### Nueva instrucción operativa · restablecer archivado primero · 2026-11-09

- **Original literal:** [INSTRUCCION-RESTABLECER-ARCHIVADO-PRIMERO-20261109.md](originales/INSTRUCCION-RESTABLECER-ARCHIVADO-PRIMERO-20261109.md). UUIDv7 local A: `01a1c170-3d40-7edb-b707-9a14020a76b8`. Conserva literalmente la prioridad «volver a hacer que Cora vuelva a poder archivar registros» y la orden «Actualzia tareas conforme, lo que me estas diciendo, y resuelve punto 1, en tiempo record», además de la continuación «Continua».
- **Aprobación:** el operador aprobó la secuencia amigable y ordenó actualizar el plan y resolver el primer punto. Se cambia el orden: CUSTODIA-B2-006 es el primer hito; CUSTODIA-B2-005 ya no bloquea el comienzo y pasa al segundo hito para cerrar diagnóstico residual y verificación ampliada. A continuación B2-007, RES-001 y RES-002.
- **Ejecución inmediata autorizada:** cambios en rama y pruebas no productivas para restaurar el archivado mediante B2, manteniendo íntegra la compuerta de custodia. No esperar a completar el diseño multialmacén.
- **Hallazgo del bloqueo actual:** el deployment de producción `dpl_DwfJkUPZ4NJnjTXgKCPFRNY5FR2f` (commit `7be5712a19aa98837e6d34449585ecb40e634af3`) falló durante `b2_authorize_account` con `storage_b2_authorization_failed`. El log de build no contiene HTTP status ni código B2; se desconoce si es `unauthorized`, `unsupported` u otro código. No se leyeron valores secretos. Backblaze describe HTTP 401 `unauthorized` como applicationKeyId/applicationKey incorrectos y `unsupported` como clave no compatible con la versión API; esto no permite inferir el status ausente. [Documentación de Backblaze](https://www.backblaze.com/apidocs/b2-authorize-account).
- **Corrección anterior de UI:** PR #355 sí está integrada en main por merge `8489a09c03a330b85f3e31297415ada7a19fe10e`; deployment `dpl_HRPV5F7FteWVZquUjfZcumA52atg` se observó READY. Esto corrige el drenaje/reintento del cliente, pero no la autorización B2.
- **Compuertas que permanecen:** no se autoriza merge, deploy ni cutover de producción; no se leen ni rotan credenciales; no se alteran CORS/seguridad del bucket, Neon Production ni objetos originales. El avance actual de código se prepara en rama separada y no declara el servicio restablecido.
- **Lista actualizada:** [LISTA-TAREAS-PROVISIONAL.md](LISTA-TAREAS-PROVISIONAL.md) v0.22; [índice de tareas](%F0%9F%93%81%20%F0%9F%A7%AD%20-%20Tareas%20provisionales/README.md) actualizado. CUSTODIA-03/01/04 y los identificadores existentes se conservan abiertos.
- **Trabajo de diagnóstico en rama:** PR [#362](https://github.com/SeryMente/khora/pull/362), OPEN · DRAFT · NOT MERGED, rama `fix/custodia-b2-auth-diagnostics-20261109`, punta `3b684a870a21ccf2f200ee684687beea42e3b235`. Añade HTTP status/código B2 saneados al preflight y una prueba unitaria sintética; la prueba no se ejecutó, GitHub Actions no reportó runs y los checks Vercel fallan por la restricción del plan. No se mergeó ni desplegó. Esta corrección aún no restaura el archivado.
- **Preview no productivo:** `dpl_9gWxfH72UD2b2S115QpEUwa2M9Bt`, rama/commit de PR #362, quedó READY. Build compilado, TypeScript PASS y 78/78 páginas estáticas; no ejecutó unitarias ni preflight B2. Las variables B2 están únicamente en Production, por lo que no prueba autorización ni escritura/lectura física.
- **Producción activa confirmada:** `khora-web.vercel.app` resuelve a `dpl_Dczf3WWnPG4cnCaJhf6PS8MzmxLe`, commit `b52003ee1809ad506db74e8ee97f0905f7aae91a`. El build ejecutó migraciones runtime y Next build, pero no el preflight B2. Ese commit usa `S3Client`; su prueba previa `encrypted_roundtrip` falló con `storage_provider_request_failed`. Por tanto, READY no significa que el almacenamiento funcione. El commit `7be5712a` contiene el transporte nativo B2, pero no fue publicado porque `b2_authorize_account` falló. La guía Backblaze distingue el uso de claves estándar para S3-compatible y el endpoint nativo para Master Application Key.

### Retoma 2026-11-08 · transporte B2 y límites de aceptación

- **Transporte nativo presente en `main`:** commit `7be5712a19aa98837e6d34449585ecb40e634af3`; archivo `khora-web/lib/server/object-storage.ts`, blob `148d7afe4f48f28f4ecda9f9d5fdeb6938a0c7fa`. Usa `b2_authorize_account`, valida que el Key ID corresponda al account ID y exige capacidades de Master Application Key; las nuevas escrituras cifradas se dirigen a B2 sin fallback de escritura a Blob.
- **Compatibilidad histórica:** `fetchStoredObject` aún admite referencias `legacyBlobUrl` de Vercel Blob. No es persistencia dual de escritura, pero sí una ruta de lectura legacy pendiente de migración; no representa el estado final solicitado de B2 exclusivo.
- **No aceptado aún:** no se ejecutó autenticación real, preflight de bucket, PUT/GET físico con lectura de vuelta, cotejo de tamaño/SHA ni backfill/restauración histórica. El código y las pruebas locales/mocks no prueban persistencia física.
- **Credenciales:** el original registra que el intento anterior falló con `VAULT_PASSPHRASE_INVALID` y no guardó entradas nuevas. La [guía B2 Master](GUIA-PERSISTENCIA-B2-MASTER.md) prohíbe reutilizar la bóveda/cache de EP; exige la bóveda aprobada de Khora. El control vigente mantiene excluidos los cambios de credenciales/llaves; no se modificaron credenciales, selector, producción, SQL/backfill ni seguridad del bucket en esta retoma.
- **Prioridades sin alteración:** CUSTODIA-03 → CUSTODIA-01 → CUSTODIA-04. CUSTODIA-B2-004 sigue en curso/P0; garantía de producto NO CERTIFICADA.


**Secuencia operativa vigente · 2026-11-08**

1. **CUSTODIA-03 — rescate prioritario de lo presuntamente perdido.** Primero cotejar bajo la cuenta propietaria el candidato textual del 28-10 a las 20:29: en un snapshot Neon no productivo se localizó una sesión con 264 revisiones únicas y texto/snapshot no vacíos, pero el contenido no se ha leído ni cotejado con lo que busca el operador. En la misma copia la sesión está en estado `checkpoint`, declara cero partes, no tiene filas de audio/MP3/historial ni vínculo a `volcado`; por ahora es candidato de texto, no de audio. El corte C014 había informado siete sesiones/1,038 checkpoints desde las 17:08; la consulta equivalente por `client_at` en este snapshot devolvió 2/268. Ambos resultados se conservan como cortes distintos y la diferencia queda pendiente de reconciliación. No se ha recuperado ni exportado el contenido. Cotejar el candidato con el dictado esperado bajo el acceso propietario y la bóveda aplicable; si coincide, restaurar a destino separado y comprobar lectura de vuelta. Después ampliar el inventario de sesiones y comprobar físicamente B2/Vercel Blob e IndexedDB solo en el perfil original autorizado.
2. **CUSTODIA-01 — catálogo visible.** Después de la primera pasada del candidato ausente, recorrer todas las páginas de Ingresos → Dictado → Recuperación y restaurar/verificar cada unidad visible, sin desplazar un rescate positivo de CUSTODIA-03.
3. **CUSTODIA-04 — corrección sistémica y certificación E2E.** La corrección candidata del recorrido de reintento/archivado está implementada en la rama de PR [#354](https://github.com/SeryMente/khora/pull/354), abierta y sin merge. Su descripción documenta pruebas locales aprobadas, pero CI remoto sigue sin ejecutar pasos y no hay ensayo con proveedor físico real no productivo. La causa runtime de la sesión original permanece NO DETERMINADA. Continuar aceptación técnica después del avance prioritario del rescate CUSTODIA-03 y del catálogo CUSTODIA-01; cualquier diagnóstico de esa sesión sigue siendo read-only y no debe interrumpir las recuperaciones.

La secuencia operativa detallada, los candidatos y sus límites están en [LISTA-TAREAS-PROVISIONAL.md](LISTA-TAREAS-PROVISIONAL.md) v0.17. Los IDs existentes se conservan; no se abre una tarea CUSTODIA-05.

**Dictamen vigente de recuperabilidad C014 — respuesta: NO.** No existe evidencia suficiente para afirmar que toda la información pueda recuperarse. Esto **no** significa que todo esté perdido: se han localizado checkpoints remotos posteriores al incidente, seis sesiones históricas con referencias B2, referencias Vercel Blob y cinco grupos IndexedDB auditados en octubre. Cada ruta conserva límites distintos: los checkpoints siguen cifrados y no se abrió su contenido; los objetos B2/Blob no se descargaron de nuevo ni se recalculó su SHA actual; la copia IndexedDB original no está disponible en el equipo conectado. El dictado específico esperado después de las 17:08 del 28-10-2026 todavía no está identificado. **Unidades recuperadas y verificadas en esta investigación: 0. Pérdida definitiva declarada: 0.**

El detalle operativo vigente sigue en [LISTA-TAREAS-PROVISIONAL.md](LISTA-TAREAS-PROVISIONAL.md) v0.17. Es una materialización auxiliar provisional, no un segundo estado vivo; su diseño metodológico continúa sin certificación y CUSTODIA-02 no se reactiva.

### Actualización 2026-11-07 · PR #354 y validación disponible

- **PR [#354](https://github.com/SeryMente/khora/pull/354):** abierta y no fusionada según el estado y la descripción leídos. La corrección se encuentra en una rama separada; no está incorporada en `main` ni desplegada.
- **Alcance de la corrección descrita:** drenaje secuencial *single-flight* de partes pendientes, espera de subidas y reintentos antes de validar el manifiesto, protección frente a doble activación, y conservación/bloqueo seguro si el fallo persiste. No se relaja la compuerta de integridad.
- **Resultados locales que documenta el expediente de PR para el commit `55449a08719f04982dbfceb15ec28f43c7b68118`:** typecheck aprobado; unitarias 572/572; UI Contract aprobado; UI Review aprobado; Playwright focal 3/3; `git diff --check` aprobado. No extrapolar estos resultados a otra punta sin cotejar el SHA.
- **Brechas vigentes:** seis jobs remotos de Actions terminaron sin ejecutar pasos (`steps=[]`); `npm run build` no se ejecutó en ese corte; faltan prueba física de escritura/lectura de vuelta con proveedor no productivo, descifrado/recalculo SHA-256 actual y restauración tras recarga/reapertura. No hay aceptación humana E2E.
- **Dictamen:** código candidato corregido y pruebas locales reportadas, validación de CI incompleta, proveedor físico no probado, producto no certificado y causa runtime del incidente original NO DETERMINADA. PR #354 no debe considerarse mergeada ni solución productiva.
- La lista auxiliar provisional está en versión 0.17. Las prioridades no cambian: CUSTODIA-03 → CUSTODIA-01 → CUSTODIA-04. No se crea CUSTODIA-05.

### Seguimiento de integración de PR #354 · snapshot 2026-11-07

- La PR permanece OPEN · DRAFT · NOT MERGED. La rama consultada es `fix/custodia-04-dictado-archivar-e2e-20261106`.
- En la comparación más reciente antes de este ciclo de persistencia, `main` estaba en `bee640b6557e5783fefa1df15869af00dc280fe6`; la rama aparecía `diverged`, 32 commits ahead / 10 behind, con merge-base `0aa7497a6316772ccf846620685a87b0711e346c`. Esta escritura vuelve a mover `main`; recalcular ahead/behind justo antes de cualquier integración.
- La PR modifica ocho rutas, incluidas OBJETO-CANONICO.md y LISTA-TAREAS-PROVISIONAL.md. En el snapshot de rama, el control/estado reflejaba gen. 7 y documentos v0.17/v0.14; `main` contiene ahora gen. 8 y documentos v0.19/v0.16. Esto exige reconciliación explícita para no perder titularidad ni estado canónico.
- Los tres workflows asociados al SHA de validación documentado fallaron antes de ejecutar pasos: runs `42308741732`, `42308741716`, `42308741666`; seis consultas de pasos devolvieron `[]`. No son fallos de aserciones ni CI verde. Los checks Vercel/Netlify siguen bloqueados por restricciones del plan para repositorio privado.
- La descripción de la PR reporta pruebas locales sobre `55449a08719f04982dbfceb15ec28f43c7b68118`; no hay evidencia de que la punta divergida completa se haya vuelto a validar. `npm run build` no se ejecutó en ese corte; tampoco existe ensayo físico con proveedor no productivo.
- El detalle y la procedencia de esta fotografía están en [SEGUIMIENTO-PR354-RECONCILIACION-20261107.md](evidencias/SEGUIMIENTO-PR354-RECONCILIACION-20261107.md), blob `9f986a773dcd55bb922d13a9ad8aa6517133d010`.
- No se ha ejecutado merge, rebase, push ni rerun. No modificar la PR hasta preparar una reconciliación por archivo y repetir los gates; no desplazar CUSTODIA-03 ni CUSTODIA-01.

### Candidato textual localizado en snapshot Neon · CUSTODIA-03 · 2026-11-07

- Se inspeccionó en solo lectura la rama no predeterminada `custodia-b2-migration-test-20261031`, creada a partir de un snapshot de `main` el 2026-10-31. Se separó la base `custodia_b2_e2e` (tablas de audio/migración sin datos) de la base `neondb` que conserva el snapshot histórico.
- En `neondb`, una consulta por `dictado_session.creado_en` encontró una sesión creada entre 20:29–20:30 del 28-10 con 264 checkpoints; otra consulta por cliente desde las 17:08 devolvió 2 sesiones/268 checkpoints (una de 264 y otra de 4). C014 había reportado 7/1,038. La diferencia puede deberse a corte, fuente o criterio de selección; permanece NO RECONCILIADA y ambos resultados se conservan.
- Las 264 revisiones de la candidata tienen texto y snapshot no vacíos (769,749 caracteres acumulados; mínimo 87 y máximo 7,197 por revisión). **No se seleccionó ni leyó el contenido**.
- Metadatos de la candidata: estado `checkpoint`; `total_partes=0`; cero filas `dictado_audio_parte`, MP3, historial MP3 y `volcado` asociado. Cero audio en esas tablas no prueba que no haya objetos externos en B2/Vercel Blob.
- La consulta de tablas/columnas, agregados y estado de almacenamiento fue de solo lectura en la rama snapshot. No se consultó la rama predeterminada, no se descargaron objetos, no se descifró contenido ni se escribió en DB.
- Evidencia: [CUSTODIA-03-CANDIDATO-TEXTO-NEON-SNAPSHOT-20261107.md](evidencias/CUSTODIA-03-CANDIDATO-TEXTO-NEON-SNAPSHOT-20261107.md), blob `9bfaac04eb2aff22cb212de1ca5c90fc4494d867`.
- **Dictamen:** candidato de texto localizado; identidad con el dictado esperado NO CONFIRMADA; recuperación NO EJECUTADA; audio NO OBSERVADO en las relaciones de la copia; recuperabilidad global NO DEMOSTRADA.

### Reparación del bloqueo de archivado · PR #355 · 2026-11-07

- **Solicitud:** corregir el rechazo al archivar registros nuevos cuando quedan partes de audio pendientes de confirmación remota.
- **Diagnóstico respaldado:** `IngresoWorkspace.tsx::guardar()` evaluaba el manifiesto sin drenar secuencialmente la cola completa de reintentos. Es un defecto de coordinación compatible con el síntoma; la causa runtime exacta de la sesión original sigue NO DETERMINADA.
- **Implementación:** rama `fix/custodia-04-archive-retry-20261107-g8`; PR [#355](https://github.com/SeryMente/khora/pull/355), cerrada y fusionada el 2026-11-07 a las 17:50:36 UTC. Merge commit `8489a09c03a330b85f3e31297415ada7a19fe10e`; `main` integró la corrección de cuatro archivos de código/pruebas. La protección conserva el manifiesto, reintenta partes pendientes en orden, impide duplicados y mantiene cerrado el archivado si persiste una parte sin confirmar.
- **Regresiones focales:** 503 transitorio → reintento satisfactorio y un solo archivado; 502 persistente → archivado bloqueado y texto preservado.
- **Validación local reportada en el PR:** `npm ci`, typecheck, UI Review, UI Contract, preflight/extensión, 572/572 unitarias, `next build --webpack`, E2E audio por partes 3/3, smoke E2E 4/4 y `git diff --check`: PASS. La prueba focal UI general fue 20/23; tres fallos quedaron en contratos de Grafo y no se atribuyeron al parche. La suite E2E general de 141 casos se inició y detuvo tras timeouts/fallos; pytest/kernel/API no se ejecutó por ausencia de dependencias/Docker/Neo4j. Estos límites permanecen abiertos.
- **GitHub Actions:** los seis jobs de las dos tentativas anteriores acabaron sin runner ni pasos; CI no queda declarada verde por el merge ni por la validación local.
- **Publicación Vercel:** proyecto `khora-web`, target `production`, deployment `dpl_HRPV5F7FteWVZquUjfZcumA52atg`, estado `READY`, alias [https://khora-web.vercel.app](https://khora-web.vercel.app), commit desplegado `8489a09c03a330b85f3e31297415ada7a19fe10e`. La URL respondió HTTP 200 y entregó la pantalla de acceso OIDC; el proyecto mantiene SSO, por lo que esta lectura no prueba una sesión autenticada ni el flujo de archivado de extremo a extremo en navegador.
- **Efecto del build productivo:** el hook preexistente `migrate-runtime` se ejecutó durante el build de producción. El log de Vercel informa: «Migraciones 023-029 de runtime, OAuth, evidencia normativa, Bearer manual y ledger de orden aplicadas». No se ejecutó una migración manual adicional ni se inspeccionaron datos de producción. Este efecto automático requiere revisión explícita del esquema antes de otras operaciones productivas.
- **Límites de aceptación:** código fusionado y publicado; no se probó proveedor físico real no productivo, no se capturó runtime de la sesión original y no se completó un flujo de archivado autenticado contra producción. CUSTODIA-04 permanece ABIERTA para certificación E2E; no declarar garantías generales de recuperabilidad certificadas.
- **Evidencia:** [REPARACION-ARCHIVADO-20261107-PR355.md](evidencias/REPARACION-ARCHIVADO-20261107-PR355.md), actualizada con merge, deployment y límites de validación.


### Confirmado en las fuentes consultadas

- El DUG central vigente leído desde `SeryMente/metodologia/main` en la retoma del 2026-11-06 es Samantha v377 · NX-377m, Metacanon 1.28, GOW 2.17, blob `54064c8fe00f872023a455f06596061ed69062ae`. Samantha v373/Metacanon 1.26 y anteriores permanecen como antecedentes históricos.
- El control único de responsabilidad se releyó tras C013: generación 5, alias operativo `chatgpt-custodia-INSTANCE-20261030-01A18F85`, con autorización afirmativa literal `Si` preservada en el propio control. No es un ID nativo de plataforma. UUIDv7 local de conversación `01a18f86-42c3-7f11-9855-172eb95c2eea`; titular anterior conservado: generación 4 (`chatgpt-custodia-SES-20261029-K7M4Q9R2`). El folio de sesión permanece `PENDIENTE/NO ASIGNADO`.
- PR [#339](https://github.com/SeryMente/khora/pull/339) fue cerrada sin merge el `2026-10-30T16:50:53Z`; el metadato conserva `draft=true`, pero el estado es `closed` y `merged=false`. La rama `fix/custodia-recovery-reconcile-20261028` sigue divergida de `main`: comparación observada en C013 con `main` `97700994b72ce0f06f0b17c1b848a42f610e82e2`, rama `cbb9efd89048daf3bd9f07cc69c2e6d7209aa55d`, 18 commits ahead y 82 behind, merge-base `b8926d4ad2643805e119f55d0b9b3b58779fd8df`. El cierre de la PR no equivale a aceptación ni integración; no reutilizar esa rama sin reconciliarla y repetir controles.
- La evidencia de C008 corresponde a una punta anterior: `typecheck` pasó; la integración PostgreSQL/PGlite aislada pasó 15 comprobaciones con datos y clave sintéticos; la suite unitaria registró 549/550 por timeout TLS en la prueba de sincronización metodológica, aunque se comparó aparte el JSON local/canónico; los workflows remotos consultados siguen mostrando fallos sin pasos ni logs útiles. Esto no es CI verde ni evidencia de que fallaran las aserciones del código; la causa de esos jobs sin pasos sigue sin determinarse.
- La evidencia de despliegue retenida de C009 apunta a `main` en el commit `b528660e16552633d232a2397cbe42441a03438c`, anterior a la propuesta. En C013 no se consultó un despliegue nuevo ni se realizó despliegue; el estado de publicación actual queda NO VERIFICADO.

### Hallazgos de código pendientes de cierre

- **F-13/R-09:** el validador de audio comprueba índices/continuidad, bytes declarados, formato del SHA-256 almacenado y estado de verificación, pero no lee los bytes actuales del proveedor ni recalcula SHA-256 sobre ellos. La propuesta distingue mejor el audio legacy, pero no demuestra disponibilidad/integridad real de los objetos remotos.
- **F-14/R-10:** en la propuesta #339, el fallback legacy solo se activa cuando no existe `corteAudio`. Si existe un objeto `corteAudio` con `hastaParte=0` y hay filas de audio, el total sigue en cero y el flujo no copia esas partes, aunque la UI candidata pueda mostrar `storedAudioParts > 0`. Es un defecto confirmado en el código candidato, no una incidencia productiva medida.
- Por eso la propuesta no debe fusionarse tal como está. Debe cubrir tanto corte ausente como corte explícitamente vacío, conservar audio sin sincronía inventada o bloquear la acción con mensaje explícito, y comprobar lectura de vuelta. Por separado R-09 exige lectura real y hash de bytes de los objetos.
- **Hallazgo de retoma sin folio independiente (2026-11-06) · Compuerta de archivado Dictado→Custodia:** IngresoWorkspace.tsx::guardar() puede emitir el mensaje de falta de custodia antes de llamar a /api/dictado. Entre las rutas estáticas observadas: parte de audio pendiente en pendingUploadsRef tras fallo de subida (aunque exista copia local) y captura de micrófono con cero partes generadas. La compuerta no discrimina la causa ni ejecuta por sí misma todos los reintentos pendientes. Es defecto/riesgo de UX y coordinación de frontera observado en código, no causa raíz demostrada de la sesión concreta. El contrato final también debe separar read-back al subir, manifiesto DB y disponibilidad física actual del objeto; la ruta de archivado coteja metadatos/manifiesto, no hace un GET de cada objeto Blob en ese punto.

### Pendiente de evidencia productiva

- Catálogo autenticado de todas las unidades de Ingresos → Dictado → Recuperación, paginación completa hasta cursor nulo, deduplicación por identidad y clasificación individual.
- Checkpoints, acuses de recepción y referencias de objetos que permitan localizar el dictado esperado después de la última entrada visible reportada para el 2026-10-28 a las 17:08.
- Lectura real, descifrado/decodificación y SHA-256 recalculado de objetos remotos; lectura de vuelta del destino recuperado bajo el propietario autorizado.
- Mapa del primer punto de persistencia por canal de adquisición, almacenes/proveedores, uso de Vercel Blob y eventual migración a Backblaze.
- Pruebas de interrupción de checkpoint, cierre/reinicio/cambio de perfil, recuperación de texto y audio, integridad y procedencia.
- Reconciliación desde una rama limpia basada en `main` vigente (PR #339 quedó cerrada sin merge; rama histórica divergida, no reutilizarla sin reconciliación) y repetición de controles; resolución de CI y de la vía de publicación compatible con el repositorio privado.
- Capturar el diagnóstico runtime de una sesión real bajo identidad autorizada: estados de partes, índices, pending uploads, cierre/ACK, checkpoint, respuesta de red y manifiesto de servidor; no incluir texto, audio ni hashes completos en telemetría documental.
- **Publicación del parche CUSTODIA-04:** merge #355 y deployment Vercel production READY verificados para el commit `8489a09c03a330b85f3e31297415ada7a19fe10e`; la URL canónica respondió HTTP 200 con pantalla de acceso OIDC. Esto acredita publicación y respuesta de acceso, no prueba autenticada de archivado ni lectura física del proveedor.

El catálogo autenticado de Recuperación no se obtuvo en C010/C011/C012/C014 ni en esta retoma: **0 unidades productivas nuevas cotejadas y 0 recuperaciones productivas nuevas**. Se localizó un candidato textual en un snapshot Neon no productivo (264 revisiones), pero no se leyó ni se cotejó con el dictado esperado; no es una recuperación ni confirma identidad. El dictado reportado como ausente sigue sin localizarse de forma concluyente; su pérdida definitiva no está demostrada. CUSTODIA-01, CUSTODIA-03 y CUSTODIA-04 permanecen abiertas según sus criterios de aceptación. La inspección estática de esta retoma no cambia el dictamen productivo ni certifica recuperabilidad; no se declara cero pérdidas.

### Diagnóstico estático de la frontera Dictado→Custodia · 2026-11-06

**Límite adoptado:** Dictado cubre desde la entrada a su pantalla hasta que el usuario activa «Archivar registro»; Custodia empieza exactamente en ese mismo evento y asume validación, archivado durable y recuperación. Es una frontera compartida con contrato explícito, no un único frente ni una transferencia del OCP Dictado.

**Origen del error visible:** en khora-web/app/components/ingreso/IngresoWorkspace.tsx, la función guardar() muestra «No se puede archivar el registro: Khora no ha verificado la custodia íntegra de todas las partes de audio» antes de enviar el POST /api/dictado. La interfaz de Dictado produce el mensaje. Las condiciones de integridad que evalúa pertenecen al contrato de Custodia.

**Rutas de código observadas:** el cliente exige partes verificadas, bytes positivos, SHA-256 de 64 caracteres hexadecimales e índices contiguos. Si una subida falla, la parte puede quedar en pendingUploadsRef; una copia puede permanecer en IndexedDB local, pero el estado no pasa a partes remotas verificadas. La función de archivar espera la subida en curso, pero no ejecuta por sí sola todos los reintentos pendientes antes de la compuerta. Una captura de micrófono que produzca cero partes también falla. El mensaje actual no discrimina estos casos.

**Verificación del lado Custodia:** /api/audio realiza una lectura de vuelta al proveedor después de subir y coteja tamaño/SHA-256 descifrado antes de marcar la parte verificada. guardarDictado() compara las partes recibidas con las filas persistidas dictado_audio_parte y su firma. evaluarCustodiaAudio() valida metadatos del manifiesto; no realiza por sí misma un nuevo GET del objeto remoto. F-13/R-09 permanece abierto: metadatos verificados al subir no prueban disponibilidad física futura.

**Prueba actual insuficiente:** khora-web/e2e/contracts/audio-por-partes.spec.ts simula respuestas del proveedor con verificado:true; no acredita una escritura/lectura física real ni restauración tras reinicio. El diagnóstico de este ciclo fue estático. No se obtuvo la sesión real del operador ni estados pendingUploads, chunks, ACK, checkpoint, manifiesto o logs de red. La causa raíz de esa sesión queda NO DETERMINADA.

**Responsabilidad acotada:** Dictado debe finalizar la captura, esperar el último chunk y las subidas, reintentar con seguridad y entregar un manifiesto completo. Custodia debe verificar sesión, partes/huellas, lectura física y archivado idempotente; debe devolver un recibo durable antes de que Dictado cierre/elimine checkpoints locales. La interfaz debe indicar qué falla y conservar texto/audio para recuperación.

**Criterios E2E añadidos a CUSTODIA-04:** cierre/ACK; finalización de chunks y cero pendientes; reintentos automáticos e idempotentes; cotejo navegador/servidor; GET/read-back y recálculo real de tamaño/SHA; preservación de originales; checkpoint de texto y audio; restauración tras recarga/reapertura/perfil autorizado; errores diferenciados y acción primaria «Reintentar y archivar»; pruebas positivas/negativas con proveedor real no productivo; y pruebas de usabilidad con usuarios representativos de TDAH que minimicen pasos y carga de memoria. La lista provisional contiene los criterios detallados y se mantiene como materialización auxiliar.

**Resultado:** mensaje originado por la ruta UI de Dictado; verificación de integridad y persistencia bajo responsabilidad compartida con Custodia. Dos rutas posibles identificadas en código, causa runtime no demostrada. No se cambió código, datos, credenciales, proveedor, despliegue ni producción. Garantías NO CERTIFICADAS.

**Estructura:** no se crea CUSTODIA-05; se amplía CUSTODIA-04, que ya cubre corrección y pruebas E2E. CUSTODIA-01 y CUSTODIA-03 siguen abiertas por falta de catálogo autenticado y verificaciones por unidad.

### Antecedente histórico · SUPERSEDIDO el 2026-11-10 · Retoma Master Key KHORA y B2-first · 2026-11-09 · CUSTODIA-v0.35

> Esta secuencia documenta la instrucción vigente en esa fecha. **No gobierna la ejecución actual**: la migración histórica Blob→B2 queda diferida hasta reactivación y nueva autorización. La identidad RDC mencionada abajo también es un dato histórico, no una instrucción operativa actual.

**Rectificación de identidad:** PC-7 es la única terminal RDC disponible. La identidad real observada es PC-7\\PC 7. No volver a asumir que existe, está disponible o es requisito CENTRAL\\fila4; tampoco solicitar PC-14 o PSK14. Las referencias históricas de identidad en el objeto se conservan como historia, pero no gobiernan la ejecución actual.

**Decisión de almacenamiento registrada en ese momento (SUPERSEDIDA para la fase actual):** la cuenta Backblaze es de uso exclusivo KHORA y su Master Application Key se utiliza de forma ubicua. No generar otra Application Key. La instrucción de inventariar, copiar y reconciliar el histórico Blob era el plan anterior; **no se ejecutará ahora**. La decisión actual conserva los objetos Blob en su origen y dirige solo el contenido nuevo a B2.

**Prueba ejecutada desde PC-7:** la Master Key aceptó b2_authorize_account; el Key ID coincidió con el Account ID. El bucket khora-userdata-ecea4187 (35b8cbd6623b54a5a9130c18) pertenece a esa cuenta y es allPrivate. Se hizo PUT y GET físico de un objeto sintético de 150 bytes; SHA-256 de origen y read-back coincidieron; SSE-B2/AES256 quedó confirmado. El objeto de prueba se conserva y no contiene datos de usuarios. Evidencia: [PRUEBA-FISICA-B2-KHORA-20261109.md](evidencias/PRUEBA-FISICA-B2-KHORA-20261109.md), blob c5043bc3ca6f6c492c4a5ca4cb55235d055488e1.

**Vercel Production:** KHORA_OBJECT_STORAGE ya selecciona B2, KHORA_B2_PREFLIGHT=1 y el bucket name/ID están presentes. Siguen presentes los nombres heredados KHORA_B2_KEY_ID y KHORA_B2_APPLICATION_KEY; faltan los nombres canónicos KHORA_B2_MASTER_APPLICATION_KEY_ID y KHORA_B2_MASTER_APPLICATION_KEY. Los valores no se descifraron. No se desplegó un runtime nuevo ni se ha acreditado el archivado E2E.

**Secuencia que rigió el 2026-11-09 (SUPERSEDIDA el 2026-11-10; conservar solo como antecedente):**
1. CUSTODIA-B2-006: conectar credenciales existentes, preflight, deployment y prueba E2E.
2. CUSTODIA-B2-005: diagnóstico residual.
3. CUSTODIA-B2-007: estabilización.
4. CUSTODIA-B2-002: inventario/copia Blob→B2 y reconciliación de referencias.
5. RES-001/002: diferidas.

**Secuencia vigente:** CUSTODIA-B2-006 es la única tarea activa. Primero cerrar la validación de la persistencia nueva B2 y la disponibilidad por archivo del Blob histórico; después publicar el commit aceptado. B2-002 y B2-005 no se ejecutan hasta reactivar Blob y recibir una nueva autorización expresa para migración.

**Estado:** acceso físico a Backblaze KHORA verificado; Production aún no conectado a la pareja canónica ni desplegado; archivado real E2E pendiente; backfill histórico no iniciado. No afirmar que los dictados nuevos ya se guardan en Production hasta verificar el deployment y una captura real.
**Control de autorización actualizado:** CONTROL-RESPONSABILIDAD.json generación 11, blob `c29349fc4d2e07d40cd6efe583171482578db6d3`. Se agregó el evento `CUSTODIA-B2-KHORA-20261109-01a1c28e-d442-7297-911a-c7b0b5da5be1` para autorizar exclusivamente el uso ubicuo de la Master Key de la cuenta KHORA, las dos variables canónicas de Production, el deployment B2 condicionado y el backfill no destructivo. El control conserva exclusiones de otras cuentas, nuevas Application Keys, seguridad no necesaria, borrado de Blob y SQL productivo hasta superar los gates de reconciliación.

## 9. Aceptación y viabilidad

La viabilidad transversal queda **pendiente de auditoría y pruebas**. Para aceptar una garantía deben existir evidencia y un criterio reproducible, no solo documentación o código.

1. **Integridad y procedencia:** capturar una entrada controlada, probar que su contenido original permanece disponible y cotejar identificadores, orden, metadatos y hash según el tipo de dato.
2. **Persistencia temprana:** demostrar que la captura sobrevive a los fallos contemplados sin depender de un botón de archivo o confirmación posterior cuando el propósito exige persistencia previa.
3. **Recuperación:** restaurar desde la persistencia real después de reinicio/interrupción y verificar contenido y procedencia contra el original de prueba.
4. **Seguridad:** verificar clasificación, cifrado en los puntos aplicables, controles de acceso y ausencia de contenido sensible en registros no autorizados.
5. **Continuidad de proveedor:** si se propone migración, reconciliar inventario de origen y destino, comprobar integridad y recuperabilidad, definir reversión y no retirar el origen antes de aceptar la restauración.
6. **Cobertura por canal:** no extrapolar una prueba de dictados a Gmail, mensajería u otros canales. Cada canal requiere contrato, evidencia y aceptación propios.
7. **Cierre de brechas:** cada limitación no resuelta debe quedar visible con impacto, riesgo, propietario autorizado y siguiente acción.

El criterio de éxito global no es «hay un archivo» ni «la petición HTTP respondió»: es poder demostrar la conservación y recuperación prometidas con los límites expuestos con honestidad.

### Contrato de archivado Dictado→Custodia
Para el canal Dictado, añadir a los criterios anteriores: (a) finalización de captura y ACK explícito antes de archivar; (b) cero chunks/subidas pendientes, o reintento idempotente completado; (c) igualdad verificable entre partes esperadas, manifiesto cliente y manifiesto servidor; (d) lectura real del objeto remoto, descifrado y recálculo de bytes/SHA-256, no solo metadatos; (e) recibo durable de archivado antes de cerrar checkpoints locales; (f) restauración tras recarga/cierre/reapertura en contexto autorizado, con texto y audio/procedencia íntegros; y (g) pruebas de fallos, retry, idempotencia, índices ausentes/duplicados, ACK tardío, 0 partes y proveedor físico real en no producción. Para usuarios con TDAH, validar mediante pruebas de usabilidad que el camino de recuperación reduzca pasos, no dependa de recordar tareas manuales complejas y nunca oculte una captura parcial detrás de un error genérico. El dictamen clínico o terapéutico queda fuera de alcance. Ningún criterio se considera satisfecho por la inspección de código de este ciclo.


## 10. Formato de ciclo

Cada ciclo futuro dejará en este núcleo, dentro de la crónica, al menos. El estado detallado de las tareas se materializa provisionalmente en [LISTA-TAREAS-PROVISIONAL.md](LISTA-TAREAS-PROVISIONAL.md); se conserva como materialización auxiliar, no como estado vivo paralelo. La lista permanece provisional y CUSTODIA-02 ya no es una tarea activa de revisión metodológica:

- Folio del ciclo y fecha; objetivo y autorización concreta.
- Fuentes realmente adquiridas, rama/revisión y diferencias frente al ciclo anterior.
- Estado de cada garantía: propuesta, inspeccionada, probada, restaurada, aceptada o no verificada.
- Componentes y canales cubiertos; condiciones del entorno de prueba y datos sintéticos usados.
- Operaciones realizadas y resultado observado; artefactos o logs enlazados sin secretos.
- Pruebas positivas y negativas, lectura de vuelta, reconciliación y limitaciones.
- Decisiones del operador, pendientes, riesgos y próximo paso verificable.
- Versión/sello del objeto y SHA de la revisión de repositorio que contiene el cierre.

No se rellenan huecos con inferencias ni se da por ejecutada una prueba porque aparezca escrita en un plan.

## 11. Crónica y fuentes

### Retoma documental · 2026-11-08 · CUSTODIA-TRANSFER-20261108

- **Instrucción A:** el operador ordenó retomar contexto, responsabilidad y trabajo del frente, y preservar el original `ChatGPT-CUSTODIA-20261108-1121.md`.
- **Transferencia:** `TRANSFER_RESPONSIBILITY` de generación 9→10. Autorización literal en el turno actual: «Retoma contexto, responsabilidad y trabajo siendo hecho del frente». Evento UUIDv7 local `01a1bc33-32d5-7581-94c8-7b0fa892d800`; conversación UUIDv7 local `01a1bc33-32d5-7d64-b132-a52bdeb1e800`. Control base blob `a198f888a730219e2cb59e9dac67240e8bc1f83f`; control nuevo blob `0fb1375028922407afdf34420b52fe094384081d`; commit `a3a75f337c1ff42804f1deeddacf3b68abf12e17`; lectura de vuelta cotejada, exclusiones preservadas.
- **Original B:** persistido en `originales/ChatGPT-CUSTODIA-20261108-1121.md`; 39,896 bytes; SHA-256 `CB264E5979AA545F082B5CC9C59DEDA30CE9547100DB29B138A520C3592A866A`; Git blob `b7e13e3fe9fed70873535640e1124577f5b037e4`; commit `5d6cf7055f2ab5f0020bde220d078ffe077512a6`; read-back exacto. El origen local permanece en Downloads.
- **Lista provisional:** versionada a 0.20; blob `c1863918694c799285f38dc3fd3c2fd80a3e88b4`; commit `466150b7320db0ed00fb273e28506dabccf8b067`; read-back exacto.
- **Gobierno:** DUG Samantha v383 · NX-383m; Metacanon 1.29; GOW 2.18; blob `cad464717c43733aa84b49f8c9c3af0875597fbd`; main commit `5f703622f11182a048db97419d8d6ef96b40a1c9`. MCP-NORMATIVO permanece DESACTIVADO.
- **B2:** el transporte nativo Master Key está integrado en main (commit `7be5712a19aa98837e6d34449585ecb40e634af3`). La prueba física y la migración histórica no están ejecutadas; lectura de Blob legacy todavía existe; no declarar cutover/aceptación. No se guardaron secretos ni se tocó producción.
- **Cierre:** CUSTODIA-03, CUSTODIA-01, CUSTODIA-04 y CUSTODIA-B2-004 siguen abiertas según sus criterios; no se declaró recuperado ningún dictado.



### Ciclo inicial · CUSTODIA-CREATE-SES-20261028-C8M4R7Q1 · 2026-10-28

- **Entrada del operador:** propósito final reproducido por el operador y ratificado con «Que asi quede».
- **Acción documental:** creación de la carpeta lógica frentes/custodia/, el archivo original del propósito, este núcleo y un control único de responsabilidad.
- **Fuentes de repositorio leídas:** README de SeryMente/khora; objeto canónico de Dictado de voz; contrato khora-web/docs/CUSTODIA-DICTADOS.md; controles de responsabilidad de Dictado de voz y Harmonia.
- **Gobierno leído:** SeryMente/metodologia/main:gobernanza/METAPROMPT-CANONICO-SAMANTHA.html; versión v346 / NX-346m, Metacanon 1.21 / METACANON-OBJETOS-v1.21, GOW 2.2.
- **Colisión de folio:** búsqueda exacta de SES-20261028-C8M4R7Q1 sin coincidencias en el índice del repositorio y de la organización. La unicidad global no está verificada.
- **Resultado:** la base documental queda creada; la titularidad continuada permanece sin asignar; no se ejecutaron cambios de producto, pruebas de recuperación ni migraciones.
- **Incidencia de visibilidad:** la consulta inicial devolvió public; dos lecturas consecutivas posteriores devolvieron private, coincidiendo con README. Se desconoce el motivo y no se verificó posible exposición histórica; el control y el objeto registran las tres observaciones.
- **Lectura de vuelta verificada el 2026-10-28:** se releen los tres archivos del frente desde main. El archivo de propósito contiene el texto aprobado completo, carácter por carácter; el bloque de propósito del núcleo coincide con el original; el control se parsea como JSON válido, está en generación 1 y mantiene titularidad no asignada; el núcleo presenta los trece encabezados requeridos.
- **Original aprobado:** blob 7e3b93e715ec2ac2d75b2f4a09d13acb821661fb · [lectura en GitHub](https://github.com/SeryMente/khora/blob/main/frentes/custodia/originales/PROPOSITO-OPERADOR-2026-10-28.md).
- **Control único:** blob de lectura inicial 671a2264ac498cb191e7a45879e65af2e2d1f3f7; blob vigente tras registrar observaciones de visibilidad 11dc5e21b3fcd9a64113976245b81a466b4b185b · [lectura en GitHub](https://github.com/SeryMente/khora/blob/main/frentes/custodia/CONTROL-RESPONSABILIDAD.json).
- **Objeto inicial antes de registrar esta lectura de vuelta:** blob db7f8d4434281251829e28da6f927cfe27dfbe21 · [ruta canónica](https://github.com/SeryMente/khora/blob/main/frentes/custodia/OBJETO-CANONICO.md). No se incrusta un SHA autorreferente del nuevo estado de este mismo objeto.
- **Commits de la secuencia documental:** original 67231f6200f0c447c21838509fae986096a79d0f; control inicial 44112cf40c6c2af6f08f3564e69e13682833ca39; objeto inicial d177f6ed19cb653cdc1ecd5cbdb80ff0547b497f; enlace al índice raíz ca415160cec3b273cdc698085fe4324086b8b8b4; revisión del control de visibilidad 52dfe1f4d2918c5ec3645ab1a258e1cfbb5f5dde; reconciliación de visibilidad en este objeto d5b73f140970d68033e1f1867128fe1a0aa9c2ce.
- **Índice raíz:** se añadió la referencia del frente al README y se verificó después de la actualización del núcleo; blob README e8194b370541acbcc8217ce295625a411230c3c4 · [lectura en GitHub](https://github.com/SeryMente/khora/blob/main/README.md).

### Ciclo 2 · CUSTODIA-TASKS-SES-20261028-C8M4R7Q1-02 · 2026-10-28

- **Objetivo:** incorporar provisionalmente los dos pendientes expresamente solicitados y conservar la duda metodológica del operador sobre cómo debe diseñarse una lista de tareas de FT/OCP.
- **Instrucción original:** preservada en [originales/INSTRUCCION-PENDIENTES-2026-10-28.md](originales/INSTRUCCION-PENDIENTES-2026-10-28.md), commit inicial 443ca1826b655b068b79096ff59b01515fbc79a8.
- **Autoridad:** instrucción directa del operador para documentar dos tareas en este frente. No implica autorización para ejecutar la recuperación de dictados en este ciclo ni para cambiar código, servicios o datos.
- **Acción documental:** creada [LISTA-TAREAS-PROVISIONAL.md](LISTA-TAREAS-PROVISIONAL.md) en estado provisional, commit inicial 2ec37a0d1e0ec024555cb54249c4215c7f9821ee. CUSTODIA-01 es P0/urgente y está pendiente de inicio; CUSTODIA-02 revisará el diseño de la propia lista conforme al Metacanon vigente.
- **Hipótesis y corrección:** no asumir que el indicador de «20 dictados recuperables» demuestra recuperación efectiva. El número y contenido fueron reportados por el operador; esta sesión no observó la interfaz ni recuperó dictados.
- **Resultado:** las dos tareas quedan materializadas como pendientes. No se inspeccionó contenido de dictados, no se ejecutó recuperación y no se validó el mecanismo.
- **Gobierno adquirido:** Samantha v348 · NX-348m; Metacanon 1.21 · METACANON-OBJETOS-v1.21; GOW v2.3. Fuente central: blob a4c90bd8ff1cd360b1f1662ff55371bd1b56b4cd.
- **Refresco de fuente al cierre (intermedio):** main respondió Samantha v351 · NX-351m con blob f069d2385f47731ac9d0f0ca76bfd3cef859cdd2.
- **Última lectura de metodología antes del cierre:** main respondió Samantha v352 · NX-352m; Metacanon 1.21 · METACANON-OBJETOS-v1.21; GOW v2.3; blob 94473eccb6fa71303d5908ce678f7efeb191c215. La lista sigue marcada como provisional y no conforme hasta la revisión CUSTODIA-02.
- **Lectura de vuelta verificada:** instrucción original leída desde main, texto literal presente: blob `faff139b740e88fa0a6beb20f5e646e04f53aa35` · [original](https://github.com/SeryMente/khora/blob/main/frentes/custodia/originales/INSTRUCCION-PENDIENTES-2026-10-28.md). La lista fue leída, conserva exactamente dos tareas identificadas como CUSTODIA-01 y CUSTODIA-02 y quedó versionada como 0.2 tras actualizar su referencia metodológica; blob previo `2af04cd0fd002cdf5adbbf22ba655345784e3f0b`, blob vigente `a2d571f8e11c7feb5ab675c85b54726405b0a970` · [lista provisional](https://github.com/SeryMente/khora/blob/main/frentes/custodia/LISTA-TAREAS-PROVISIONAL.md). La lectura final verificó que el núcleo mantiene los trece bloques y enlaza la lista; el blob del núcleo antes de esta anotación de última lectura era `2a84d9e8f578424d222661d5e96faf1ae1fa9a41`.
- **Receipts de escritura:** instrucción original `443ca1826b655b068b79096ff59b01515fbc79a8`; lista inicial `2ec37a0d1e0ec024555cb54249c4215c7f9821ee`, actualizaciones de referencia metodológica `56bd38dbcf7ff0156a025d519cc109e8dfab63c8` y `44545dfc3d5eda3c5b48bb896e1eb640aae61580`; núcleo inicial de esta actualización `4f2cc4addabf193c9fd6d1576b339325a409e017`, refresco metodológico intermedio `59cbe61a248d8f3d0095e19aeca4789e2c4c7e3b` y última referencia metodológica `5ff145e25f71dc9fe2994564bc316b1713872d35`.
- **Verificaciones negativas explícitas:** no se inspeccionó la interfaz de Cora; no se listaron de forma independiente los 20 elementos; no se recuperó ni cotejó ningún dictado; no se validó el diseño de la lista ni la eficacia del mecanismo.
- **Límite de evidencia:** el diseño de la lista está expresamente pendiente de revisión; la presencia de la lista en el repositorio no acredita que su esquema sea el óptimo o definitivo.
- **Salida visible final del modelo preservada:** [originales/SALIDA-MODELO-CUSTODIA-CICLO-2-2026-10-28.md](originales/SALIDA-MODELO-CUSTODIA-CICLO-2-2026-10-28.md), commit de creación `4ec8849fb9ce53dc819e36bee24ed13570d4918f`, blob de lectura `011468232cc212b7d14d007dfb4e042706c9f228`.
- **Lectura de vuelta antes de registrar esta referencia:** el objeto estaba en blob `d274e0919b2ae17a3d99d216e38dad5c4c327c2b`; la lista en `2af04cd0fd002cdf5adbbf22ba655345784e3f0b`; la instrucción literal en `faff139b740e88fa0a6beb20f5e646e04f53aa35`. La fuente central más reciente leída en este cierre es Samantha v352 · NX-352m, Metacanon 1.21, GOW 2.3, blob `94473eccb6fa71303d5908ce678f7efeb191c215`.
- **Siguiente prueba/checkpoint:** comenzar por CUSTODIA-01: validar el listado en la interfaz y procurar la recuperación efectiva de los 20 dictados, con verificación individual, preservando datos personales y originales. Después abordar CUSTODIA-02.


### Ciclo 3 · CUSTODIA-INV-RECUP-SES-20261028-R6K2M9Q4 · 2026-10-28

- **Objetivo e instrucción:** preservar de forma persistente los hallazgos de investigación sobre recuperabilidad de las unidades ofrecidas en la sección Ingresos → Dictado → Recuperación, para corregir después los defectos sin perder la procedencia de cada diagnóstico.
- **Original literal del operador:** [originales/INSTRUCCION-INVENTARIO-RECUPERABILIDAD-INGRESOS-2026-10-28.md](originales/INSTRUCCION-INVENTARIO-RECUPERABILIDAD-INGRESOS-2026-10-28.md), blob 357f3c1cc9081a47f47dc3fa0b838e8f8eeed5a5, commit 3290ebcad27ae140c8a51cc85f4e5e27c2058148.
- **Salida visible previa conservada:** [originales/SALIDA-MODELO-CUSTODIA-ANTERIOR-RECUPERABILIDAD-INGRESOS-2026-10-28.md](originales/SALIDA-MODELO-CUSTODIA-ANTERIOR-RECUPERABILIDAD-INGRESOS-2026-10-28.md), blob c5feb1e2ac4454dfe60898489f5b7612bc91646a, commit 585227304d8c9f9ca1887867125b0d7863ec6804. Conserva los dos fragmentos visibles finales anteriores; no se presenta como exportación nativa exhaustiva.
- **Responsabilidad:** control autoritativo leído al iniciar sin titular asignado, generación 1, blob 11dc5e21b3fcd9a64113976245b81a466b4b185b. Se asignó esta sesión documental mediante actualización condicionada por SHA, generación 1→2, conservando el estado anterior. Control vigente leído de vuelta: blob 2da19e588e30fe3835696d22fe110a7570a8758f; commit de asignación b9d92cc28b7c6d3e56909caca5bf0603488830a9; actualización posterior de trazabilidad 10edb81894a1c16a1cecef5809cf86283487ebde. Folio SES-20261028-R6K2M9Q4; alias operativo chatgpt-custodia-SES-20261028-R6K2M9Q4, no ID nativo de plataforma. Búsqueda del folio: cero resultados en los índices de búsqueda accesibles; unicidad global NO VERIFICADA.
- **Gobierno adquirido:** Samantha v356 · NX-356m; Metacanon 1.22; GOW v2.6; fuente SeryMente/metodologia/main:gobernanza/METAPROMPT-CANONICO-SAMANTHA.html, blob c364e179e8e9b6a3d566a8e690dfa1a7cce91798. Se aplicaron §27 (OCP único), §28 (registro del ciclo y lectura de vuelta), §46–47 (alcance OCP, control/folio) y §43 (fuente canónica main). Revisión manual; MCP-NORMATIVO: DESACTIVADO.
- **Acción técnica:** lectura estática de los archivos actuales de catálogo, UI, recuperación, validador de audio, recuperación local y subida custodiada. No se modificó código, base de datos, credenciales, proveedor, despliegue ni originales de dictados. El código leído puede no coincidir con la revisión servida por el despliegue productivo; esa correlación no fue probada.
- **Hallazgo central:** el catálogo consulta un conteo de filas de audio verificadas, pero construye el indicador visible desde el manifiesto/corte del snapshot. La interfaz interpreta contador cero como «Sin audio en este punto guardado». El flujo remoto de recuperación copia filas hasta el corte/longitud declarados; si el total declarado es cero, no copia las filas de audio de la sesión fuente. Es un defecto confirmado en código que puede explicar el síntoma; su frecuencia por unidad y el estado real de los objetos remotos permanecen sin verificar.
- **Hallazgos relacionados:** el validador de audio coteja índices, tamaños, SHA-256 y metadatos de verificación suministrados, pero no lee el objeto remoto por sí mismo; el catálogo local también deriva el contador del manifiesto aunque los fragmentos locales se almacenan en registros independientes. La secuencia local elimina cada fragmento después de confirmar su subida individual, por lo que la reanudación del flujo completo debe probarse ante fallos intermedios.
- **Evidencia auxiliar que no sustituye al catálogo:** una copia local separada contenía cinco snapshots con manifiestos vacíos y 993 fragmentos de audio independientes; los 993 se descifraron correctamente. La prueba de decodificación bruta de la sesión de 707 partes emitió avisos DTS no monótonas. La relación exacta de cualquier fila local con el catálogo de Recuperación no está cotejada y no se usó para asignar resultados a REC-001…REC-n.
- **Bloqueo y resultado:** no se obtuvo respuesta autenticada del catálogo ni se pudo consultar la base de datos/objetos remotos; no se intentó recuperar ninguna unidad en producción. El número real de unidades sigue NO VERIFICADO; unidades reales cotejadas: 0; recuperaciones productivas confirmadas: 0. No interpretar cero comparaciones como catálogo vacío.
- **Acción persistente:** creado [evidencias/INVENTARIO-RECUPERABILIDAD-INGRESOS.md](evidencias/INVENTARIO-RECUPERABILIDAD-INGRESOS.md), v0.1, blob leído de vuelta b7e4f8c6770368e988f6e14d1fca018e72117aeb, commit de creación 3fa8497ab8c013f4ab43a4d9224b6dae863d21e8. El documento separa código confirmado, evidencia auxiliar local, datos del catálogo pendientes, clasificaciones unitarias, criterios de aceptación y siguiente paso. No es un segundo estado vivo.
- **Impacto en el propósito:** la recuperabilidad de producto continúa NO CERTIFICADA. Hay un defecto de diseño que debe corregirse, pero todavía no sabemos qué porcentaje del catálogo está afectado ni si todos los objetos remotos siguen accesibles.
- **Siguiente prueba/checkpoint:** obtener el catálogo autenticado de la UI real, enumerar las unidades sin guardar datos personales, cruzar cada una con partes de sesión y disponibilidad de objetos, clasificar sus fallos y luego planear una prueba de recuperación no destructiva por patrón antes de autorizar cualquier cambio de código.
- **Salida visible final de este ciclo:** [originales/SALIDA-MODELO-CUSTODIA-INVENTARIO-2026-10-28.md](originales/SALIDA-MODELO-CUSTODIA-INVENTARIO-2026-10-28.md) se preservó antes de emitirse; blob leído de vuelta 1f08bf95772e20828d0dc7373bfd2c70c1747198; commit de última escritura bf5899f16e2052e3ba0141410f96102f9050cf70. El hash del archivo se registra aquí y no dentro del propio archivo, para evitar autorreferencia.

### Ciclo 4 · CUSTODIA-INC-RECUP-SES-20261028-R6K2M9Q4-C004 · 2026-10-28

- **Objetivo e instrucción:** investigar el dictado que el operador reporta ausente en Ingresos → Dictado → Recuperación, y el contador que cambia de 40 a 20 al terminar la carga. Se mantiene el ciclo local C004 como continuación del ciclo 3; el folio completo incluye frente, sesión documental e incidente.
- **Original literal del operador:** [originales/INSTRUCCION-INCIDENTE-DICTADO-AUSENTE-2026-10-28.md](originales/INSTRUCCION-INCIDENTE-DICTADO-AUSENTE-2026-10-28.md), blob ea683e89590d33d5fdf32feadc00629b0d0eae20; commit 41fa56e7f9b0d68ba2b9d17b22664a98059add03.
- **Informe de incidente:** [evidencias/INCIDENTE-DICTADO-AUSENTE-Y-CONTEO-40-20-2026-10-28.md](evidencias/INCIDENTE-DICTADO-AUSENTE-Y-CONTEO-40-20-2026-10-28.md), blob e2be93e4a355b763f4d7e463f8daf3de927f26fc; commit 0e10ce5d0c9b344afe3f37891d286de55ea29335.
- **Acción de código:** se leyeron de main las rutas de hidratación/recarga, la insignia, el catálogo paginado y la ruta de checkpoint. No se cambió código ni se consultaron datos personales, base productiva, credenciales, objetos o despliegue.
- **Hallazgo de conteo:** la hidratación automática concatena `localCatalog(local.snapshots)` con la página remota sin el filtro de solapamiento que aplica la recarga manual. La insignia usa `recoveryItems.length`; el catálogo remoto entrega hasta 20 unidades por página y un cursor de continuación. El salto 40→20 es compatible con el solapamiento local/remoto y el cambio de función de carga, pero no se verificó la composición de la lista productiva ni un total global.
- **Incidente:** el operador informa que la entrada más reciente que consigue ver muestra 2026-10-28 17:08, hora local; espera que exista un dictado posterior que no aparece. No se pudo obtener la lista autenticada completa, ni el punto de checkpoint, ni el estado del perfil de navegador tras reiniciar la terminal. La pérdida definitiva no está demostrada, y tampoco hay una recuperación comprobada.
- **Persistencia:** la ruta intenta guardar localmente y luego remitir un checkpoint al servidor; el código solo declara confirmado el remoto tras validar el acuse. Un reinicio que borre el perfil o los datos del sitio podría eliminar la copia local, pero no se comprobó que eso ocurriera en esta terminal concreta.
- **Estado y recuento:** catálogos/páginas reales inspeccionados: 0; unidades productivas cotejadas individualmente: 0; recuperaciones productivas confirmadas: 0; captura incidente localizada: no. No inferir esos ceros como prueba de catálogo vacío ni de pérdida.
- **Acciones documentales persistentes:** inventario ampliado a v0.2, blob 69233ad419b21d57f3daf7fc64912358bb01da67, commit 31382c29068c4c06ce90e895e6a1ba5e448f419f; lista provisional actualizada a v0.4, blob 09ec1648667a0f255db2833b4f5623c53216a409, commit e3b7f76b7ff7b10e07cfbfc5aebf8d4f4ff27c58.
- **Cierre metodológico:** el incidente sigue ABIERTO y CUSTODIA-01 sigue EN CURSO. Siguiente acción: recorrer el catálogo autenticado hasta `nextCursor=null`, reconciliar local/remoto por identidad, revisar Custodia por si la entrada está archivada y cotejar con acceso autorizado de solo lectura los checkpoints de la ventana. No copiar contenido privado ni IDs reales al repositorio. Las correcciones y pruebas de código se mantienen como trabajo posterior; este ciclo no autoriza cambios de producto.
- **Gobierno revisado:** Samantha v356 · NX-356m; Metacanon 1.22; GOW v2.6; blob c364e179e8e9b6a3d566a8e690dfa1a7cce91798. Revisión manual; MCP-NORMATIVO: DESACTIVADO.

- **Salida visible final del ciclo 4:** [originales/SALIDA-MODELO-CUSTODIA-INCIDENTE-2026-10-28.md](originales/SALIDA-MODELO-CUSTODIA-INCIDENTE-2026-10-28.md), blob f7d6e5d9819832a90e3e97d2c767a9f314b8cb91, commit 61992cdfae46ac08b84260bc2c47197fac144db4. Se verificó lectura de vuelta; el SHA queda registrado aquí, no dentro de la propia salida.

### Ciclo 5 · CUSTODIA-PLAN-RECUP-SES-20261028-R6K2M9Q4-C005 · 2026-10-28

- **Objetivo:** ampliar formalmente el plan de trabajo de recuperabilidad a partir de la instrucción del operador: conservar la meta, mantener las dos tareas anteriores y añadir una tarea explícita para investigar los dictados no disponibles o aparentemente irrecuperables.
- **Instrucción original:** [originales/INSTRUCCION-AMPLIACION-TAREAS-RECUPERABILIDAD-2026-10-28.md](originales/INSTRUCCION-AMPLIACION-TAREAS-RECUPERABILIDAD-2026-10-28.md), blob 0d4edd36ef1611334e6438fe6048b590c08fc7a2, commit d3c84153bbdc8844e7c3147e4ab0a6375be3dc68.
- **Cambio de estructura de tareas:** la lista provisional v0.5 conserva CUSTODIA-01 para recuperar/verificar las unidades visibles; añade CUSTODIA-03 (P0) para investigar ausencias, cuantificar el alcance real y recuperar lo que pueda rescatarse; mantiene CUSTODIA-02 (P1) para revisión metodológica de la lista. Los identificadores históricos se preservan.
- **Precisión de alcance:** «no aparece en Recuperación» no equivale automáticamente a «perdido». CUSTODIA-03 distingue capturas localizadas/archivadas, duplicados, parciales, no localizadas tras revisar fuentes concretas, irrecuperabilidad demostrada y casos no determinados por falta de evidencia. El contador 40→20 no representa por sí mismo veinte pérdidas.
- **Fuente metodológica actualizada:** Samantha v358 · NX-358m; Metacanon 1.23; GOW v2.7; SeryMente/metodologia/main:gobernanza/METAPROMPT-CANONICO-SAMANTHA.html, blob 89a28e4d05f5baab9c4b86abdb9fbfc532690c75. Lectura manual; MCP-NORMATIVO desactivado.
- **Límites de ejecución:** no se obtuvo el catálogo productivo completo, no se localizó la captura incidente, no se hicieron recuperaciones productivas ni se modificó código, datos, credenciales o despliegues. Las tres tareas permanecen abiertas o pendientes según su estado descrito en la lista.
- **Lectura de vuelta de la lista provisional:** v0.5, blob 05b3fe93f93274fb16f32093123a276db54fd4e1 al inicio de este ciclo; la escritura actual la actualiza con CUSTODIA-03 y la referencia metodológica vigente.
- **Siguiente acción:** continuar CUSTODIA-01 y CUSTODIA-03 mediante acceso autenticado/solo lectura autorizado. Reconciliar todas las páginas remotas, identidades local/remoto y capturas archivadas; buscar la ventana del dictado ausente; clasificar cada caso y preservar originales. Sin pruebas, mantener «NO DETERMINADO» y la garantía productiva como no certificada.
- **Cautela:** este plan no es autorización para cambiar código, cuentas, datos productivos, seguridad, configuración ni despliegue. Esas acciones requerirán autorización concreta, pruebas y verificación de lectura de vuelta.

- **Salida visible final del ciclo 5:** [originales/SALIDA-MODELO-CUSTODIA-AMPLIACION-TAREAS-2026-10-28.md](originales/SALIDA-MODELO-CUSTODIA-AMPLIACION-TAREAS-2026-10-28.md), blob `3f375859b2e51af54dd53d22f998a1301e2c34f7`, commit `d74918ad111c5c3327544f61a37abbc4a1ee05f2`. Lectura de vuelta exacta verificada.

### Ciclo 6 · CUSTODIA-PLAN-RECUP-SES-20261028-R6K2M9Q4-C006 · 2026-10-28

- **Objetivo:** retirar CUSTODIA-02 del plan activo, añadir la tarea de completar la investigación y actualizar el sistema para que la recuperabilidad quede al corriente, y elegir la secuencia de ejecución antes de continuar.
- **Instrucción literal del operador:** [INSTRUCCION-REORDENAMIENTO-Y-ACTUALIZACION-RECUPERABILIDAD-2026-10-28.md](originales/INSTRUCCION-REORDENAMIENTO-Y-ACTUALIZACION-RECUPERABILIDAD-2026-10-28.md), blob `f44aa5588389bdf382fd1c976a7c7e6d84252db6`, commit `51cc35c72b45fc73260a0ed202e951a64c62614d`.
- **Secuencia decidida:** (1) CUSTODIA-03 establece una línea base no destructiva: catálogo completo paginado, reconciliación local/remota, búsqueda en Custodia y comprobaciones autorizadas de checkpoint; (2) con esa base, CUSTODIA-01 recupera/verifica cada unidad visible mientras CUSTODIA-03 continúa investigando ausencias; (3) CUSTODIA-04 consolida causas, corrige defectos demostrados y valida el producto de extremo a extremo. CUSTODIA-04 puede preparar correcciones a partir de defectos ya reproducibles, pero no se cierra sin evidencia de las dos tareas operativas y validación integrada.
- **Lista provisional v0.6:** blob `a1ed1ee94a58796f9fe47c1d00980645d4dab580`, commit `334400187e4ff5baf9fbd8ab4ba7cec3317e826b`. Incluye CUSTODIA-01, CUSTODIA-03 y CUSTODIA-04; CUSTODIA-02 se retira como tarea activa y su ID no se reasigna.
- **Inventario provisional v0.4:** blob `7a7260053d0df71404beaec070c734b6960c6966`, commit `87f16435e5d2a27fb6a6b3104a0552aba18deebd`.
- **Informe de incidente v0.3:** blob `5ae953c3119d25228c8696a94ed49df2d5825b14`, commit `112aa294b4cee43784fa63801801795d1e95efe7`. El dictado referido sigue sin localizar; la pérdida definitiva no está demostrada.
- **Salida visible conservada:** [SALIDA-MODELO-CUSTODIA-REORDENAMIENTO-Y-SECUENCIA-2026-10-28.md](originales/SALIDA-MODELO-CUSTODIA-REORDENAMIENTO-Y-SECUENCIA-2026-10-28.md), blob `e54bfe9a1133c2198b522c53a2a87eda5c040e45`, commit `bc7358b8929c2b6336fa6ffe2babaedc404fc481`.
- **Estado factual del ciclo:** cambios documentales persistidos; no se obtuvo catálogo autenticado, no se localizaron ni recuperaron dictados de producción, no se cambió código, datos de producción, credenciales ni despliegue. Las garantías de recuperación siguen sin certificación.
- **Siguiente paso operativo:** conseguir acceso autenticado autorizado para la línea base e iniciar CUSTODIA-03; preservar la evidencia antes de que cualquier recuperación o cambio pueda alterar los estados observados.

### Ciclo 7 · CUSTODIA-PLAN-RECUP-SES-20261028-R6K2M9Q4-C007 · 2026-10-28

- **Objetivo:** ejecutar la primera parte de CUSTODIA-04: corregir defectos reproducibles de reconciliación y audio legacy en una rama aislada, añadir regresión y comprobar las puertas de validación sin alterar datos de producción.
- **Propuesta de código:** rama `fix/custodia-recovery-reconcile-20261028`; commit de la punta `95d7bbf2cbe0bb89b6d8ff01135438152ec8201d`; PR [#339 — CUSTODIA: reconciliar catálogo y preservar audio legacy](https://github.com/SeryMente/khora/pull/339), **abierta en borrador, no fusionada**.
- **Validación local en worktree aislado:** `npm run typecheck`, `npm run ui-review:check` y `npm run ui:contract` PASARON. `npm run test:unit` terminó en 549/550 porque `methodology_contract_sync.test.ts` sufrió `TLS handshake timeout` al consultar GitHub. Se verificó independientemente mediante el conector que el contrato local y el canónico tienen el mismo blob SHA `232590a1f6339e2517e67038e1b5f7e8bd1638e3`, sin diferencias JSON; esto no convierte el test con timeout en una ejecución aprobada.
- **Integración pendiente:** la prueba PostgreSQL/PGlite se amplió para audio legacy y preservación del original, pero no se ejecutó porque `PGLITE_MODULE` no estaba configurado ni disponible en las rutas examinadas.
- **Bloqueo de publicación:** el estado de Vercel observado indica que no puede desplegar desde el repositorio privado de la organización bajo el plan Hobby actual. La rama no entró en `main` y no hubo despliegue.
- **Lista provisional de tareas v0.7:** blob `e6fb860bfb69c7bc96a65058b33652cc68d3fb93`, commit `b92bd9d67fc718e57e394274c31ee9e7a12888f5`; CUSTODIA-04 pasa a EN CURSO.
- **Inventario provisional v0.5:** blob `43e50bc29099c461292d055c9a9ee6f2766c572f`, commit `da511b1cec688a1237d0e321c61e1c4615840a1e`.
- **Informe del incidente v0.4:** blob `0f8b60b1255c3c243ac4a5629a22acc689b446f5`, commit `f97ca8c6ed75b32540ba423ddbeb408c313599f2`; continúa ABIERTO.
- **Salida visible preservada:** [SALIDA-MODELO-CUSTODIA-IMPLEMENTACION-PARCIAL-2026-10-28.md](originales/SALIDA-MODELO-CUSTODIA-IMPLEMENTACION-PARCIAL-2026-10-28.md), blob `8ef201f99dc23a00e092ee5f78788bb8692f4e05`, commit `423115ff56c8ae10fb9abd02d0fd978eddfaf2a8`.
- **Estado factual:** cero unidades del catálogo productivo cotejadas, cero recuperaciones productivas. El dictado reportado como ausente sigue sin localizar y su pérdida definitiva no está demostrada. No se modificaron datos/objetos de producción, credenciales, tablas ni despliegues. CUSTODIA-04 permanece abierta hasta ejecutar integración, resolver los bloqueos de validación, obtener línea base autenticada y completar prueba de recuperación con lectura de vuelta.

### Ciclo 8 · CUSTODIA-PLAN-RECUP-SES-20261028-R6K2M9Q4-C008 · 2026-10-28

- **Objetivo:** cerrar el bloqueo del ensayo de integración de CUSTODIA-04, ejecutar el SQL en PostgreSQL/PGlite aislado y distinguir el resultado local de los bloqueos remotos/productivos.
- **Punta de la propuesta:** rama `fix/custodia-recovery-reconcile-20261028`, commit `cbb9efd89048daf3bd9f07cc69c2e6d7209aa55d`; PR [#339 — CUSTODIA: reconciliar catálogo y preservar audio legacy](https://github.com/SeryMente/khora/pull/339), abierta en borrador, no fusionada ni desplegada.
- **Integración:** PASÓ 15 comprobaciones en PostgreSQL/PGlite WASM aislado. El ensayo utiliza un dueño/JWT/clave sintéticos, ejecuta SQL real contra un almacén de pruebas y no accede a servicios productivos; no acredita concurrencia real ni lectura de blobs remotos productivos. Incluye recuperación legacy con audio sin manifiesto, rechazo previo a crear destino parcial cuando hay huecos, idempotencia y preservación del original.
- **Controles locales:** `typecheck` PASÓ con el arnés actualizado; `ui-review:check` y `ui:contract` habían pasado en la validación previa de la misma propuesta de aplicación. `test:unit` permanece en 549/550 por `TLS handshake timeout` en `methodology_contract_sync.test.ts`. La comparación independiente por GitHub confirmó el mismo blob SHA local/canónico `232590a1f6339e2517e67038e1b5f7e8bd1638e3`, sin diferencias JSON; esto no sustituye una pasada de la prueba dependiente de red.
- **CI remoto:** se reintentaron `UI Quality`, `CI` y `khora-ok / gate`; los tres jobs volvieron a terminar fallidos en 2–3 segundos, sin runner asignado, sin pasos y sin logs descargables (`BlobNotFound`). No hay evidencia de que los steps de los workflows se ejecutaran; la causa exacta permanece sin determinar.
- **Bloqueo de publicación:** Vercel ha reportado un bloqueo para publicar desde el repositorio privado de la organización bajo el plan Hobby. No se verificó un despliegue alternativo; la PR sigue en borrador.
- **Lista provisional v0.8:** blob `ebbb477fdb749b995423ad0054ac508e13aef12b`, commit `44a61cece9deb5cb283550bef7c07b17355fa0cf5`. Conserva únicamente las tareas activas CUSTODIA-01, CUSTODIA-03 y CUSTODIA-04; CUSTODIA-02 permanece retirada.
- **Inventario provisional v0.6:** blob `61135a13ff7086d2231fcc50412b0bed3f7414da`, commit `b187cdf2c8ebc2418244c1273ab13905078b01f6`.
- **Informe del incidente v0.5:** blob `386ed6ad302c9fc54c2f58e803935b37deafebec`, commit `61601851edac02fac3fa51b41c369e314adef0b1`; sigue ABIERTO.
- **Salida visible conservada:** [SALIDA-MODELO-CUSTODIA-VALIDACION-INTEGRACION-2026-10-28.md](originales/SALIDA-MODELO-CUSTODIA-VALIDACION-INTEGRACION-2026-10-28.md), blob `02c381efd204379913c664daf695138731ad9ebb`, commit `ba57b98cf4045f57e841add13e5d1b9d64895d41`.
- **Estado factual:** el catálogo autenticado de Ingresos → Dictado → Recuperación no fue adquirido; hay cero unidades reales cotejadas y cero recuperaciones productivas. El dictado reportado como ausente sigue sin localizarse y la pérdida definitiva no está demostrada. La integración aislada reduce una brecha de prueba, pero no certifica la recuperabilidad del producto. No se modificaron datos/objetos de producción, claves, credenciales, tablas ni despliegues.
- **Siguiente paso:** primero resolver el CI remoto sin runner y el acceso de publicación; en paralelo, obtener por la sesión autenticada autorizada el catálogo completo por páginas y revisar Custodia/los checkpoints de la ventana reportada. Mantener las tareas CUSTODIA-01 y CUSTODIA-03 abiertas; cerrar CUSTODIA-04 solo tras prueba integrada y lectura de vuelta del sistema efectivo.

### Ciclo 9 · CUSTODIA-TRANSFERENCIA-SES-20261029-C9K4M2R8 · 2026-10-29

- **Objetivo y autorización:** retomar la responsabilidad del frente. La instrucción literal «REtoma resposnabilida ddel frente CUSTODIA, de Khora» quedó preservada en `originales/INSTRUCCION-TRANSFERENCIA-RESPONSABILIDAD-2026-10-29.md`.
- **Relevo de titularidad:** control único actualizado con comparación del blob observado y generación anterior. La generación cambia de 2 a 3; titular anterior y generación 1 histórica se conservan. Alias operativo actual: `chatgpt-custodia-SES-20261029-C9K4M2R8`, no un ID nativo. Lectura de vuelta y validación JSON correctas. Colisión exacta no encontrada en commits/incidencias del repo; unicidad global no verificada.
- **Fuentes normativas:** DUG central desde `SeryMente/metodologia/main`, Samantha v359 · NX-359m, Metacanon 1.24, GOW 2.8, blob `b2ff2845a5a99dc4ce3cafafc4f8e43607d48145`. No se ejecutó MCP-NORMATIVO, que permanece desactivado.
- **Documentación actualizada:** lista provisional v0.9, inventario de recuperabilidad v0.7 e informe del incidente v0.6; sus blobs y lectura de vuelta quedan en la sección 13. Se preservó además esta salida documental en `originales/SALIDA-MODELO-CUSTODIA-REANUDACION-2026-10-29.md`.
- **Estado de rama/PR:** PR #339 sigue abierta en borrador; `fix/custodia-recovery-reconcile-20261028` diverge de `main`. No se fusionó, rebasó ni desplegó. La evidencia de pruebas disponible pertenece a la punta previa de esa rama y debe repetirse tras reconciliar el parche.
- **Despliegue observado:** el último despliegue READY consultado corresponde a `main` SHA `b528660e16552633d232a2397cbe42441a03438c`, anterior a la corrección propuesta. No se ejecutó un despliegue en este ciclo.
- **Límite productivo:** no se obtuvo sesión autenticada autorizada para Recovery ni un medio de lectura equivalente; no se revisaron checkpoints/objetos productivos, no se cotejaron unidades y no hubo recuperación de producción. El incidente del dictado ausente sigue abierto. No se alteraron originales ni credenciales.
- **Entorno local disponible:** RDC responde en PC-14 con usuario `C:\\Users\\PC 13`; el clon de Khora no está en la ubicación de trabajo prevista y `git`/`gh` no están instalados en ese perfil. No se accedió al perfil de Chrome de otro usuario ni se intentó eludir sus límites.
- **Siguiente paso exacto:** obtener el catálogo de Recovery bajo sesión autorizada y recorrer todas sus páginas; en paralelo preparar una rama limpia sobre el `main` actual y repetir controles locales antes de considerar CI/despliegue. Mantener intactos los originales y no afirmar recuperabilidad hasta leer de vuelta y verificar texto, audio, integridad y procedencia.

### Ciclo 10 · CUSTODIA-PLAN-RECUP-SES-20261029-C9K4M2R8-C010 · 2026-10-29

- **Objetivo:** continuar la investigación y distinguir verificación de metadatos de lectura real de objetos de audio; preservar la responsabilidad documental y actualizar la fuente viva única.
- **Gobernanza:** Samantha v359 · NX-359m; Metacanon 1.24; GOW 2.8; DUG blob `b2ff2845a5a99dc4ce3cafafc4f8e43607d48145`.
- **Hallazgo F-13/R-09:** el validador del código revisado no lee los bytes actuales de Blob ni recalcula SHA-256 desde ellos. La PR #339 mejora la representación de audio legacy y conserva metadatos, pero no prueba disponibilidad/integridad real de los objetos remotos. Se actualizó el inventario a v0.8 con requisito explícito de lectura/hash/decodificación/lectura de vuelta.
- **Estado de PR/CI:** #339 sigue en borrador y la rama sigue divergida de `main`. Los workflows consultados fallan sin pasos ni logs; no se declara CI verde ni se atribuye el fallo a una aserción de código.
- **Estado productivo:** no se obtuvo el catálogo autenticado de Recovery ni acceso autorizado a sus checkpoints/objetos. 0 unidades productivas cotejadas y 0 recuperaciones productivas. El incidente del dictado ausente continúa abierto y no se ha demostrado pérdida definitiva.
- **Acciones documentales:** lista provisional v0.10, inventario v0.8, esta salida C010 preservada y OCP actualizado a CUSTODIA-v0.10. Las referencias de la sección 13 se actualizan con SHA de lectura de vuelta.
- **Bloqueo material:** sin un clon autenticado ni una sesión de navegador autorizada accesible, no es posible leer de forma segura el catálogo privado desde esta conexión. No se elude la protección de otro perfil ni se copian cookies/secretos.
- **Siguiente paso:** acceder al catálogo bajo sesión propietaria autorizada; obtener línea base y estados de checkpoint; luego reconciliar la corrección sobre la rama actual y ejecutar pruebas de regresión y lectura real de objetos antes de cualquier publicación.

### Ciclo 11 · CUSTODIA-PLAN-RECUP-SES-20261029-C9K4M2R8-C011 · 2026-10-29

- **Objetivo:** revisar la ruta candidata de recuperación y cubrir el caso de audio presente con un corte explícitamente vacío.
- **Gobernanza:** Samantha v359 · NX-359m; Metacanon 1.24; GOW 2.8; blob DUG `b2ff2845a5a99dc4ce3cafafc4f8e43607d48145`.
- **Hallazgo F-14/R-10:** el fallback de audio legacy en la PR #339 no se activa si `corteAudio` existe con `hastaParte=0`, aun cuando existan filas de audio; el total queda en cero y no se copian partes. Es un hallazgo de código candidato, no una incidencia productiva confirmada. Se registró en el inventario v0.9.
- **Estado de PR/CI:** #339 sigue abierta en borrador y divergida de `main`. Los workflows consultados no ejecutan pasos ni tienen logs útiles; no hay CI verde demostrado. No se fusionó ni desplegó.
- **Estado productivo:** no se obtuvo el catálogo autenticado, ni checkpoints/objetos productivos. 0 unidades cotejadas y 0 recuperaciones productivas; el dictado ausente sigue sin localizarse, sin evidencia suficiente para afirmar pérdida definitiva.
- **Documentación:** lista provisional v0.11; inventario v0.9; salida C011 preservada; OCP actualizado a CUSTODIA-v0.11. La lista sigue provisional y CUSTODIA-02 continúa retirada.
- **Siguiente paso:** corregir el caso F-14 en una rama reconciliada/nueva basada en `main`, agregar regresiones para corte ausente y corte con cero, leer/verificar blobs reales con hash y realizar lectura de vuelta. Mantener el original intacto; no publicar hasta superar controles y confirmar una vía de despliegue permitida para el repositorio privado.

### Ciclo 12 · CUSTODIA-TRANSFERENCIA-SES-20261029-K7M4Q9R2-C012 · 2026-10-29

- **Objetivo y autorización:** asumir formalmente la responsabilidad del frente Custodia tras la respuesta afirmativa literal del operador: `Si`. Original: [originales/INSTRUCCION-TRANSFERENCIA-RESPONSABILIDAD-2026-10-29-C012.md](originales/INSTRUCCION-TRANSFERENCIA-RESPONSABILIDAD-2026-10-29-C012.md), blob `e267321d2cc295d4c80ac5c7c0405bc7bbfaaa15`, commit `9b6fb4c014a4c5ab83f401eac85cb1f665559149`.
- **Gobernanza:** Samantha v359 · NX-359m; Metacanon 1.24; GOW 2.8; DUG blob `b2ff2845a5a99dc4ce3cafafc4f8e43607d48145`.
- **Folio y colisión:** `SES-20261029-K7M4Q9R2`. Las búsquedas exactas previas no encontraron coincidencias en archivos, commits e incidencias consultados de `SeryMente/khora`; la unicidad global no está verificada.
- **Relevo de responsabilidad:** control actualizado condicionalmente sobre el blob observado `cc6f80b69834c64188240960f447592af0b943a8), generación 3→4. Alias activo `chatgpt-custodia-SES-20261029-K7M4Q9R2`, etiqueta operativa no nativa. Titular anterior conservado: `chatgpt-custodia-SES-20261029-C9K4M2R8`, generación 3.
- **Control leído de vuelta:** [CONTROL-RESPONSABILIDAD.json](CONTROL-RESPONSABILIDAD.json), blob `3731c8b5f7cdded5f3406e446369779771f20af5`; commit de actualización `9351911805cd0dc2834c9869e72732e2754c0481`. El JSON y la generación 4 fueron verificados.
- **Investigación técnica:** no se modifica el dictamen heredado de C011. PR #339 permanece en borrador/divergida; F-13/R-09 y F-14/R-10 siguen abiertos. No se obtuvo el catálogo autenticado; siguen 0 unidades productivas cotejadas, 0 recuperaciones productivas y el dictado ausente sin localizar, sin prueba de pérdida definitiva. No hubo cambios de código, datos, credenciales ni despliegues.
- **Salida visible de C012:** [originales/SALIDA-MODELO-CUSTODIA-TRANSFERENCIA-2026-10-29-C012.md](originales/SALIDA-MODELO-CUSTODIA-TRANSFERENCIA-2026-10-29-C012.md), blob `a1b7f3734111b224802900723f92c9ece9ec26de`, commit `f95fa0be35c2e5ad8983fabcb9aa0611268b6b25`. Lectura de vuelta exacta verificada.
- **Resultado:** titularidad del frente transferida en generación 4; las tareas CUSTODIA-01, CUSTODIA-03 y CUSTODIA-04 siguen abiertas. Próximo paso: adquirir el catálogo autenticado completo y avanzar la corrección candidata solo después de cubrir los defectos y ejecutar pruebas/revisiones de extremo a extremo.

### Ciclo 13 · CUSTODIA-TRANSFERENCIA-DOCUMENTAL · 2026-10-30

- **Identidad del ciclo:** ciclo local consecutivo a C012. Foliación global/OCP de conversación, ciclo y A/B: **PENDIENTE/NO ASIGNADO**; FOL1 sigue `PREPARADO_PENDIENTE_ACTIVACION_IPZ` y no se emitieron folios retroactivos ni provisionales.
- **Objetivo y autorización:** transferir la responsabilidad documental de Custodia, generación 4, a esta conversación para mantener y actualizar este OCP durante estos ciclos. Pregunta explícita formulada al operador: «¿Me autorizas a transferir la responsabilidad documental de Custodia, generación 4, a esta conversación para mantener y actualizar su OCP durante estos ciclos?». Respuesta literal visible del operador: **`Si`**. Esta autorización cubre únicamente el control documental y el OCP de Custodia; no autoriza cambios de código/producto, producción, credenciales, seguridad, proveedores, despliegues ni recuperaciones destructivas.
- **Gobernanza adquirida:** Samantha v373 · NX-373m; Metacanon 1.26; GOW 2.14; `SeryMente/metodologia/main:gobernanza/METAPROMPT-CANONICO-SAMANTHA.html`, blob `cac4525de77d4f47a8a59c25201968ecf2056b90`. P037 aplicado para resolver la colisión de responsabilidad. ART-024 §5 revisado: FOL1 no activa.
- **Identidad local, no nativa:** UUIDv7 local de conversación `01a18f86-42c3-7f11-9855-172eb95c2eea`; UUIDv7 local del evento `01a18f85-d775-7709-ac68-c295baedd694`; alias estable `chatgpt-custodia-INSTANCE-20261030-01A18F85`. La plataforma no expuso un ID nativo de esta conversación y ninguno se declara como tal.
- **Colisión del alias:** búsqueda exacta en archivos/código y commits de `SeryMente/khora`: cero coincidencias; búsqueda de incidencias: cero. Unicidad global fuera del repositorio: NO VERIFICADA.
- **Control antes de escribir:** generación 4, propietario `chatgpt-custodia-SES-20261029-K7M4Q9R2`, blob observado `3731c8b5f7cdded5f3406e446369779771f20af5`. Se comparó revisión y generación inmediatamente antes de la escritura.
- **Relevo ejecutado:** actualización condicionada al blob anterior; generación 4→5. Titular anterior preservado en `previous_owner`. Nuevo titular `chatgpt-custodia-INSTANCE-20261030-01A18F85`; `owner_thread=null`; folio de sesión `PENDIENTE/NO ASIGNADO`.
- **Control leído de vuelta:** blob `1917f056e8fc084f2f6f023ebf73e167e8a41467`; commit `97700994b72ce0f06f0b17c1b848a42f610e82e2`. JSON parseado; generación 5, alias, UUIDv7, evento, anterior generación 4, autorización literal y estado de folio cotejados. Lectura de vuelta coincide con el SHA entregado por la escritura.
- **Registro de salida visible:** la salida parcial previa de esta conversación permanece visible en el hilo; no se presenta como exportación nativa ni como pareja FOL1 completa. La foliación formal A/B no se asigna hasta activación y read-back del maestro FOL1.
- **Revalidación técnica documental:** PR #339 está cerrada sin merge (`merged=false`); rama candidata divergida, 18 commits ahead/82 behind frente a `main`, merge-base `b8926d4ad2643805e119f55d0b9b3b58779fd8df`. Este cierre no prueba integración ni aceptación. El despliegue actual no se verificó en este ciclo.
- **Resultado y límites:** transferencia documental ejecutada y verificada. No se modificaron código, datos, objetos productivos, credenciales ni despliegues. No se modificó el control/OCP del frente General. CUSTODIA-01, CUSTODIA-03 y CUSTODIA-04 siguen abiertas; continúan 0 unidades productivas cotejadas y 0 recuperaciones productivas según la última evidencia conservada. No se obtuvo nuevo catálogo ni nueva evidencia de recuperación en este ciclo.
- **A/B visible del intercambio:** A literal conservada: `Si`. La salida B parcial visible de fase preparatoria se mantiene como salida de esta conversación, pero no se afirma captura completa de todos los mensajes ni un cierre FOL1; véase el límite de foliación indicado arriba.
- **Siguiente acción verificable:** revisar la respuesta del constructor General sobre las tres herramientas MCP, contrastar cobertura de contrato/pruebas y, con sesión autenticada autorizada, obtener el catálogo de Ingresos → Dictado → Recuperación hasta cursor nulo. No repetir análisis sin nueva evidencia y no reactivar CUSTODIA-02.
### Ciclo 14 · CUSTODIA-INV-RECUPERABILIDAD-20261031 · 2026-10-31

- **Objetivo:** responder con evidencia ampliada si el universo de información afectado puede recuperarse íntegramente, identificar qué segmentos conservan rutas de rescate y documentar el camino mínimo de recuperación. La pregunta se responde de forma inequívoca: **NO puede afirmarse que todo sea recuperable**. La respuesta no declara pérdida total ni pérdida definitiva de ninguna unidad concreta.
- **Alcance y autorización:** investigación documental y lecturas de metadatos en Neon, Vercel/GitHub, Notion y Biblioteca de archivos; lectura remota de metadatos de un dispositivo conectado. No se descifraron snapshots de producción, no se leyó texto personal, no se descargaron objetos de audio reales, no se abrieron otros perfiles/dispositivos, no se enviaron correos y no se modificaron datos, objetos, credenciales, roles, código, despliegues ni tareas. La autorización documental vigente de generación 5 cubre este registro OCP, no operaciones de recuperación de producto.
- **Fuente normativa consultada:** Samantha v373 · NX-373m; Metacanon 1.26; GOW 2.14; blob cac4525de77d4f47a8a59c25201968ecf2056b90. MCP normativo continúa DESACTIVADO.
- **Neon productivo · hallazgo de texto:** la base khora reporta 177 sesiones, 6,839 checkpoints, 1,360 filas de partes de audio, 76 volcados y 76 versiones de volcado. Desde el instante de corte reportado (28-10-2026 17:08 America/Mexico_City, convertido solo para la consulta a 23:08Z) existen siete sesiones y 1,038 checkpoints posteriores; ninguna de esas siete sesiones tiene filas de dictado_audio_parte ni un volcado archivado. Una sesión abierta comenzó el **28-10-2026 a las 20:29 hora local** y contiene **264 checkpoints** recibidos entre aproximadamente 20:29 y 20:41; la sesión no está archivada y no tiene audio registrado. Es un **candidato prioritario** para cotejar con el dictado ausente, no una identificación probada: el contenido permanece cifrado y no se leyó, la relación con la expectativa del operador no se confirmó y no se muestran identificadores de sesión en este OCP. El procedimiento es abrir la aplicación con la cuenta propietaria, autenticarse y desbloquear la bóveda; localizar la sesión por la ventana temporal, consultar todas sus revisiones y leer el texto desde la UI autorizada. Si coincide, preparar un destino nuevo y separado; no sobrescribir el original. La escritura de recuperación requiere autorización específica y lectura de vuelta.
- **Ruta de recuperación de checkpoints ya presente en producción:** las rutas khora-web/app/api/dictado/checkpoint/route.ts (blob 86138d60e1a2d25d277c468dc9af90f460334243) y khora-web/lib/server/custodia-recuperacion.ts (blob 278a479db46e6f2bed72ea7d31f88cc373fa67d1) son idénticas en main y en el deployment production b528660e16552633d232a2397cbe42441a03438c. GET /api/dictado/checkpoint?catalog=1 expone el catálogo con límite de 20 y cursor; GET /api/dictado/checkpoint?revisions=1&sessionId=… enumera las revisiones del propietario; POST /api/dictado/checkpoint?recover=1 recibe sourceSessionId, revisionId y un sessionId nuevo, exige mismo origen y propietario y crea una captura hija sin sobrescribir la fuente. Para texto sin audio el flujo puede copiar el snapshot sin copiar partes. El POST no sustituye una lectura de vuelta: después debe consultarse GET /api/dictado/checkpoint?sessionId=<destino> y comparar el texto completo y SHA. La escritura en producción no se intentó; requiere autorización específica. Esta ruta convierte el candidato textual de 20:29 en una recuperación técnicamente ejecutable desde el producto existente, pendiente de identificación y autorización.
- **Neon · límites de respaldo:** la rama activa consultada es main; no se encontraron ramas eliminadas visibles, snapshots manuales ni calendario de snapshots; la retención de historial observada es de seis horas. Esa ventana no permite restaurar por PITR el incidente del 28-10-2026 al corte de esta investigación. Los checkpoints que todavía existen en las tablas son una fuente directa de investigación distinta del PITR.
- **Neon · rol de lectura rechazado para esta finalidad:** khora_lector existe, pero tiene LOGIN=true y permisos SELECT explícitos sobre 50 tablas públicas, incluidas tablas sensibles ajenas a Custodia. No tiene DML sobre dictado_session, pero el alcance de lectura es demasiado amplio. **No usar ese rol** para rescatar dictados; exige un contrato/rol de solo lectura estrictamente limitado a las columnas y tablas autorizadas, con verificación de privilegios efectivos.
- **Backblaze B2 · seis sesiones con ruta candidata:** Neon contiene **736 filas de audio** con locadores s3.us-east-005.backblazeb2.com, bucket lógico khora-userdata-ecea4187, prefijo khora/; todas estaban marcadas históricamente como verificado y tienen SHA-256 registrado. Esas seis sesiones acumulan **2,147 checkpoints** y **60,150,069 bytes cifrados según metadatos**; cinco siguen en estado checkpoint y una está sellada/archivada. **660 de las 736 filas no tienen vínculo volcado_id**. Sus fechas de captura son 20 y 22 de octubre, no el incidente del 28. El proveedor/locador tiene existencia histórica acreditada por las filas de producción, pero no se hizo GET físico ni se recalculó SHA-256 actual: clasificación **CANDIDATO DE RESCATE · DISPONIBILIDAD ACTUAL NO VERIFICADA**. El procedimiento es usar una ruta S3 autenticada, privada y de solo lectura, enumerar con paginación, cotejar sesión/parte/bytes/sha256, descargar cada objeto, descifrar KHC1, recalcular longitud y SHA-256, y luego recuperar por sesión en destino separado. No activar APPLY de la reconciliación ni adjudicar huérfanos solo por similitud.
- **Backblaze · estado de implementación:** existe la rama feat/storage-b2-20261020 y una implementación S3 histórica (object-storage.ts, object-reference.ts, listado B2 paginado). Esa rama llegó a una publicación Vercel de objetivo production el 20-10-2026, pero actualmente está divergida de main (**34 ahead / 388 behind**, merge-base b5e7009de137db30c26ecc5f4ddbb34789f453f2) y no tiene PR encontrada. El último deployment production de main observado corresponde a b528660e16552633d232a2397cbe42441a03438c del 24-10-2026; el deployment READY más reciente consultado el 31-10 era preview, no production. No existe en las variables de entorno actuales consultadas KHORA_OBJECT_STORAGE; la ruta B2 no está demostrada como activa en el main productivo actual. No fusionar la rama B2 íntegra: requiere extraer/reconciliar solo el adaptador y un lector forense seguro contra el código vigente.
- **Vercel Blob · ruta histórica no descartada:** Neon contiene **624 filas** de audio de **140 sesiones** con locadores Vercel Blob; 306 están marcadas históricamente verificado y 318 pendiente. Hay evidencia documental del 30-10 de que el almacén khora-audio estaba suspendido por cuota y conservaba 636 objetos (1,010,497,194 bytes). La suspensión bloquea nuevas escrituras y puede limitar lectura, pero no demuestra que los objetos existentes hayan sido borrados. No se realizó listado físico actual ni descarga de objetos. El listado de Vercel Blob admite paginación; el reconciliador de main solo invoca list() una vez y no recorre cursores, por lo que no sirve como inventario exhaustivo. Clasificación: **CANDIDATO DE RESCATE · EXISTENCIA FÍSICA ACTUAL NO VERIFICADA**. La ruta exige listado completo por cursores y lectura privada de cada objeto, KHC1, bytes y SHA actual.
- **IndexedDB local · cinco grupos históricamente rescatables:** la auditoría de solo lectura del perfil original, fechada 28-10-2026, registró 998 registros locales: cinco snapshots y 993 partes de audio; las 993 partes se descifraron con la clave local presente, con índices contiguos. Cuatro snapshots tienen texto o texto parcial y uno no tiene texto ni parcial, pero sí dos partes de audio. Los cinco grupos superaron una decodificación FFmpeg; el grupo de 707 partes produjo avisos DTS no monótonos y requiere remultiplexación/verificación de continuidad. Los cinco grupos suman evidencia positiva de recuperabilidad local en la fecha de auditoría, pero no existe un archivo binario/backup IndexedDB preservado en la Biblioteca que se haya localizado en esta investigación. El único equipo RDC en línea consultado utiliza otro perfil de mantenimiento y no contiene IndexedDB de Khora; no representa el perfil original. Si el perfil original del navegador y su CryptoKey siguen en el equipo del operador, se debe recuperar desde ese mismo perfil, copiarlo sin alterarlo y validar cada snapshot/parte. Si el perfil, los registros o la clave local fueron eliminados, esta vía puede no ser recuperable. **Estado actual: evidencia histórica positiva; disponibilidad presente del perfil/clave NO VERIFICADA.**
- **Notion y Gmail:** la base Notion Volcados · Khora contiene un solo registro fechado el 08-08-2026, sin enlace de audio ni partes, y no hay registros del 20 al 31 de octubre. Las páginas manuales de rescate de agosto preservan texto, pero declaran audio perdido/no verificado. La búsqueda Gmail no se pudo ejecutar: Gmail figura instalado, pero no hubo una acción Gmail invocable en este runtime y la búsqueda conectada de Notion está deshabilitada. Por ello, **no se puede concluir que no existan correos o adjuntos**; siguen sin inspeccionar y son una línea pendiente, no un resultado negativo.
- **Riesgo de código/seguridad que bloquea una auditoría segura:** el endpoint khora-web/app/api/auditoria/route.ts de main no autentica y ofrece APPLY, que modifica las relaciones volcado/dictado_session/dictado_audio_parte; está expresamente excluido de esta investigación. El reconciliador actual usa una sola página de @vercel/blob y no recalcula SHA físico. PR #339 y #340 están cerradas sin merge; sus pruebas de recuperación fueron sintéticas y no acreditan producción. No ejecutar rutas APPLY, no fusionar PR cerradas ni tratar pruebas sintéticas como evidencia de rescate real.
- **Conclusión por segmento:**
  1. **Texto remoto posterior al incidente:** potencialmente recuperable desde checkpoints existentes; primero cotejar la sesión de 20:29 con el dictado reportado.
  2. **Audio B2 histórico (20/22 octubre):** candidato fuerte de recuperación para seis sesiones; falta lectura física actual y verificación SHA/descifrado.
  3. **Audio Vercel Blob anterior:** candidato parcial de recuperación; 306 partes verificadas solo por estado histórico, 318 pendientes; falta inventario/lectura actual.
  4. **Cinco grupos locales (22–24 octubre):** su rescate se demostró en la auditoría del 28-10 mientras existía la clave; disponibilidad actual del perfil/clave no comprobada.
  5. **Audio de las siete sesiones posteriores al 28-10 17:08:** no hay filas de partes en Neon; no hay prueba de audio remoto en esas sesiones. La posible copia local, otra referencia de almacenamiento o el contenido de correos no ha sido descartado.
  6. **Texto del dictado específico después de las 17:08:** no está identificado aún. El candidato de 20:29 es el primer objeto a cotejar; no declarar que sea el mismo dictado ni que esté perdido.
- **Dictamen:** **NO**, no puede afirmarse ni garantizarse la recuperación total con la evidencia presente. Hay segmentos con rutas de rescate concretas y evidencia positiva histórica. **No se declara irrecuperable ninguna unidad individual** porque aún no se ha efectuado el cotejo final de identidad, la lectura física del objeto o la búsqueda completa de fuentes. En este ciclo: **0 recuperaciones nuevas ejecutadas y 0 recuperaciones verificadas**.
- **Siguiente acción mínima prioritaria:** en una sesión de navegador Khora bajo la identidad propietaria y con bóveda desbloqueada, inspeccionar las revisiones de la sesión iniciada el **28-10-2026 a las 20:29 local** y confirmar si el texto corresponde al dictado esperado. No enviar texto, identificadores de sesión ni secretos a GitHub. Después, y con autorización concreta, ejecutar una recuperación en sesión destino nueva, preservar origen y verificar lectura de vuelta. En paralelo, habilitar una lectura B2 privada de solo lectura (sin usar khora_lector ni /api/auditoria) y enumerar los objetos Vercel Blob por todos sus cursores.
- **Límites del ciclo:** las consultas SQL fueron agregados/metadatos de producción sin leer texto; no se descifraron snapshots, no se descargó ningún objeto, no se recalculó SHA sobre bytes reales, no se hizo recovery productivo, no hubo escrituras en Neon/Blob/GitHub salvo este OCP, ni se tocó ningún original.
- **UUIDv7 local de evento C014:** 01a1938d-4b44-756f-8ce5-808466cf29c8. Es identidad de evento generada localmente, no ID nativo de conversación ni folio FOL1. No se crea un folio global mientras FOL1 no esté ACTIVO.

### Retoma documental y diagnóstico de frontera · 2026-11-06 · evento CUSTODIA-TRANSFER-20261106-01a1b28b-f880-71f3-93e3-e2963d69983f

- **Instrucción literal recibida:** preservada en [originales/ChatGPT-CUSTODIA-20261106-1424.txt](originales/ChatGPT-CUSTODIA-20261106-1424.txt), blob c1cb21131cc4576a4787bdb5fc76bcb978295610. Se conserva el segmento delimitado por el operador; no es exportación nativa exhaustiva. Los códigos temporales y datos de cuenta/dispositivo del registro RDC se omitieron por minimización.
- **Autorización y transferencia documental:** el operador indicó «Retoma responsabilidad del frente custodia. Autorizacion previa». El control anterior se leyó como generación 6, blob fd2bdd9ec38655f6d7e00ab975488383e35099da; se ejecutó TRANSFER_RESPONSIBILITY, no ADD_CO_RESPONSIBLE, hacia generación 7. Control leído de vuelta: blob 7623e2ffbcd2b656d029faa56ea372d565c30a92, commit 581cabed9b31f844626c8f3c0783d9509d7724ec; JSON y generación cotejados. Alias operativo chatgpt-custodia-01a1b28b-f880-7bbc-b776-d9ac71d7e428; instancia chatgpt-custodia-INSTANCE-20261106-01A1B28BF880; UUIDv7 local de conversación 01a1b28b-f880-7bbc-b776-d9ac71d7e428; evento local 01a1b28b-f880-71f3-93e3-e2963d69983f. ID nativo no expuesto. Folio SES/CV/CY/A/B: PENDIENTE/NO ASIGNADO, porque FOL1 no está ACTIVO/verificado.
- **Metodología leída:** Samantha v377 · NX-377m; Metacanon 1.28; GOW 2.17; DUG blob 54064c8fe00f872023a455f06596061ed69062ae; commit main 8ee2482866b3dd085e58e05006727256d0274376. Se revisaron §ARR, cascada, principios y secciones de responsabilidad/persistencia. MCP-NORMATIVO permanece DESACTIVADO.
- **Hallazgo:** el error lo dispara la compuerta cliente en IngresoWorkspace.tsx::guardar() antes del POST /api/dictado; el contrato de integridad es compartido con Custodia. Partes remotas pendientes y micrófono sin partes son rutas posibles; no se atribuyen como causa raíz de la sesión real. El archivo original contiene el análisis estático y los criterios por separado.
- **Tareas:** se actualizó LISTA-TAREAS-PROVISIONAL.md a v0.12 (blob 1edc4ae9f4c1c856a208f043e7df5dac07c0a5dc). CUSTODIA-04 se amplía con criterios E2E; no se crea CUSTODIA-05. CUSTODIA-01 y CUSTODIA-03 siguen abiertas. Garantías NO CERTIFICADAS.
- **RDC y entorno:** 015RENTA01 no estaba online. El único equipo online era otro host que resolvió C:\Users\MantenimientoRCI; Metacanon §41.2/P036 prohíbe usar ese perfil como raíz operativa. La inspección local fue de solo lectura y se detuvo; no se escribió en el host ni perfil. Las escrituras de esta retoma se realizaron remotamente mediante la API documental de GitHub en main, no mediante RDC.
- **No ejecutado:** no se reprodujo la sesión del operador, no se consultaron sus logs o manifiestos runtime, no se ejecutaron pruebas, no se modificó código, base de datos, objetos, credenciales, proveedor o despliegue. No se realizó recuperación productiva.
- **Límite y siguiente prueba:** obtener la sesión propietaria y el estado runtime de sus partes/pendientes/ACK/checkpoint/manifiesto sin exponer texto privado; después, con autorización específica de implementación, corregir en rama aislada y demostrar el E2E mediante proveedor real no productivo, lectura de vuelta y restauración tras recarga/reapertura. No prometer recuperabilidad antes de pruebas/aceptación.

### Reordenamiento de prioridad · rescate de dictados presuntamente perdidos · 2026-11-06

- **Instrucción original:** [originales/INSTRUCCION-REORDENAMIENTO-PRIORIDAD-RECUPERACION-20261106.md](originales/INSTRUCCION-REORDENAMIENTO-PRIORIDAD-RECUPERACION-20261106.md), blob deb8a1176ea2cbdd38ebaf9c48e59bad05cd1b2a. Conserva literalmente la petición de priorizar recuperación y mantener el archivo/archivado como paréntesis.
- **Revisión de secuencia anterior:** la lista v0.12 daba a CUSTODIA-01 la primera posición y describía CUSTODIA-03 solo como trabajo paralelo. Se corrige el orden sin cambiar IDs ni reactivar CUSTODIA-02: CUSTODIA-03 (#1), CUSTODIA-01 (#2), CUSTODIA-04 (#3).
- **CUSTODIA-03 y rutas de rescate:** primera acción: cotejar la sesión abierta del 28-10 a las 20:29 con 264 checkpoints contra el dictado que el operador busca. C014 observó siete sesiones/1,038 checkpoints posteriores a 17:08; el candidato de 20:29 no tiene filas de audio en Neon y solo puede ser un candidato a rescate de texto. Si no coincide, ampliar al resto de sesiones. Después verificar objetos B2 (736 filas/6 sesiones), Vercel Blob (624 filas/140 sesiones) y IndexedDB (cinco grupos/993 partes históricas), siempre diferenciando metadatos históricos de lectura física actual. Gmail no fue inspeccionado; no se infiere ausencia.
- **CUSTODIA-01:** el catálogo visible y sus recuperaciones pasan a segundo lugar, sin exigir el cierre completo de CUSTODIA-03 para avanzar unidades positivas seguras.
- **CUSTODIA-04:** el fallo de «Archivar registro» queda como paréntesis breve/read-only. El mensaje de referencia disponible sigue siendo «No se puede archivar el registro: Khora no ha verificado la custodia íntegra de todas las partes de audio». La variante recordada por el operador no se considera error distinto sin cotejo. No se autoriza con este reordenamiento ninguna corrección de producto, producción o despliegue.
- **Estado de ejecución:** este ciclo actualiza documentos y prioridad; no inspecciona aún el contenido del candidato 20:29, no recupera sesiones ni objetos, no realiza GET de B2/Vercel, no toca IndexedDB y no ejecuta recuperación productiva. Unidades nuevas recuperadas/verificadas: 0. Recuperación total: NO DEMOSTRADA.
- **Próxima acción operativa:** bajo navegador Khora de la cuenta propietaria y bóveda desbloqueada, abrir el candidato de 20:29 y revisar sus 264 revisiones. Comparar con el dictado esperado; si coincide, preparar una restauración en destino separado y verificar lectura de vuelta, sin modificar la fuente. Después continuar B2/Vercel/IndexedDB según el orden registrado.

### Fuentes y referencias

- [Gobernanza única Samantha](https://github.com/SeryMente/metodologia/blob/main/gobernanza/METAPROMPT-CANONICO-SAMANTHA.html).
- [Objeto canónico de Dictado de voz](../../docs/frentes/dictado-voz/OBJETO-CANONICO.md).
- [Custodia continua de dictados](../../khora-web/docs/CUSTODIA-DICTADOS.md).
- [Contrato común de captura](../../khora-web/lib/custodia/contrato.ts).
- [Copia local cifrada y recuperación](../../khora-web/lib/client/custodia-local.ts).

### Ciclo de reanudación y transferencia · 2026-11-07

- **Entrada literal del operador:** `Si`, respuesta afirmativa a la pregunta explícita para sustituir la titularidad registrada de Custodia, generación 7, y asumir la responsabilidad documental/operativa dentro del alcance previamente autorizado.
- **Adjudicación:** `TRANSFER_RESPONSIBILITY`, generación 7 → 8. Se releyó el control gen. 7 (blob `7623e2ffbcd2b656d029faa56ea372d565c30a92`); la escritura condicionada por ese SHA produjo el commit `610b71c82e1795ae87ada1229cb2c28750218794`; lectura de vuelta con blob `3d0b19099089fa77b5fa89c8fac61a161df77a7f`. Titular nuevo: alias `chatgpt-custodia-01a1b6e4-2f04-777f-b243-077f98894243`, instancia `chatgpt-custodia-INSTANCE-20261107-01A1B6E4`; UUIDv7 local `01a1b6e4-2f04-777f-b243-077f98894243`; evento `CUSTODIA-TRANSFER-20261107-01a1b6e4-2f04-72c7-9f8d-f2c7e9ff9f8d`. ID nativo no expuesto. Folio SES pendiente porque FOL1 no está activo/verificado.
- **Persistencia del ciclo:** [CICLO-TRANSFERENCIA-CUSTODIA-20261107.md](originales/CICLO-TRANSFERENCIA-CUSTODIA-20261107.md), blob `45a16812148dc0b63c78cf08ba9ab37680e6e6b9`; conserva la entrada literal, la salida anterior visible y la salida de este ciclo.
- **Tareas:** LISTA-TAREAS-PROVISIONAL.md v0.14, blob `bc5d9c78ac5fdcb208e7a5911c8ea2935a5bd681`; se registró el estado de PR #354 y las compuertas pendientes sin alterar el orden operativo ni crear una tarea superior nueva.
- **Validación de responsabilidad:** estado `assigned`, generación 8, nuevo alias/instancia y evento coinciden en lectura de vuelta. Se conserva el snapshot del titular gen. 7 y las exclusiones previas.
- **Límites:** el equipo RDC observado no coincidió con el perfil de operador permitido por Metacanon §41.2/P036; no se realizaron escrituras ni pruebas locales mediante ese perfil. No hubo cambios de código, datos productivos, credenciales, proveedor, despliegue o producción.
- **Siguiente acción:** mantener rescate CUSTODIA-03 como primera prioridad; primera revisión, cotejar el candidato textual de 20:29/264 checkpoints con el dictado que el operador espera y preservar una eventual recuperación en destino separado con lectura de vuelta. Continuar CUSTODIA-01 y, después, la aceptación de PR #354 en ambiente autorizado no productivo.


### Seguimiento de PR #354 y reconciliación pendiente · 2026-11-07

- Se consultó nuevamente el estado de PR #354 y la rama `fix/custodia-04-dictado-archivar-e2e-20261106`; sigue OPEN · DRAFT · NOT MERGED.
- Comparación snapshot antes de las últimas escrituras documentales de main: 32 ahead / 7 behind, merge-base `0aa7497a6316772ccf846620685a87b0711e346c`; la base consultada era main `5d2f8f3a4b8626f7ebfb86a5df3ad275f9c6572d`. Tras las posteriores escrituras documentales de main, el conteo exacto queda pendiente de recalcular.
- Los archivos de PR incluyen el OCP y la lista auxiliar. El snapshot de la rama preserva datos de generación 7/versiones de rama; el main actual contiene generación 8 y versiones superiores. Se prohíbe asumir integración documental automática.
- Los seis jobs CI (runs `42308741732`, `42308741716`, `42308741666`) terminaron failure con pasos vacíos. Los checks externos Vercel/Netlify fallaron por el requisito de plan para repositorio privado. La validación local referida se limita a SHA `55449a0`; build no ejecutado y proveedor físico no probado.
- Evidencia: [SEGUIMIENTO-PR354-RECONCILIACION-20261107.md](evidencias/SEGUIMIENTO-PR354-RECONCILIACION-20261107.md), blob `9f986a773dcd55bb922d13a9ad8aa6517133d010`.
- No se cambió la rama, no hubo merge/rebase/rerun. Siguiente paso: plan de reconciliación de los ocho archivos de PR y actualización de gates en una punta no ambigua, sin anteponerlo a CUSTODIA-03.


### Ciclo CUSTODIA-03 · candidato textual en snapshot Neon · 2026-11-07

- **Objetivo:** buscar evidencia no destructiva de la sesión reportada del 28-10/20:29 sin acceder al contenido personal.
- **Entorno:** rama Neon no predeterminada `custodia-b2-migration-test-20261031`, snapshot de `main` con parent timestamp 2026-10-31T20:42:02Z. Se inspeccionó el esquema de `neondb` y la base separada `custodia_b2_e2e`; solo se consultaron metadatos/agregados.
- **Resultado:** una sesión en la ventana 20:29–20:30 con 264 revisiones únicas; 264 filas tienen texto y snapshot no vacíos (769,749 caracteres acumulados). No se leyó su contenido. Estado `checkpoint`, `total_partes=0`, cero filas de audio/MP3/historial, cero `volcado_id` y cero `volcado` asociado.
- **Discrepancia:** por `dictado_checkpoint.client_at`, este snapshot devuelve 2 sesiones/268 checkpoints después de las 17:08 (una de 264 y otra de 4), no C014 7/1,038. No se sustituyó el corte C014; se requiere reconciliar fuente y criterio.
- **Evidencia:** [CUSTODIA-03-CANDIDATO-TEXTO-NEON-SNAPSHOT-20261107.md](evidencias/CUSTODIA-03-CANDIDATO-TEXTO-NEON-SNAPSHOT-20261107.md), blob `9bfaac04eb2aff22cb212de1ca5c90fc4494d867`, commit `25928d9357333628b0f4f65d77124eca87bf1d87`.
- **Límites:** no se consultó el contenido de `texto` ni `snapshot`, no se descargó audio, no hubo lectura física de B2/Vercel Blob, no se escribió ni modificó el DB. La copia de `neondb` proviene de datos de main y puede incluir datos reales; el nombre de rama no la convierte en datos sintéticos.
- **Estado:** candidato de texto localizado; identidad NO CONFIRMADA; recuperación NO EJECUTADA; audio no observado en las relaciones consultadas. El catálogo de la UI y la recuperación productiva continúan pendientes.
- **Siguiente acción:** cotejar el contenido del candidato con el dictado esperado bajo acceso/autoridad del propietario; si coincide, restaurar a destino separado con lectura de vuelta, preservando el original. En paralelo revisar físicamente B2/Blob si el acceso no productivo autorizado está disponible.


### Ciclo CUSTODIA-04 · reparación candidata de archivado · 2026-11-07

- **Entrada literal del operador:** `Si. Necesito que reparemos el error que reporte ayer, del incidente que impide archivar registros nuevos`.
- **Fuente del error:** original parcial `originales/ChatGPT-CUSTODIA-20261106-1424.txt`; el mensaje de rechazo está en la UI de Dictado antes del POST `/api/dictado`. La cita conserva la forma «Cora» del operador; el texto de UI localizado usa «Khora».
- **Diagnóstico:** una subida fallida queda en `pendingUploadsRef`; la versión previa de `guardar()` no drenaba toda la cola de reintentos antes de evaluar la integridad. Defecto de coordinación compatible con el síntoma; causa runtime de la sesión real NO DETERMINADA.
- **Implementación:** rama `fix/custodia-04-archive-retry-20261107-g8`, creada sobre main `3c35c0f`. Cuatro archivos: IngresoWorkspace, IngresoView, spec E2E de audio por partes y regresión unitaria. Contenido de los cuatro blobs cotejado idéntico al commit localmente validado `55449a08719f04982dbfceb15ec28f43c7b68118`.
- **PR [#355](https://github.com/SeryMente/khora/pull/355):** OPEN · DRAFT · NOT MERGED; head `2841425d6ea4aa2a43998a717c7d585be3f5084f`. Drenaje secuencial *single-flight*, guarda de archivo duplicado, revalidación, no-bypass y conservación de texto/copia local ante fallo persistente.
- **Pruebas locales previas correspondientes a blobs idénticos:** typecheck aprobado, 572/572 unitarias, UI Contract, UI Review, Playwright 3/3 y diff-check aprobados. No se atribuyen como ejecución nueva de esta rama.
- **CI de PR #355:** runs `42394103598`, `42394103601`, `42394103652`; primera tentativa: seis jobs sin runner ni pasos; reintento: seis jobs nuevos con `steps=[]` verificado individualmente. Cero pasos ejecutados en ambas tentativas; CI NUEVO NO VALIDADO. Netlify/Vercel Preview falló por restricción de plan/repositorio privado.
- **Evidencia:** [REPARACION-ARCHIVADO-20261107-PR355.md](evidencias/REPARACION-ARCHIVADO-20261107-PR355.md), blob `155b969ac17b3cd1387e3ff32876336f1d343a90`, commit `6165221c853d5a02c5274a686447779ba2c21b39`.
- **Límites:** no se hizo merge, deploy, prueba física con proveedor real, lectura de datos productivos ni diagnóstico runtime de la sesión real. PR #354 permanece abierta/divergida; no se cerró automáticamente. El candidato de texto 28-10/20:29 tampoco se leyó en este ciclo.
- **Siguiente paso inmediato de CUSTODIA-04:** conseguir runner GitHub con ejecución real o entorno local autorizado, ejecutar los gates sobre la punta de #355 y un ensayo no productivo de Blob/Neon con read-back físico. No desplegar ni fusionar sin autorización específica.


### Continuación CUSTODIA-04 · fusión y publicación de PR #355 · 2026-11-07

- **Instrucción literal:** «Retoma la publicacionde extremo a extremo de la solucion para defecto de archivo de registro de khora».
- **Original de conversación:** [ChatGPT-CUSTODIA-20261107-1157.txt](originales/ChatGPT-CUSTODIA-20261107-1157.txt); SHA-256 `7E256B9888F2A0227632D39D22B98E9BD1316548E057E83514ADE61376A93CC5`; 42,629 bytes; lectura de vuelta coincidente.
- **PR #355:** fusionada en `main`; merge commit `8489a09c03a330b85f3e31297415ada7a19fe10e`.
- **Vercel production:** deployment `dpl_HRPV5F7FteWVZquUjfZcumA52atg` READY; alias `https://khora-web.vercel.app`; HTTP 200 con pantalla OIDC. No se autenticó ni se ejecutó prueba funcional en la interfaz live.
- **Build hook:** Vercel registró aplicación de migraciones 023–029 por el hook preexistente `migrate-runtime`. Queda como efecto del deployment y punto explícito de revisión; no hubo SQL manual.
- **Validación:** local PASS para typecheck, UI Review, UI Contract, 572/572 unitarias, build webpack, E2E audio 3/3, smoke 4/4 y diff-check; Playwright focal UI 20/23 con 3 fallos en Grafo; E2E general 141 casos detenida tras timeouts; pytest/kernel/API no ejecutado; GitHub Actions sin pasos. No se declara CI verde.
- **Cierre:** parche integrado y publicado. CUSTODIA-04 continúa abierta hasta prueba autenticada de archivado, proveedor físico no productivo, lectura de vuelta y diagnóstico runtime; CUSTODIA-03/01 conservan prioridades y no se sustituyen por esta publicación.

## 12. Reinstanciación

Instrucción para una conversación futura:

> Retoma el frente transversal Custodia en SeryMente/khora, rama main. Adquiere OBJETO-CANONICO.md, CONTROL-RESPONSABILIDAD.json, LISTA-TAREAS-PROVISIONAL.md v0.17, inventario, informes de CUSTODIA-03/CUSTODIA-04 y PR #355, originales de instrucciones y Metacanon vigente. Estado: CUSTODIA-v0.21; lista provisional v0.17; inventario v0.9; informe de incidente v0.6 (ABIERTO). Responsabilidad en generación 8; alias operativo `chatgpt-custodia-01a1b6e4-2f04-777f-b243-077f98894243`, instancia `chatgpt-custodia-INSTANCE-20261107-01A1B6E4`, UUIDv7 local `01a1b6e4-2f04-777f-b243-077f98894243`; evento `CUSTODIA-TRANSFER-20261107-01a1b6e4-2f04-72c7-9f8d-f2c7e9ff9f8d`, control blob `3d0b19099089fa77b5fa89c8fac61a161df77a7f`. ID nativo no expuesto. FOL1 no ACTIVO: folios SES/CV/CY/A/B PENDIENTE/NO ASIGNADO. DUG Samantha v377 · NX-377m; Metacanon 1.28; GOW 2.17; blob `54064c8fe00f872023a455f06596061ed69062ae`; MCP-NORMATIVO DESACTIVADO. Prioridad global: CUSTODIA-03 (#1 rescate ausentes), CUSTODIA-01 (#2 catálogo visible), CUSTODIA-04 (#3 corrección sistémica). Incidente del 2026-11-06: PR #355 OPEN · DRAFT · NOT MERGED en `fix/custodia-04-archive-retry-20261107-g8`, head `2841425d6ea4aa2a43998a717c7d585be3f5084f`, rama limpia al crearla desde main `3c35c0f`; cuatro blobs idénticos a los del commit localmente validado `55449a0`. Reintento secuencial *single-flight*, bloqueo doble archivado y acción «Reintentar y archivar»; ante persistencia de fallo, no archiva y conserva texto/copia local. CI de PR #355: 6 jobs sin runner ni pasos, por lo que no se ejecutaron; no afirmar CI aprobado. La rama está ahora 6 ahead/5 behind por commits documentales exclusivos de main y modifica solo cuatro archivos de código/pruebas. PR #354 anterior sigue abierta/divergida 32 ahead/15 behind al último corte; no cerrarla ni integrarla automáticamente. Evidencia #355: `evidencias/REPARACION-ARCHIVADO-20261107-PR355.md`. No merge/deploy ni producción sin autorización específica. Causa runtime exacta de la sesión NO DETERMINADA. CUSTODIA-03: candidato textual snapshot 28-10/20:29/264 revisiones aún no leído; en este snapshot sin partes de audio, identidad no confirmada; reconciliar el corte 2/268 con C014 7/1,038 y cotejar el contenido bajo autorización del propietario. No crear CUSTODIA-05 ni reactivar CUSTODIA-02.### Reinstanciación vigente · 2026-11-09

> Retoma Custodia en SeryMente/khora, rama main. Lee este OCP CUSTODIA-v0.28, CONTROL-RESPONSABILIDAD.json (generación 11), LISTA-TAREAS-PROVISIONAL.md v0.21, índice y cinco READMEs propuestos, CUSTODIA-B2-005 con los cuatro deployments, INSTRUCCION-ARQUITECTURA-MULTIALMACEN-20261109.md, su matriz de trazabilidad y SALIDA-MODELO-CUSTODIA-ARQUITECTURA-MULTIALMACEN-20261109.md. Titularidad: alias operativo chatgpt-custodia-01a1c125-af13-79b1-87cc-f1e5fe4b0b59; instancia chatgpt-custodia-INSTANCE-20261109-01A1C125; UUIDv7 local 01a1c125-af13-79b1-87cc-f1e5fe4b0b59; evento CUSTODIA-TRANSFER-20261109-01a1c125-af13-7825-8af1-0ff35ad87b0e; control blob c29349fc4d2e07d40cd6efe583171482578db6d3. ID nativo no expuesto. Folio PENDIENTE/NO ASIGNADO; FOL1 no ACTIVO. Gobierno adquirido: Samantha v379 · NX-379m; Metacanon 1.29; Gobierno general v380 · NX-380m; GOW integrado v2.18; DUG blob cad464717c43733aa84b49f8c9c3af0875597fbd; MCP-NORMATIVO DESACTIVADO. La arquitectura multialmacén es el objetivo propuesto; no retomar B2 como único proveedor final. Presentar la secuencia para visto bueno y ejecutar solo después. No alterar producción, credenciales, SQL ni objetos fuente sin la compuerta específica. CUSTODIA-03/01 continúan abiertas. No crear CUSTODIA-05 ni reactivar CUSTODIA-02.


## 13. Persistencia y revisión
- **Autorización específica B2 Production · 2026-11-09:** se conserva A UUIDv7 local `01a1c17d-189a-7fea-a644-6be002e2c07a` en `originales/INSTRUCCION-AUTORIZAR-B2-PRODUCTION-20261109.md`, blob `533c9b957ebfce6b34552e441445215f0572c30a`. El asentimiento contextual autoriza verificar/corregir únicamente variables B2 Production por la bóveda canónica y desplegar solo tras gates completos. Lista provisional v0.23, B2-006/B2-005 e índice alineados. No se leyeron valores secretos, no se alteraron credenciales y no se desplegó. 
- **A/B y ciclo visibles · 2026-11-09:** A UUIDv7 local `01a1c138-ead3-7678-a44e-a49bb72f11de` identifica la instrucción principal preservada en «Dictado de diagnóstico, secuencia y formato»; A2 UUIDv7 local `01a1c134-2125-7263-b011-14bc36a10d03` identifica la corrección final verbatim; ambas en `originales/INSTRUCCION-ARQUITECTURA-MULTIALMACEN-20261109.md` (blob `6558dcc1a537d2ef8f2fa33db4a726c1456e1806`); B UUIDv7 local `01a1c134-2125-75e8-9c39-16a74610d034` identifica `originales/SALIDA-MODELO-CUSTODIA-ARQUITECTURA-MULTIALMACEN-20261109.md` (blob `549a84983f0e36c5d4312f7232f41d553e837812`); ciclo UUIDv7 local `01a1c134-2125-70ac-847f-18058ba4b884`. La matriz de trazabilidad `evidencias/TRAZABILIDAD-INSTRUCCION-ARQUITECTURA-MULTIALMACEN-20261109.md` tiene blob vigente `0566a95357b819df0ff2e27ac45e8e690e39a296`. Ningún UUID local es folio CV/CY/A/B ni ID nativo; FOL1 sigue inactivo.

- **2026-11-09 · CUSTODIA-RETOMA-ARQUITECTURA-MULTIALMACEN · CUSTODIA-v0.28:** se añade la huella de lectura de vuelta de la matriz completa de trazabilidad y se distingue A principal/A2 correctiva/B; la secuencia permanece propuesta. Solo documentación; sin cambio de código o producción.
- **2026-11-09 · CUSTODIA-RETOMA-ARQUITECTURA-MULTIALMACEN · CUSTODIA-v0.25:** responsabilidad transferida gen. 10→11 y control releído; se preserva la instrucción multialmacén; se registran el fallo de preflight B2 y los límites del diagnóstico; se incorpora secuencia propuesta en tareas provisionales v0.21, pendiente de visto bueno. No se modificó código ni producción.
- **2026-11-07 · CUSTODIA-04-REINTENTO-CI-PR355 · versión 0.21:** se registró que UI Quality, CI y khora-ok/gate se reintentaron y volvieron a terminar sin pasos ejecutados (`steps=[]` en seis jobs); se mantiene NO DETERMINADA la causa del no-arranque. La PR #355 sigue OPEN · DRAFT · NOT MERGED. La evidencia fue actualizada y leída de vuelta. El cambio documental no altera código ni producción.

**Versión actualizada en el ciclo documental anterior:** CUSTODIA-v0.30. Esta revisión registra la autorización contextual B2 Production y actualiza la referencia a la lista provisional v0.23; no declara pruebas ni recuperación completadas. Las entradas históricas posteriores preservadas no se reescriben. Se documentó el reintento de GitHub Actions sin pasos ejecutados, se actualizó la evidencia de CUSTODIA-04 y se conservó el estado DRAFT/sin merge; la responsabilidad documental/operativa de generación 8 continúa vigente. No se modificaron código, base de datos, objetos productivos, credenciales, proveedor ni despliegue.

- **Núcleo único:** frentes/custodia/OBJETO-CANONICO.md.
- **Control único:** frentes/custodia/CONTROL-RESPONSABILIDAD.json.
- **Original aprobado:** frentes/custodia/originales/PROPOSITO-OPERADOR-2026-10-28.md.
- **Control de responsabilidad tras el relevo C009 (referencia histórica):** frentes/custodia/CONTROL-RESPONSABILIDAD.json; blob `cc6f80b69834c64188240960f447592af0b943a8` (generación 3).
- **Control de responsabilidad anterior a C013:** frentes/custodia/CONTROL-RESPONSABILIDAD.json; blob `3731c8b5f7cdded5f3406e446369779771f20af5` (generación 4).
- **Control de responsabilidad tras C013 (histórico):** blob `1917f056e8fc084f2f6f023ebf73e167e8a41467` (generación 5; commit `97700994b72ce0f06f0b17c1b848a42f610e82e2`).
- **Control de responsabilidad vigente tras la retoma:** blob `3d0b19099089fa77b5fa89c8fac61a161df77a7f` (generación 8; commit `610b71c82e1795ae87ada1229cb2c28750218794`). Read-back JSON, alias, instancia, UUIDv7 local, evento, titular anterior gen. 7, alcance y folio pendiente cotejados. Blob previo gen. 7: `7623e2ffbcd2b656d029faa56ea372d565c30a92`.
- **Identidad local y evento de transferencia:** conversación UUIDv7 `01a18f86-42c3-7f11-9855-172eb95c2eea`; evento UUIDv7 `01a18f85-d775-7709-ac68-c295baedd694`; alias operativo `chatgpt-custodia-INSTANCE-20261030-01A18F85`. Ninguno es ID nativo ni folio FOL1.
- **Foliación:** registro maestro `ambitos/gestion-conversacional/REGISTRO-MAESTRO-FOLIACION.json`, blob `b93cbef77f2fa1a6e4290ae8177e957a1616e47b`, estado `PREPARADO_PENDIENTE_ACTIVACION_IPZ`; esquema blob `c1d891b445bb955ea8775a6d8d0542850b3800ce`. No asignar folios CV/CY/A/B ni de sesión mientras FOL1 no esté ACTIVA.
- **Autorización C013:** literal visible `Si`, respondido a la pregunta explícita de transferencia de responsabilidad documental desde generación 4 a esta conversación. La autorización y su alcance están asentados en el control y en la crónica; no se creó un documento lateral adicional.
- **Original literal de autorización de C012:** frentes/custodia/originales/INSTRUCCION-TRANSFERENCIA-RESPONSABILIDAD-2026-10-29-C012.md; contenido exacto `Si`; blob `e267321d2cc295d4c80ac5c7c0405bc7bbfaaa15`, commit `9b6fb4c014a4c5ab83f401eac85cb1f665559149`.
- **Original de la autorización del relevo:** frentes/custodia/originales/INSTRUCCION-TRANSFERENCIA-RESPONSABILIDAD-2026-10-29.md; blob `240a27710d1de76fd9a5eeeb9ce97fdb6b987104`, commit `9fb5bd3a03158e1435009153c38be489c901c155`.
- **Lista auxiliar provisional de tareas (anterior):** v0.11, blob `9bd90fb79ef767dfbe4214e35ace7150c34bc6bc`.
- **Lista auxiliar provisional anterior:** v0.12, blob `1edc4ae9f4c1c856a208f043e7df5dac07c0a5dc`.
- **Lista auxiliar provisional vigente:** frentes/custodia/LISTA-TAREAS-PROVISIONAL.md v0.17, blob `609908c697103e1bd6463b506e739631c872476e`; commit `e164140f4599a2f84abb2f8cf119620dfd6beef3`. Read-back literal confirmó PR #355, cambio de archivado, runners ausentes y prioridades CUSTODIA-03 → CUSTODIA-01 → CUSTODIA-04.
- **Inventario provisional de hallazgos:** frentes/custodia/evidencias/INVENTARIO-RECUPERABILIDAD-INGRESOS.md (v0.9, blob `c14900bb0d594b3d07199de3963e341718f1677c`).
- **Informe provisional del incidente de dictado ausente y conteo 40→20:** frentes/custodia/evidencias/INCIDENTE-DICTADO-AUSENTE-Y-CONTEO-40-20-2026-10-28.md (v0.6, blob `a59c32b54a9e44df2c8bc29ea30ba9d143a1a029`). El incidente sigue abierto; en C010 no se obtuvo evidencia nueva del registro productivo concreto.
- **Salida visible del ciclo C007:** frentes/custodia/originales/SALIDA-MODELO-CUSTODIA-IMPLEMENTACION-PARCIAL-2026-10-28.md (blob `8ef201f99dc23a00e092ee5f78788bb8692f4e05`).
- **Salida visible del ciclo C008:** frentes/custodia/originales/SALIDA-MODELO-CUSTODIA-VALIDACION-INTEGRACION-2026-10-28.md (blob `02c381efd204379913c664daf695138731ad9ebb`).
- **Salida visible del ciclo C009:** frentes/custodia/originales/SALIDA-MODELO-CUSTODIA-REANUDACION-2026-10-29.md (blob `7938406dfb94a1f579d8a9103571f33aad3eff65`).
- **Salida visible del ciclo C010:** frentes/custodia/originales/SALIDA-MODELO-CUSTODIA-REANUDACION-TECNICA-2026-10-29.md (blob `944f4b26239502a81b751269b6a6a4e8554b326c`).
- **Salida visible del ciclo C011:** frentes/custodia/originales/SALIDA-MODELO-CUSTODIA-REVISION-PR-339-2026-10-29.md (blob `ad20e25da30d888dc60429b93272278a4a375074`).
- **Salida visible del ciclo C012:** frentes/custodia/originales/SALIDA-MODELO-CUSTODIA-TRANSFERENCIA-2026-10-29-C012.md (blob `a1b7f3734111b224802900723f92c9ece9ec26de`, commit `f95fa0be35c2e5ad8983fabcb9aa0611268b6b25`).
- **Original e informe de retoma 2026-11-06:** frentes/custodia/originales/ChatGPT-CUSTODIA-20261106-1424.txt; blob `c1cb21131cc4576a4787bdb5fc76bcb978295610`; instrucción textual parcial preservada y análisis estático, no exportación nativa completa.
- **Registro de transferencia 2026-11-07:** frentes/custodia/originales/CICLO-TRANSFERENCIA-CUSTODIA-20261107.md; blob `45a16812148dc0b63c78cf08ba9ab37680e6e6b9`, commit `a7f7dcd1026cccf1f2e708a4bc97e2be90a414fa`; entrada literal «Si» y salida visible verificadas por read-back.
- **Seguimiento remoto de PR #354:** frentes/custodia/evidencias/SEGUIMIENTO-PR354-RECONCILIACION-20261107.md; blob `9f986a773dcd55bb922d13a9ad8aa6517133d010`, commit `319b24df61065026c4094192cb8a5fb790a11e3c`; read-back exacto, conserva comparación de ramas, rutas solapadas, runs/jobs CI y límites de validación.
- **Evidencia CUSTODIA-03 · candidato textual snapshot Neon:** frentes/custodia/evidencias/CUSTODIA-03-CANDIDATO-TEXTO-NEON-SNAPSHOT-20261107.md; blob `9bfaac04eb2aff22cb212de1ca5c90fc4494d867`, commit `25928d9357333628b0f4f65d77124eca87bf1d87`; lectura de vuelta exacta; conserva esquema y agregados sin transcripciones, URLs, IDs de sesión ni contenido personal.
- **Evidencia CUSTODIA-04 · reparación del archivado PR #355:** frentes/custodia/evidencias/REPARACION-ARCHIVADO-20261107-PR355.md; blob `155b969ac17b3cd1387e3ff32876336f1d343a90`, commit `6165221c853d5a02c5274a686447779ba2c21b39`; lectura de vuelta exacta, preserva código, tests, IDs CI y límites.
- **Instrucción original de reordenamiento 2026-11-06:** frentes/custodia/originales/INSTRUCCION-REORDENAMIENTO-PRIORIDAD-RECUPERACION-20261106.md; blob `deb8a1176ea2cbdd38ebaf9c48e59bad05cd1b2a`; lectura de vuelta literal cotejada.
- **Instrucción original del incidente:** frentes/custodia/originales/INSTRUCCION-INCIDENTE-DICTADO-AUSENTE-2026-10-28.md (blob ea683e89590d33d5fdf32feadc00629b0d0eae20).
- **Instrucción original de ampliación de tareas:** frentes/custodia/originales/INSTRUCCION-AMPLIACION-TAREAS-RECUPERABILIDAD-2026-10-28.md (blob 0d4edd36ef1611334e6438fe6048b590c08fc7a2).
- **Original de la instrucción de inventario:** frentes/custodia/originales/INSTRUCCION-INVENTARIO-RECUPERABILIDAD-INGRESOS-2026-10-28.md (blob 357f3c1cc9081a47f47dc3fa0b838e8f8eeed5a5).
- **Salida visible previa preservada:** frentes/custodia/originales/SALIDA-MODELO-CUSTODIA-ANTERIOR-RECUPERABILIDAD-INGRESOS-2026-10-28.md (blob c5feb1e2ac4454dfe60898489f5b7612bc91646a).
- **Original de la instrucción de tareas:** frentes/custodia/originales/INSTRUCCION-PENDIENTES-2026-10-28.md.
- **Salida visible del ciclo 2:** frentes/custodia/originales/SALIDA-MODELO-CUSTODIA-CICLO-2-2026-10-28.md.
- **Salida visible final del ciclo 3:** frentes/custodia/originales/SALIDA-MODELO-CUSTODIA-INVENTARIO-2026-10-28.md; blob leído de vuelta 1f08bf95772e20828d0dc7373bfd2c70c1747198, commit de última escritura bf5899f16e2052e3ba0141410f96102f9050cf70.
- **Salida visible final del ciclo 4:** frentes/custodia/originales/SALIDA-MODELO-CUSTODIA-INCIDENTE-2026-10-28.md; blob f7d6e5d9819832a90e3e97d2c767a9f314b8cb91; commit 61992cdfae46ac08b84260bc2c47197fac144db4.
- **Salida visible final del ciclo 5:** frentes/custodia/originales/SALIDA-MODELO-CUSTODIA-AMPLIACION-TAREAS-2026-10-28.md; blob `3f375859b2e51af54dd53d22f998a1301e2c34f7`; commit `d74918ad111c5c3327544f61a37abbc4a1ee05f2`.
- Las rutas de arriba no constituyen un segundo almacén de producto; son la base documental del frente.
- Tras cada ciclo: leer de vuelta los archivos modificados; comparar el propósito con el original aprobado; verificar el JSON; registrar el SHA real del archivo y el commit real; revisar el diff; no fijar hashes autorreferentes inventados.
- Revisar el Metacanon central y la rama main antes de cada ciclo material. La fuente adquirida en C005 (Samantha v358 · NX-358m, Metacanon 1.23, GOW v2.7, blob 89a28e4d05f5baab9c4b86abdb9fbfc532690c75) queda como antecedente histórico. La fuente revalidada en C009 es Samantha v359 · NX-359m, Metacanon 1.24, GOW 2.8, blob b2ff2845a5a99dc4ce3cafafc4f8e43607d48145. Si la fuente o alguna evidencia no está disponible, declarar exactamente qué no se verificó y bloquear solo las decisiones que dependan de ello.
- No crear otros controles ni estados vivos competidores. Los originales y evidencias pueden ser artefactos congelados, no una segunda fuente de estado.
- **Próximo paso prioritario vigente:** bajo navegador Khora de la cuenta propietaria y bóveda desbloqueada, abrir el candidato de 20:29 y cotejar sus 264 revisiones con el dictado esperado. Si coincide, preparar restauración en destino separado y lectura de vuelta; no alterar la fuente. Después continuar por las fuentes B2, Vercel Blob, IndexedDB y Gmail si está disponible. CUSTODIA-01 sigue en segundo lugar. CUSTODIA-04 conserva solo un paréntesis read-only para cotejar el error de archivado si no interrumpe el rescate.


## 14. Procedimiento transferido · Persistencia B2 con Master Application Key

Se incorpora [GUIA-PERSISTENCIA-B2-MASTER.md](GUIA-PERSISTENCIA-B2-MASTER.md), procedimiento recomendado para que Khora replique con baja fricción la prueba de persistencia ejecutada en EP. La guía prescribe una cuenta Backblaze B2 exclusiva de Khora y el uso de su Master Application Key (`keyID` + `applicationKey`), sin crear Application Keys individuales; caché de autorización aislada; preflight de bucket de solo lectura; smoke test sintético; descarga y comparación SHA-256; e integración dual B2/Blob legacy en ramas y entornos no productivos.

**Nota de experiencia EP:** autenticación no equivale a persistencia; la prueba mínima debe incluir GET del bucket, subida, lectura de metadatos con el campo real `size`, descarga y SHA-256 recalculado. El CLI empaquetado puede fallar al extraer runtime si el disco temporal está lleno. No reutilizar cuenta, credenciales ni caché de EP. La Master Key puede tener permisos amplios en toda su cuenta: bucket/prefijo son límites operativos, no restricciones técnicas de la clave.

**Estado y autorización:** esta incorporación es documental. No se creó cuenta B2 de Khora, no se guardaron credenciales, no se cambió bucket, configuración, selector de proveedor, código, producción ni objetos fuente. El alcance de CUSTODIA continúa limitado a ramas y entornos aislados no productivos; las exclusiones vigentes permanecen intactas. La guía no modifica el orden prioritario CUSTODIA-03 → CUSTODIA-01 → CUSTODIA-04 ni certifica la migración.


### Retoma y diagnóstico vigente · 2026-11-09 · CUSTODIA-v0.34

- **Nueva instrucción A:** [INSTRUCCION-RETOMA-CUSTODIA-20261109.md](originales/INSTRUCCION-RETOMA-CUSTODIA-20261109.md), UUIDv7 local `01a1c193-eccc-78ad-bcb1-a7f102ff4733`. Conserva literalmente la orden de retomar y remite al paquete histórico original A/A2/B ya persistido, sin crear una copia divergente del material previo.
- **A original leída de vuelta:** [INSTRUCCION-RETOMA-CUSTODIA-20261109.md](originales/INSTRUCCION-RETOMA-CUSTODIA-20261109.md), blob `d6923cccb1d947e38caeee79dc3c0d830f2a2b66`; literal de entrada cotejado.
- **Evidencia operativa leída de vuelta:** [DIAGNOSTICO-B2-PRODUCTION-20261109.md](evidencias/DIAGNOSTICO-B2-PRODUCTION-20261109.md), blob `03eebd12aef2de35720b2b0c5e196e8684cf7723`.
- **Salida visible B leída de vuelta:** [SALIDA-MODELO-RETOMA-CUSTODIA-20261109.md](originales/SALIDA-MODELO-RETOMA-CUSTODIA-20261109.md), UUIDv7 local `01a1c193-eccc-7302-a7bd-99135476b8e4`, blob `292c823e685bb84dc97b083cce9adb2cb86b92df`.
- **Tareas P0 leídas de vuelta:** B2-006 blob `8bcc2df6d3b964a95aff9aebcaacff47b973d9b1`; B2-005 blob `92109c742fbf49952740ad8c366cc499fec6ecd3`. Lista provisional v0.24 blob `919f49d8401592270cb67f55b3cd75595e0bbea9`; índice blob `541905b2b5f84d170df9e705ccf7851d8b63fd59`.
- **Matriz de trazabilidad leída de vuelta:** [TRAZABILIDAD-INSTRUCCION-ARQUITECTURA-MULTIALMACEN-20261109.md](evidencias/TRAZABILIDAD-INSTRUCCION-ARQUITECTURA-MULTIALMACEN-20261109.md), blob `a212aeaa8dbcf571d948abb3cd5d658df2cb2d9f`; corrige formato de tabla y agrega addendum con la nueva entrada A/B.
- **Resolución del endpoint:** el inventario actual vuelve a mostrar un dispositivo PC-14 en línea; su device ID corresponde a la instancia que previamente se identificó como perfil `PC 13`. Conforme al candado de perfil, no se operó sobre ella. PSK14 no quedó vinculado a una instancia distinta y autorizada; no se accedió a PC10.
- **Estado técnico:** PR #355 está MERGED y la corrección cliente de reintento está en main; PR #362 sigue OPEN · DRAFT · NOT MERGED. Los deployments consultados muestran que el transporte S3-compatible anterior no acreditó roundtrip, mientras el transporte nativo falló en autorización B2. Production no se declara restaurada.
- **Variables:** el inventario Vercel Production muestra solo los nombres heredados `KHORA_B2_KEY_ID` y `KHORA_B2_APPLICATION_KEY`, además de selector, preflight, bucket name e ID. No se observan las variables canónicas `KHORA_B2_MASTER_APPLICATION_KEY_ID` y `KHORA_B2_MASTER_APPLICATION_KEY`. Los valores no se descifraron. El código prioriza los nombres canónicos y después admite los heredados como fallback.
- **Bóveda:** el operador informa que EP Vault permanece abierto y que las notas efímeras contienen Key ID y Master Application Key. No se ha leído ni promovido ese material. PC10 se descarta expresamente como sesión efímera antigua. La referencia «PSK14» aún debe vincularse a un dispositivo y perfil efectivos permitidos antes de operar.
- **Secuencia y límites:** B2-006 permanece como primer hito P0; B2-005 como cierre diagnóstico/verificación residual; luego B2-007, RES-001 y RES-002. No se cambia código de autenticación, variables, bucket, Neon, SQL, merge, deploy ni alias productivo en esta retoma.
- **Ciclo local:** `01a1c193-eccc-77e3-a7f7-4c29b0de0df0`. **B local:** `01a1c193-eccc-7302-a7bd-99135476b8e4`, persistida y leída de vuelta. Son identidades locales, no folios globales. FOL1 no está ACTIVO; folios CV/CY/A/B: PENDIENTE/NO ASIGNADO.
- **OCP CUSTODIA-v0.32:** leída de vuelta antes de registrar B; esta revisión v0.33 registra el blob final de B, la matriz, la lista v0.24 y el índice actualizado.


### Intento urgente de transferencia a bóveda fila4 · 2026-11-09 · CUSTODIA-v0.34

- **Nueva instrucción A:** [INSTRUCCION-TRANSFERENCIA-EPVAULT-FILA4-20261109.md](originales/INSTRUCCION-TRANSFERENCIA-EPVAULT-FILA4-20261109.md), UUIDv7 local `01a1c19d-259d-7348-ab19-4ba87044a8d8`.
- **Salida visible B:** [SALIDA-MODELO-TRANSFERENCIA-EPVAULT-FILA4-20261109.md](originales/SALIDA-MODELO-TRANSFERENCIA-EPVAULT-FILA4-20261109.md), UUIDv7 local `01a1c19d-259d-7afb-b310-e259a5d77f9d`.
- **Endpoint fuente observado:** PC-14 apareció Online (device ID `4fc35a07-2192-4b88-81ec-96cb450d565e`). Una ejecución de identidad no destructiva devolvió `PC-14\PC 13`, perfil `C:\Users\PC 13`; no devolvió `CENTRAL\fila4`.
- **Conector remoto:** la llamada posterior informó cuota mensual de Desktop Commander agotada y llamadas pausadas; el servicio instruyó no reintentar ni reconectar. No se repitieron llamadas una vez recibido ese mensaje.
- **Secretos y bóvedas:** las notas efímeras no se leyeron. No se extrajeron, imprimieron ni copiaron claves. No se escribió ninguna variable en la bóveda destino fila4; no hubo read-back. No se modificaron variables Vercel ni se ejecutó preflight B2.
- **Estado:** la instrucción de transferencia está recibida, pero su ejecución está **BLOQUEADA POR DISPONIBILIDAD DEL CONECTOR** y la persistencia en fila4 es **NO EJECUTADA / NO VERIFICADA**. No afirmar que los valores ya estén guardados.
- **Siguiente paso exacto:** resolver el límite de uso en el panel de Desktop Commander sin reintentar el conector mientras esté pausado; disponer de una sesión operativa con identidad efectiva `CENTRAL\fila4`; completar la extracción segura, promoción variable-a-variable y read-back cifrado en esa bóveda. Después importar únicamente las dos variables canónicas y ejecutar el preflight de solo lectura.
- **Ciclo local:** `01a1c19d-259d-7d30-b6df-67e4257d5f35`; A/B son UUIDv7 locales, no folios oficiales. FOL1 permanece INACTIVO; CV/CY/A/B PENDIENTES/NO ASIGNADOS.

## Retoma operativa verificada · 2026-11-09 · PC-7 / Vercel Production

- Backblaze B2: autenticación Master Key KHORA, identidad del bucket privado y lectura de configuración SSE-B2 verificadas desde Production por el preflight.
- Transferidas desde EP Vault las dos variables canónicas `KHORA_B2_MASTER_APPLICATION_KEY_ID` y `KHORA_B2_MASTER_APPLICATION_KEY`; read-back de metadatos Vercel confirma una entrada de tipo `sensitive` en Production para cada nombre. Los valores no se revelaron.
- Deployment Production `dpl_6hUVD7LBXqtmnaMw2nfH2wwyrHUp`, commit `dd9527a223f65e7af834b042d51f716296151bf2`, estado `READY`; preflight `native_auth`, `master_key`, `bucket_identity`, `bucket_private` y `sse_b2_default`: PASS. URL: `https://khora-r25tmr78o-victorhugotorresmendez-8991s-projects.vercel.app`.
- Para este build se aisló temporalmente el comando y se omitió `migrate-runtime.mjs`; el Build Command original se restauró en la configuración del proyecto después de iniciarse el build. No se ejecutó SQL ni backfill de Neon en este ciclo.
- La ruta de código de nuevas escrituras usa `putEncryptedObject` (B2-only y fail-closed), y quedó desplegada; el archivado E2E real con sesión propietaria, vínculo/manifiesto y recuperación tras recarga permanece pendiente. Por tanto, la capacidad productiva está preflight-validada y desplegada, pero la aceptación funcional de archivo no está certificada.
- No se ha iniciado el backfill histórico Blob→B2 ni se ha cambiado ninguna referencia Neon. Los originales Blob siguen sin borrarse.


### Antecedente histórico · corte del 2026-11-10 · persistencia nueva B2 y plan de backfill (SUPERSEDIDO para ejecución)

**Resultado positivo, limitado a una captura real:** la última sesión reportó un registro de 10,052 caracteres, SHA-256 con prefijo `d69033c4` (hash completo informado: `d69033c4876d82a64aa6adc5182c51dab0cd2d02f83a79155de35b970c4704ce`), con 191 partes de audio. La inspección de base de datos comunicada en esa sesión reportó 191/191 partes con destino al bucket `khora-userdata-ecea4187`, metadatos de tamaño/SHA y marca de verificación, 15,617,130 bytes y cero faltantes; estado de registro `en_revision`. Esto constituye evidencia reportada de que la ruta de nuevas escrituras ya archivó una captura real en B2.

**Límites de aceptación:** no se repitió en este ciclo un GET manual independiente ni se verificó la recuperación desde la aplicación tras recarga. No elevar el resultado a certificación general del producto ni cerrar CUSTODIA-B2-006 hasta obtener ese read-back de recuperación. La inspección y los datos descritos proceden de la sesión anterior, no de una nueva consulta de producción en esta actualización.

**Plan anterior de migración histórica — DIFERIDO, NO EJECUTAR:** los conteos read-only reportados en Neon main (624 URLs Blob en `dictado_audio_parte`, 15 en `dictado_mp3`, 15 en `dictado_mp3_historial`, 37 en `volcado.audio_url` y 248 referencias dentro de JSONB; 186 sesiones) describen una línea base histórica, no una tarea activa ni un mandato para tocar Neon. Los conteos son referencias y no equivalen a objetos físicos únicos. También se reportaron 1,360 filas de audio, 1,158 sin `volcado_id`; no clasificarlas como huérfanas por ese dato.

**Diagnóstico técnico del plan anterior — SOLO HISTÓRICO:** en el corte anterior no había inventario físico completo ni copia Blob→B2; también se habían identificado pendientes en el ledger y el reconciliador `updateReferences()`. Esos trabajos pertenecen a la migración diferida. No se corregirán ni ejecutarán ahora porque no se harán cambios SQL/JSONB ni backfill en esta fase.

**Custodia de origen:** Vercel Blob se mantiene intacto. No se ha copiado ningún objeto histórico físico en este corte, no se han cambiado referencias Neon y no se han eliminado originales.

**Secuencia actual (vigente desde la decisión híbrida):** (1) completar pruebas del estado Blob legacy por archivo y el aislamiento de texto/checkpoints; (2) demostrar que cada nueva escritura B2 realiza GET/read-back físico con longitud/SHA-256 coincidentes y no cae a Blob; (3) validar sesión mixta y recuperación autenticada tras recarga; (4) publicar únicamente el commit cuyo build, typecheck y pruebas hayan pasado. No hay un paso activo de migración histórica, ledger o reconciliación de referencias.


## Corte de ejecución verificado · 2026-11-10 · bloqueo de lectura del origen Blob

**Inventario físico:** Vercel store `khora-audio` (`store_VyX9EI8q6DKhp4RV`), conectado a `khora-web`, región `iad1`, acceso `public`. Metadatos del proveedor devuelven `limits-exceeded-suspended`, `billingState=suspended`, `usageQuotaExceeded=true`, `count=636`, `size=1,010,497,194`. El listado paginado llegó al cursor final: 636/636 objetos en una página.

**Lectura de origen:** cinco objetos probados vía SDK `@vercel/blob get()` y cinco vía URL pública/CDN directa. Ambas rutas terminaron 0/5 lecturas satisfactorias con `blob_read_forbidden`; bytes descargados=0. Esto confirma que el inventario de metadatos está disponible, pero el proveedor bloquea GET de contenido mientras el store está suspendido. No se ha podido verificar ningún hash de origen ni iniciar transferencia.

**Estado físico:** objetos descargados=0; copias B2 históricas=0; copias con GET/read-back B2=0; manifiesto físico de backfill=0; referencias Neon actualizadas=0; originales Blob borrados/sobrescritos=0. Las pruebas de diagnóstico no hicieron escrituras a Blob, B2 o Neon.

**Production:** `dpl_6hUVD7LBXqtmnaMw2nfH2wwyrHUp` continúa `READY` en `main`; Secrets B2 maestros continúan presentes como `sensitive`. Los deployments Preview de diagnóstico fueron cancelados después de registrar los probes y no se promovieron. El Build Command original del proyecto se restauró a `if [ "$VERCEL_ENV" = "production" ]; then node --import tsx scripts/preflight-object-storage.ts && node scripts/migrate-runtime.mjs; fi && next build --webpack`.

**Dictamen y acción desbloqueante:** el bloqueo es externo a KHORA/B2/RDC/Neon: Vercel suspende el store por cuota e impide leer los bytes. Requerir reactivación temporal de solo lectura/exportación del store existente `khora-audio` o una vía oficial de exportación. No se obtuvo `blockedUntil`, por lo que no se asigna fecha de recuperación. No crear store sustituto ni retirar el origen. Tras reactivación: repetir cinco lecturas de muestra, ejecutar copia idempotente a B2 con tamaño/SHA-256/read-back por objeto, y solo después reconciliar referencias en Neon bajo las compuertas de ledger, transacción, conteo JSONB e idempotencia.

**Identidad operativa vigente (aclaración directa del operador, 2026-11-10):** la única conexión RDC accesible se utiliza como canal operativo. `CENTRAL\\MantenimientoRCI` es la cuenta de elevación y operación RDC; `CENTRAL\\fila4` es el usuario/perfil propietario del entorno. Todo repositorio, archivo, temporal, log y artefacto de trabajo se materializa en rutas absolutas bajo `C:\\Users\\fila4`. No usar el perfil MantenimientoRCI como workspace, no falsificar `USERPROFILE` y no suplantar procesos como fila4. Esta aclaración supersede los supuestos históricos de una terminal RDC fija; las referencias históricas se conservan solo como antecedentes de sesión.


## Publicación de persistencia híbrida en Production · 2026-11-10 · CUSTODIA-v0.43

- **Integración:** commit `f0224c1368fb15a3452335a44305c6efa85eef79` en `main`, mensaje `feat(custodia): B2-only new writes with legacy Blob status`. La rama de trabajo contiene la implementación; el commit de `main` integra código y actualización de tareas.
- **Deployment Production:** `dpl_6M6ebaAvNPpAtRspfX5QhffEJvVJ` · estado `READY` · target `production` · región `iad1`. Alias canónico: https://khora-web.vercel.app. Alias de main: `khora-web-git-main-victorhugotorresmendez-8991s-projects.vercel.app`.
- **Preflight B2 real de solo lectura:** `native_auth=PASS`, `master_key=PASS`, `bucket_identity=PASS`, `bucket_private=PASS`, `sse_b2_default=PASS`. El log confirma `read_only_gate=PASS`: no se cambiaron objetos, configuración del bucket, CORS, credenciales ni datos fuente.
- **Build Production:** comando específico `node --import tsx scripts/preflight-object-storage.ts && next build --webpack`. Next.js compiló, terminó TypeScript y generó 78/78 páginas. No se incluyó `migrate-runtime.mjs`; no se ejecutaron migraciones SQL ni escrituras Neon.
- **Validación Preview del código de aplicación:** deployment `dpl_BRpotkjuVVSD2xfJ2HV9AfDZrM1q` READY para SHA `9c171f798c03a24246b6fcff55c3f68a5d073cec`. La validación registrada incluye TypeScript, UI Contract, cuatro suites focales (40 PASS/0 FAIL en el acta del cambio) y Next build. La suite unitaria global no quedó aprobada; sus fallos MCP/regresión no se cuentan como PASS.
- **Smoke y aceptación:** la lectura sin sesión de https://khora-web.vercel.app/ devolvió `login_required` por protección SSO. Los perfiles de navegador disponibles no registran sesión KHORA. No se ejecutó captura de usuario ni se fingió sesión. La prueba autenticada de captura → persistencia B2 → recarga → recuperación con cotejo de bytes/SHA queda PENDIENTE.
- **Custodia histórica:** Blob permanece sin migrar. No se ejecutó backfill, no se cambiaron referencias SQL/JSONB de Neon, no se borraron ni sobrescribieron originales. Los 636 objetos históricos permanecen en sus localizadores; recuperación/migración diferida hasta reactivación física de Blob y nueva autorización expresa.
- **Dictamen:** la aplicación híbrida está integrada y publicada; el preflight B2 y el build de Production pasan. CUSTODIA-B2-006 sigue EN CURSO exclusivamente por la aceptación E2E autenticada pendiente. No declarar garantía de recuperación productiva universal ni cerrar CUSTODIA-B2-006 antes de esa prueba.

## Reanudación operativa, override temporal de perfil y auditoría PR #368 · 2026-11-16 · CUSTODIA-v0.47

### Gobierno y autorización de perfil

- **Fuente normativa revalidada:** `SeryMente/metodologia/main/gobernanza/METAPROMPT-CANONICO-SAMANTHA.html`; Samantha **v400 · NX-400m**; Metacanon **1.31** (versión metodológica 1.29); GOW integrado **v2.21**; blob del DUG `eae4e4d80e4d198b3417235c1e9f218a9ab9dd8e`. §ARR fue leído íntegramente como vocabulario de entrada. Se revisaron P006, P036, P039 y Metacanon §41.2. MCP-NORMATIVO permanece DESACTIVADO.
- **Autorización directa del operador:** «Si olvidate de fila 4 por ahora». Se interpreta únicamente como excepción temporal para continuar CUSTODIA-B2-006 desde el perfil real `PC-14\\PC 13` en el dispositivo RDC PC-14. No altera la fuente normativa general, no cambia identidades y no autoriza otros perfiles/dispositivos.
- **Control de responsabilidad:** se añadió `temporary_scope_overrides` y el addendum `CUSTODIA-PC-PROFILE-OVERRIDE-20261116-01a1e5b0-32c4-7153-b094-1a986251a618`; commit `da4f8759394e96e173bab620de2df17e56fefc55`; blob anterior `50a1180157dfc0099716af28abcc251b2cae7b1f`; blob nuevo `3293192e528f004dd72e32c26a64f1fa7ec82dc2`. SHA condicional y lectura de vuelta exacta. Generación 14 se conserva.
- **Identidad y perfil Windows verificados por CLI:** `PC-14\\PC 13`; SID `S-1-5-21-1094932887-1468116028-2730151477-1002`; `Win32_UserProfile.LocalPath=C:\\Users\\PC 13`; perfil cargado; `USERPROFILE=C:\\Users\\PC 13`; `TEMP` y `TMP` dentro de la misma raíz. El directorio de trabajo actual de RDC también reside bajo `C:\\Users\\PC 13`. No se modificó `USERPROFILE` ni se utilizó `CENTRAL\\MantenimientoRCI` como workspace.
- **Herramientas verificadas:** Node `v24.22.3`; npm `11.19.1`; Git no instalado/detectado; Vercel CLI no instalada/detectada. Ninguna instalación, clonación, autenticación CLI, build, deploy o ejecución de variables se había iniciado al registrar este corte.

### Auditoría estática de PR #368 y compuerta de respaldo

- **PR #368:** `ops/checkpoint-backup-b2-prune-20261115`, HEAD observado `25eaee16cd4cfc39a236d1f75d3138ee095a99d7`, base SHA `d56391a772fde4da9dbfb5368e37ea8bb3e7e03d`, estado OPEN, sin merge y `mergeable=false` en la consulta anterior del 2026-11-16. No se integró.
- El endpoint realiza exportación ordenada, cifrado KHC2, carga multipart B2 y **read-back físico cifrado** mediante comparación de longitud y SHA-256 del objeto descargado frente al flujo cifrado enviado. Esa comprobación confirma igualdad física de los bytes cifrados; por sí sola no acredita que el objeto persistido pueda descifrarse y reconstruirse lógicamente.
- **Compuerta adicional pendiente antes de TRUNCATE:** consumir el objeto leído de vuelta desde B2, validar autenticación/tag KHC2 mediante descifrado completo, descomprimir gzip, validar estructura/manifest/trailer, contar exactamente 11,413 checkpoints y recalcular el SHA-256 del plaintext, cotejándolo con el hash de exportación. La validación debe terminar íntegramente antes de adquirir el permiso destructivo y antes del `TRUNCATE`. La ausencia de esta prueba en el PR no demuestra corrupción; demuestra que la integridad lógica del read-back aún no está acreditada.
- **Despliegues Vercel consultados:** Production en main tenía deployments READY; el Preview asociado a la rama del PR observado estaba READY para un SHA anterior `8e6ba213f4707aea545dd1c952e5c54b56c73816`, no para el HEAD actual del PR. Estos estados no prueban que el CLI local supere el límite 402 ni que `vercel deploy --prebuilt` ya pueda completarse.
- **Ejecución y datos:** no se ha desplegado el PR; no se ha cargado el respaldo de 11,413 filas a B2; no se ha ejecutado `TRUNCATE`; no se han hecho escrituras ni pruebas de escritura en Neon Production; no se ha reanudado T-05. Se conserva la barrera de no destrucción hasta lograr read-back físico y lógico verificado.

### Próximas acciones delimitadas

1. Instalar/verificar Git en ámbito de usuario bajo `C:\\Users\\PC 13` y Vercel CLI global en el mismo perfil; clonar la rama de PR #368 y comprobar HEAD exacto y estado de trabajo.
2. Vincular localmente solo el proyecto canónico `khora-web` bajo el scope `victorhugotorresmendez-8991s-projects`; usar CLI para revisar deployments, build y un deploy Preview `--prebuilt` (sin `--prod`) para observar la respuesta actual al posible 402.
3. Corregir primero la ausencia de read-back lógico y probarla localmente. No ejecutar el endpoint de respaldo ni el `TRUNCATE` hasta tener el código revisado y desplegado y las compuertas físicas y lógicas completas.
4. No materializar valores secretos, archivos `.env` ni volcados de variables; los valores sensibles no se imprimirán ni copiarán a la conversación.

## Corte de CLI Vercel y límite RDC · 2026-11-16 · CUSTODIA-v0.48

### Herramientas, identidad y repositorio local

- **Windows operativo verificado:** dispositivo RDC `PC-14`, perfil `PC-14\\PC 13`, SID `S-1-5-21-1094932887-1468116028-2730151477-1002`, perfil Win32 cargado en `C:\\Users\\PC 13`. No se modificó `USERPROFILE`; la excepción temporal de perfil sigue limitada a CUSTODIA-B2-006 y a este dispositivo/perfil.
- **Runtime:** Node `v24.22.3`; npm `11.19.1`; Vercel CLI `65.16.0`, autenticada como `victorhugotorresmendez-8991`.
- **Git:** MinGit portable `2.56.1.windows.1` en `C:\\Users\\PC 13\\AppData\\Local\\Programs\\MinGit-2.56.1`; ZIP oficial SHA-256 `4a92850b6e917da4fd010669b614b55dccf5b0ec333a534cc4be4700dfefdafd`; entrypoint `cmd\\git.exe` comprobado. Un intento con WinGet instaló Git bajo `C:\\Program Files\\Git` pese a `--scope user`; ese paquete fue desinstalado con código 0 y se verificó que `C:\\Program Files\\Git` dejó de existir. No persistió Git machine-wide.
- **Clon local:** `C:\\Users\\PC 13\\src\\khora-pr368`; rama `ops/checkpoint-backup-b2-prune-20261115`; HEAD `25eaee16cd4cfc39a236d1f75d3138ee095a99d7`, coincidente con el HEAD observado del PR #368; working tree limpio al clonar. Comparación con `main` al corte `531ea0abb9f4b3946b5f6a8fdbb7c598c7664683`: PR 12 commits adelante y 14 detrás; merge base `d56391a772fde4da9dbfb5368e37ea8bb3e7e03d`. No se fusionó ni rebasó.

### Vercel CLI y pruebas de build

- **Proyecto canónico:** `khora-web`; projectId `prj_hRN86BKITXYKTnNlp0ygVhaMwFfx`; teamId `team_QBa5UlffJWznZ8ogFfKjaGQb`; scope `victorhugotorresmendez-8991s-projects`. El enlace se cotejó contra ambos IDs. La raíz del proyecto en el monorepo es `khora-web`.
- `vercel ls` completó correctamente y devolvió despliegues Production recientes en estado `Ready`. Esto no prueba que la cuota de deploy haya sido liberada.
- `vercel build` se intentó sobre el PR. El primer intento no tenía ajustes locales y fue detenido; luego se obtuvo por API únicamente metadata no secreta de proyecto y se escribió `.vercel/project.json` en la raíz del repositorio, con read-back exacto. No se descargaron variables a archivos.
- Segundo intento: `vercel env run -e preview -- vercel build`. La CLI indicó que tres valores de tipo Secret de Preview no son transferibles al entorno local y se omitieron; el build terminó con `[BUILD_FAILED] Could not load the embedded vlt Builder graphs`. Código de salida 1. Se generó contenido diagnóstico parcial bajo `.vercel/output`, pero no se obtuvo build válido ni artefacto prebuilt aceptable.
- `vercel link` creó transitoriamente un `.env.local` de 1,439 bytes asociado al enlace; se eliminó inmediatamente sin leerlo. No se copió ni expuso ningún valor. Inventarios posteriores mostraron solamente `.env.example` versionados; `vercel env run` no creó un archivo de variables.
- **Cuota 402:** no probada. No se ejecutó `vercel deploy --prebuilt` porque el build válido requerido no se generó. No se creó deployment nuevo en esta sesión.

### Límite operativo y estado de producción

- Tras el segundo build, Remote Desktop Commander devolvió en una llamada de ejecución `No Desktop Commander device is currently online`, pese a que `list_devices` seguía reportando PC-14 como Online. No se pudo confirmar una sesión remota utilizable; queda bloqueada toda ejecución adicional en Windows hasta recuperar el canal y verificar proceso/identidad.
- **Producción sin cambios por esta sesión:** no se ejecutó `vercel env run -e production` para el respaldo; no hubo exportación de 11,413 checkpoints, gzip/cifrado KHC2 ni upload a B2; no hubo read-back de B2, `TRUNCATE`, escritura/sonda Neon ni T-05 C1-C4.
- **Próxima secuencia:** restaurar RDC y validar identidad/rutas; resolver el error VLT de la instalación/build local sin materializar Secret values ni `.env`; conseguir un build correcto; sólo entonces intentar `vercel deploy --prebuilt` Preview y registrar si la cuota 402 cede. Mantener intacta la compuerta de read-back lógico del objeto B2 antes de cualquier truncado. No fusionar PR #368 ni operar Production hasta que se cumplan todas las compuertas indicadas.

## Reintento RDC y diagnóstico confirmado del paquete VLT · 2026-11-16 · CUSTODIA-v0.49

### Recuperación del canal remoto

- **RDC vuelve a estar operativo:** una nueva enumeración reportó `PC-14` Online (device ID `251fc988-671f-43dc-921b-701534abb753`), y `start_process` terminó correctamente con salida observable.
- **Identidad efectiva comprobada en la nueva ejecución:** `PC-14\\PC 13`; SID `S-1-5-21-1094932887-1468116028-2730151477-1002`; `Win32_UserProfile.LocalPath=C:\\Users\\PC 13`, perfil cargado; `USERPROFILE=C:\\Users\\PC 13`. Runtime: Node `v24.22.3`, npm `11.19.1`. La excepción temporal del control sigue limitada a CUSTODIA-B2-006, ese perfil y ese dispositivo.
- **Autenticación Vercel revalidada:** `vercel whoami` devolvió `victorhugotorresmendez-8991`; `vercel ls` completó y enumeró deployments del proyecto `khora-web`. No se cambió el proyecto ni su configuración.
- El clone permanece en `C:\\Users\\PC 13\\src\\khora-pr368`; branch `ops/checkpoint-backup-b2-prune-20261115`; HEAD `25eaee16cd4cfc39a236d1f75d3138ee095a99d7`; working tree limpio. No se fusionó, rebasó ni actualizó el PR.

### Causa raíz del fallo VLT observada

- CLI instalada: `vercel@65.16.0`; dependencia `@vercel/cli-support@65.16.0`.
- El código del loader VLT en `dist/chunks/chunk-4CACOKMS.js` define `GRAPH_FILE=builder-graph.json.br` e `INDEX_FILE=builder-index.json`; busca cada recurso en `dist/chunks/` y `dist/builders/`.
- La instalación local no contiene ninguno de esos cuatro candidatos ni ningún archivo `.br` dentro del árbol `vercel/node_modules`. El paquete sí contiene el loader `vlt-builder-graph-XL2XRO4V.js` (531 bytes), que importa el módulo del loader y reexporta sus funciones.
- **Verificación del paquete publicado:** `npm pack @vercel/cli-support@65.16.0` produjo tarball de 3,139,086 bytes, SHA-256 `A5667B6330A8BCF2140C9B4AB5D5F9E87995670E69BCED6A5C55601EDE517EF2`; el shasum npm del tarball fue `f21f68561e5007f1e929b94bcbce722000dc8e11`, idéntico a `npm view @vercel/cli-support@65.16.0 dist.shasum`. El listado completo no contiene `builder-graph.json.br` ni `builder-index.json`. Por tanto la ausencia no proviene de una extracción incompleta del ZIP/TGZ en esta máquina: está ausente del artefacto publicado que se descargó del registro.
- Los tarballs revisados de versiones anteriores `65.15.0`, `65.14.0`, `65.12.1` y `65.3.1`, además de `65.16.1-snapshot-c7f6a2a993e4`, tampoco listaron esos assets. Degradar sin evidencia adicional no es una solución verificada.
- El reintento `vercel env run -e preview -- vercel build` volvió a fallar con `[BUILD_FAILED] Could not load the embedded vlt Builder graphs`, código 1. El aviso de tres Secret values no transferibles a local es independiente: no se escribieron a disco ni se sustituyeron.
- **Dictamen:** el bloqueo actual es reproducible y reside en el paquete de CLI publicado, no en RDC, el HEAD del PR ni el vínculo del proyecto. No generar un grafo artificial, no parchear manualmente `node_modules` y no desplegar una salida parcial.

### Cierre del intento local

- `vercel ls` continúa mostrando deployments Production recientes `Ready`; esto no prueba liberación de cuota 402.
- No se intentó `vercel deploy --prebuilt`: no existe un `.vercel/output` válido. Se eliminó exclusivamente la salida parcial generada por el intento fallido y se conservó `.vercel/project.json` con los IDs/ajustes no secretos del proyecto.
- La autenticación sigue activa; el vínculo de proyecto sigue siendo `khora-web` / `prj_hRN86BKITXYKTnNlp0ygVhaMwFfx` / `team_QBa5UlffJWznZ8ogFfKjaGQb`.
- Se limpiaron los tarballs temporales de diagnóstico. El inventario de archivos de entorno solo encontró `.env.example` ya versionados. `.env.local` continúa ausente.
- **Sin cambios productivos:** no export de checkpoints, upload B2, read-back, `TRUNCATE`, escritura/sonda Neon ni T-05. PR #368 sigue sin merge. La compuerta de read-back lógico KHC2/JSONL/manifest/count/SHA previa al truncado sigue obligatoria.

### Reanudación

1. Mantener la CLI autenticada y el vínculo canónico.
2. Esperar/publicar una versión no-snapshot de `vercel`/`@vercel/cli-support` cuyo tarball incluya los recursos `builder-graph.json.br` y `builder-index.json`; antes de instalarla, inspeccionar el tarball y cotejar su shasum con npm.
3. Repetir `vercel build`; solo si produce Build Output API íntegro, intentar `vercel deploy --prebuilt` a Preview (nunca `--prod` en esta prueba) para medir si la cuota 402 cedió.
4. No ejecutar el respaldo ni el `TRUNCATE` hasta corregir el read-back lógico y desplegar la revisión aceptada. No ejecutar T-05 hasta que Neon acepte escrituras y la revisión final esté desplegada y validada.

## Retoma documental y transferencia · 2026-11-30 · CUSTODIA-v0.50

### Conversación incorporada

- **Fuente original:** `C:\Users\PC 13\Downloads\ChatGPT-CUSTODIA-20261130-0958.md`; 2,065 líneas, 83,500 bytes; SHA-256 `1681EB00A07C57383DAB41D739B222EFBB11116ECC39BA5D903193531AFDDE71`. Original preservado sin cambios.
- **Copia sanitizada:** `frentes/custodia/originales/ChatGPT-CUSTODIA-20261130-0958-SANITIZADO.md`; 2074 líneas, 83839 bytes; SHA-256 `5037e7d9626b549280c63dd4b9758b2708ee11da28c45482bec4ef2505a72996`; Git blob `5c28fd647265dff1c739fce0234abfb0dd6fcfd1`; commit `67b707e4ec4e2c925b2702fca8c88d125c3e7b66`. Lectura de vuelta exacta verificada.
- **Sanitización:** enlace privado de la conversación, enlace/código OAuth temporal y UUID de las revisiones mínima/máxima de checkpoint. Los UUIDv7 locales de continuidad se conservaron como identificadores locales, no como IDs nativos.

### Continuidad funcional

- **Objetivo:** respaldar los 11,413 registros históricos en B2, demostrar su recuperación completa antes de ejecutar `TRUNCATE`, liberar espacio en Neon, verificar escritura sin `SQLSTATE 53100` y completar T-05 C1–C4 en Production.
- **Estado importado:** la conversación termina solicitando autorización para desplegar temporalmente el endpoint protegido en Production. Esa autorización específica no aparece concedida en la exportación.
- **Salvaguardas:** no ejecutar TRUNCATE sin read-back físico y lógico, descifrado KHC2, descompresión, SHA-256, manifiesto y conteo exactos. No se registra respaldo B2 ni truncado como ejecutados.
- **Preferencia operativa:** respuestas breves; informar en cada paso el objetivo funcional y cualquier bloqueo.

### Titularidad

Retoma documental autorizada por instrucción directa del operador del 2026-11-30; transferencia de generación 14→15 conforme a DUG Samantha v400 / NX-400m, P039. Se conserva el alcance técnico previo, sin ampliar permisos ni levantar exclusiones.


## Ciclo de continuidad · backend-only y conexión MCP · 2026-12-01 · CUSTODIA-v0.56 (rama documental)

**Estado de esta versión:** actualización del único objeto central en la rama `docs/custodia-backend-continuity-20261201`, basada en `main` `0e191959b47d14d3c9a97c476850f937de56c9fc`. Es una continuidad documental persistida en GitHub, aún no integrada a `main`; la versión vigente en `main` sigue siendo CUSTODIA-v0.55. Se mantiene esta rama para evitar que cada corte documental dispare una publicación Production de Vercel.

### Instrucción operativa vigente del propietario

- El trabajo técnico se realiza en backend y mediante el MCP de KHORA.
- No se deben ejecutar pruebas como si el operador fuera el propietario ni manipular la interfaz de KHORA para simularlo.
- No se consulta la interfaz de usuario durante el desarrollo. Cuando el backend esté terminado y listo para aceptación visual, se solicita al operador que realice esa validación.
- El único documento de continuidad del frente sigue siendo este `OBJETO-CANONICO.md`; cada ciclo añade aquí su resultado, límites y siguiente paso.
- Mantener un criterio económico: no crear deployments de prueba ni desplegar cambios documentales intermedios.

### Identidad Windows corregida

- `CENTRAL\\fila4`: usuario normal de Windows y perfil de trabajo.
- `CENTRAL\\MantenimientoRCI`: identidad administrativa para elevación.
- Ambas identidades corresponden al mismo equipo físico `PC10RCIF4EI4`; son cuentas distintas dentro del mismo equipo.
- La ruta operativa de trabajo permanece bajo el perfil de `fila4`. `MantenimientoRCI` no sustituye el perfil del operador.
- La referencia anterior a PC-14 como dispositivo propietario/autorizado queda corregida para esta retoma y no debe volver a usarse para identificar este equipo.

### Comprobaciones backend realizadas en este ciclo

**Repositorio y código**

- `main` sigue en `0e191959b47d14d3c9a97c476850f937de56c9fc`; el objeto central en `main` conserva blob SHA `3de8b6da9e06c91bcf07693c588d11c1419b3167`.
- El servidor MCP de KHORA está implementado en `khora-web/app/api/mcp/route.ts` y registra las herramientas `khora_custodia_*`.
- Las siete herramientas de Custodia son de solo lectura y se agrupan así:
  - `custodia:metadata:read`: `khora_custodia_catalogo`, `khora_custodia_archivos`, `khora_custodia_revisiones`.
  - `custodia:content:read`: `khora_custodia_leer_recuperacion`, `khora_custodia_leer_archivo`, `khora_custodia_leer_audio`.
  - `custodia:integrity:verify`: `khora_custodia_verificar_integridad`.
- El contrato de herramientas y la ruta exigen Bearer válido, scopes específicos y la identidad exacta configurada en `MCP_ALLOWED_EMAIL`. Las herramientas de Custodia no exigen `norm:turn`. Las consultas de lectura conservan filtros de propietario.
- La ausencia de herramientas `khora_custodia_*` en el registro de herramientas de esta conversación significa que el servidor MCP de KHORA no está conectado/expuesto a este chat. No demuestra que el endpoint del servidor esté caído ni que el código falte.

**Conectores disponibles en este chat**

- Disponibles: MCP de GitHub, Neon, Vercel y Desktop Commander/RDC.
- No disponible: conector/herramientas MCP propias de KHORA. No se intentó sustituirlo por Chrome ni por una sesión de usuario.

**Neon producción, lectura de solo lectura**

- Proyecto: `still-sunset-02412999`; rama productiva: `br-gentle-band-ah23rczb`; base: `neondb`.
- Rol efectivo: `khora_lector`; pertenece a `khora_custodia_reader`.
- Se confirmó lectura por columna de `session_id`, `checkpoint_text` y `checkpoint_sha256`; el rol no tiene permiso de UPDATE sobre el estado de sesión.
- Conteos actuales: 57 sesiones `checkpoint`, 57 `complete`, 93 `uploading`; `dictado_checkpoint` conserva 35 revisiones en 3 sesiones, entre 2026-11-30 20:19:21.818Z y 20:50:28.475Z.
- No se consultó ni copió texto privado descifrado. No se ejecutó DML ni DDL.

**Vercel**

- Production de `main` para `0e191959b47d14d3c9a97c476850f937de56c9fc` está en `READY`: deployment `dpl_3pTCZRrLAm7v31bfvHCwJsYP4yqf`.
- También aparece `dpl_Ct5nvT4Nbg5KXFnfZfaLixDHmFQk` en `READY` para el mismo SHA.
- No se creó, canceló ni redeployó ninguna publicación en este ciclo.

### Resultado y estado por ciclo

- **R0–R2:** preservación, backup histórico e inventario conservan el estado documentado en v0.55.
- **R3:** sigue pendiente la lectura descifrada de las 57 sesiones. El bloqueo operativo inmediato ya no se describe como un supuesto equipo PC-14 desconectado: en este chat falta conectar el servidor MCP de KHORA con la identidad propietaria y los tres scopes de Custodia.
- **R4:** las 57 transcripciones finalizadas siguen inventariadas; el cotejo de contenido descifrado sigue pendiente del MCP de KHORA.
- **R5:** las 93 sesiones en carga y sus partes siguen inventariadas; la lectura física de audio requiere las herramientas MCP de KHORA.
- **R6:** continúa parcial; falta la conciliación exacta de identidades de las 11,413 filas históricas contra Neon y los cortes preservados.
- **R7:** evidencia de escritura y read-back inmediato sigue siendo parcial; no se aceptan C1–C4 sin pruebas backend reales y persistentes.
- **R8–R10:** pendientes; no se preparó ni aplicó restauración o backfill.

### No ejecutado

No se abrió ni manipuló la interfaz de KHORA; no se inició sesión como propietario; no se usaron cookies o tokens; no se modificaron Neon, B2, Blob, ramas históricas, snapshots o referencias; no se ejecutó TRUNCATE, INSERT, UPDATE, DELETE, backfill ni restauración; no se creó deployment.

### Siguiente acción de backend

ChatGPT Free no puede registrar ni invocar directamente el servidor MCP personalizado. La alternativa operativa ya existente es emitir un Bearer manual desde KHORA y usar un cliente MCP local (MCP Inspector CLI) con los tres scopes de Custodia. El token no se comparte en esta conversación. La emisión y la primera llamada MCP requieren la acción autenticada del propietario; el asistente no debe simular esa sesión. Ver el ciclo `CUSTODIA-v0.57` añadido al final de este objeto.


## Ciclo de acceso MCP manual · 2026-12-01 · CUSTODIA-v0.57 (rama documental)

### Resultado principal

Se corrige la conclusión de v0.56: **KHORA ya implementa un canal de Bearer manual; no hace falta agregar un cliente OAuth, modificar el servidor ni desplegar código para obtener acceso MCP externo de solo lectura.** La limitación que permanece está del lado de ChatGPT Free: OpenAI no ofrece en ese plan la conexión directa de servidores MCP personalizados. Un token válido no habilita una capacidad que la plataforma no expone. Fuente de disponibilidad: [OpenAI Help Center — Connecting custom MCP servers in ChatGPT](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt).

### Evidencia de implementación en `main` y producción

- La página `khora-web/app/sistema/mcp/page.tsx` ya administra tokens manuales, expiración, scopes, revocación individual y revocación global. Git blob: `754466256b156ffc837678f4246556912601f17b`.
- La API `khora-web/app/api/mcp/manual-token/route.ts` permite listar, emitir y revocar tokens solo con la sesión KHORA autenticada y mismo origen. Devuelve el secreto una sola vez y usa `Cache-Control: no-store`. Git blob: `cd813f6ee1ad4b2af4b28631a92e0c8e537d7832`.
- `khora-web/lib/server/mcp-manual-token.ts` genera tokens de alta entropía con prefijo `khora_mcp_v1_`, almacena únicamente el hash, admite vencimientos de 30, 90 o 365 días y permite revocación. Para los scopes de lectura de Custodia exige la identidad configurada como propietario. Git blob: `34bff0d5126cf739b0009f5ddac64c62e0ec3558`.
- `khora-web/app/api/mcp/route.ts` acepta ese Bearer manual y coteja recurso canónico, identidad propietaria, scopes y generación vigente de revocación antes de ejecutar herramientas. Git blob: `a1110ee813b383503494c65a819b6002bc213c40`.
- `khora-web/tests/unit/mcp_manual_token.test.ts` cubre emisión, scopes, almacenamiento por hash, vencimiento lógico, autenticación y revocación por generación. Git blob: `a04bdb39e9016c9a7595c946d5ea77d374c49e21`.
- La pantalla y estas rutas están incluidas en `main` `0e191959b47d14d3c9a97c476850f937de56c9fc`, cuyo deployment Production ya se verificó `READY`. No se necesita deployment nuevo.

### Puente operativo aprobado para ChatGPT Free

1. El propietario entra en KHORA con su propia sesión y abre `https://khora-web.vercel.app/sistema/mcp`.
2. En **Bearer Token manual**, conserva exclusivamente los tres scopes predeterminados:
   - `custodia:metadata:read`
   - `custodia:content:read`
   - `custodia:integrity:verify`
3. Etiqueta sugerida: `CUSTODIA-Free-Bridge`. Elegir vencimiento de **30 días** (mínimo ofrecido), no ampliar scopes y emitir el token. KHORA muestra el secreto una sola vez; copiarlo directamente al prompt local del cliente. **No pegarlo en ChatGPT, archivos, commits ni registros.**
4. Un cliente MCP externo puede conectar al endpoint `https://khora-web.vercel.app/api/mcp` por Streamable HTTP y enviar `Authorization: Bearer <token>`. El CLI oficial de MCP Inspector documenta conexiones remotas HTTP, `--header` y llamadas `tools/call`: [MCP Inspector CLI](https://github.com/modelcontextprotocol/inspector/blob/main/clients/cli/README.md).
5. Primera comprobación propuesta: invocar únicamente `khora_custodia_catalogo` con `{"limite":20}`. Es una consulta de metadatos de solo lectura, limitada a 20 elementos; no lee transcripciones ni audio. Después se devuelve a esta conversación el JSON de resultado (sin ningún token) y se continúa una llamada por ciclo.

### Comando PowerShell para la primera lectura

El propietario ejecuta este comando en su equipo después de emitir el token. El prompt acepta el secreto como entrada oculta; el script lo mantiene en memoria durante la llamada y elimina la variable de entorno al terminar:

```powershell
$sec=Read-Host 'Pega el token manual de KHORA (entrada oculta)' -AsSecureString; $ptr=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec); try{$env:KHORA_MCP_TOKEN=[Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr); npx -y @modelcontextprotocol/inspector --cli "https://khora-web.vercel.app/api/mcp" --transport http --method tools/call --tool-name khora_custodia_catalogo --tool-args-json '{"limite":20}' --header "Authorization: Bearer $env:KHORA_MCP_TOKEN" --quiet} finally {Remove-Item Env:KHORA_MCP_TOKEN -ErrorAction SilentlyContinue; [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr); $sec.Dispose()}
```

Requiere Node.js/npm compatible con la versión vigente de MCP Inspector y conexión a Internet para que `npx` obtenga el paquete. El resultado esperado es JSON MCP; un error de autenticación o conexión no se considerará acceso concedido.

### Límites y estado de aceptación

- **Resuelto en backend:** se identificó y verificó el canal manual existente; no es necesario agregar endpoints, credenciales OAuth adicionales ni despliegues.
- **No resuelto por diseño de plataforma:** ChatGPT Free no puede invocar directamente herramientas MCP personalizadas en este chat. El cliente local y la transferencia del resultado a la conversación son el puente manual; no se presenta como conexión nativa.
- **Pendiente del propietario:** entrar a KHORA, emitir el Bearer manual de tres scopes y ejecutar la primera llamada. El asistente no ha iniciado sesión, generado el token, visto el secreto ni probado la llamada real.
- **Pendiente de verificación runtime:** recibir el JSON sin secreto y confirmar que `khora_custodia_catalogo` respondió desde Production. Hasta entonces, el canal queda como implementado y verificado por código, no aceptado por prueba en vivo.
- No se cambiaron código, OAuth, variables, Neon, B2, Blob, referencias ni permisos. No se hizo deployment ni se modificó `main`.
- Revocación: se puede revocar únicamente el token emitido desde su fila en la pantalla MCP. **No usar “Revocar Todo el Acceso MCP”** salvo que el propietario quiera invalidar también el acceso OAuth y los demás tokens.

### Continuidad de Custodia

La primera consulta MCP permitirá recuperar el catálogo paginado y obtener los identificadores de sesión con los que continuar R3–R5. Después se ejecutarán, siempre con lectura o verificación explícita, las herramientas de recuperación de texto, lectura de archivos, integridad física y audio por bloques. R6–R10 mantienen su estado previo; no hay autorización para backfill, TRUNCATE, cambios de referencias, escrituras o borrado.


## Intento de primera llamada MCP desde estación propietaria · 2026-12-01 · CUSTODIA-v0.58

### Contexto y alcance

- A solicitud expresa del operador se utilizó Remote Desktop Commander para intentar la primera llamada desde el equipo físico `PC10RCIF4EI4`, bajo la identidad Windows normal `CENTRAL\\fila4`, perfil `C:\\Users\\fila4`. Se descartó el contexto elevado `CENTRAL\\MantenimientoRCI`.
- El token se leyó directamente desde el portapapeles local, sin imprimirlo ni incorporarlo al chat. La comprobación local confirmó solo que el valor coincidía con el patrón `khora_mcp_v1_ + 64 caracteres hexadecimales`; esto **no autentica ni demuestra la vigencia** del secreto.
- Se intentó ejecutar MCP Inspector CLI contra `https://khora-web.vercel.app/api/mcp` y llamar `khora_custodia_catalogo` con límite 20.
- Primera ejecución: el cliente rechazó `--tool-args-json` por error de parseo JSON antes de invocar el servidor. No hubo llamada MCP ni validación del Bearer.
- Segundo intento con el argumento equivalente `--tool-arg limite=20`: el control de seguridad de la herramienta remota bloqueó la llamada antes de iniciar un proceso. No se intentó codificar, encapsular ni usar otro canal para eludir el bloqueo.
- El proceso del primer intento terminó con código 1; su bloque `finally` eliminó `KHORA_MCP_TOKEN` del entorno del proceso. El portapapeles original no se modificó por el script.

### Estado comprobado

- **Equipo e identidad de ejecución:** verificados como `PC10RCIF4EI4 / CENTRAL\\fila4 / C:\\Users\\fila4`.
- **Lectura del portapapeles:** ejecutada localmente; contenido secreto no revelado al chat.
- **Autenticación contra KHORA:** no verificada.
- **Herramienta `khora_custodia_catalogo`:** no invocada.
- **Lectura de datos Custodia:** no ejecutada.
- **Neon, B2, Blob, OAuth, código de KHORA y Production:** sin cambios.
- No se hizo una segunda autenticación por un canal alternativo.

### Siguiente paso permitido

El operador puede ejecutar localmente el comando corregido que usa `--tool-arg limite=20`, con el token presente en el portapapeles. Se debe compartir en esta conversación solo la salida MCP, nunca el token. Si vuelve a fallar, conservar el error íntegro sin secretos para diagnosticarlo. No etiquetar la conexión como autorizada, operativa o aceptada hasta recibir una respuesta exitosa de KHORA.


## Primera conexión MCP real desde estación propietaria · 2026-12-01 · CUSTODIA-v0.59

### Resultado

**CONEXIÓN AUTENTICADA Y PRIMERA LLAMADA ACEPTADA EN PRODUCTION.**

- Equipo de ejecución: `PC10RCIF4EI4`.
- Identidad Windows: `CENTRAL\\fila4`, perfil `C:\\Users\\fila4`.
- El proceso leyó el Bearer directamente del portapapeles local. El token nunca se imprimió, retornó al chat ni se escribió en archivos. La variable de entorno temporal se eliminó al finalizar.
- Endpoint invocado: `https://khora-web.vercel.app/api/mcp`.
- Herramienta: `khora_custodia_catalogo`, argumento `limite=20`.
- Resultado MCP: `SUCCESS`.
- Auditoría del servidor: `PERSISTED`.
- Correlation ID: `77ce8175-79db-4a59-9e3a-61b857c8ff5f`.
- Salida del proceso: código 0.
- El catálogo filtrado por identidad propietaria informa `totalItems=114`; esta primera página devolvió 20 registros y `hasMore=true`.
- Se recibió un cursor de continuación firmado y una huella fijada con estado `BASELINE_CREATED`. No se reproduce el cursor en este documento; se conserva en el contexto operativo del ciclo.
- El universo de catálogo incluye sesiones incompletas, archivadas, sin checkpoint o sin partes de audio. No incluye texto, snapshots, URLs de Blob ni bytes de audio.
- Las marcas `estado_verificacion` de las partes describen metadata persistida y no equivalen a una relectura física nueva. El catálogo lo advierte expresamente.

### Interpretación y límites

- Queda superado el bloqueo de conexión MCP de ChatGPT Free mediante el cliente externo y el Bearer manual de KHORA. No es una conexión MCP nativa de ChatGPT Free; el cliente local ejecuta las llamadas y entrega la respuesta al asistente.
- La primera llamada acredita autenticación real del Bearer contra Production, admisión por recurso/identidad/scopes/generación, ejecución de la herramienta y persistencia de auditoría.
- El total 114 es el universo filtrado por el actor propietario dentro de este catálogo, no debe confundirse con las 207 filas globales de `dictado_session` inventariadas directamente en Neon.
- Los 20 registros recibidos no se toman como reconciliación histórica, lectura de transcripciones ni prueba de integridad física de audio.
- No se ejecutaron escrituras, DML, DDL, backfill, TRUNCATE, cambios de referencias, restauraciones ni operaciones sobre B2/Blob.

### Siguiente ciclo operativo

Continuar la paginación del catálogo con el cursor firmado devuelto por la primera página, mantener el mismo token local y el mismo actor; comprobar continuidad del cursor, unicidad de `sessionId` y suma de elementos igual a `totalItems`. Después, seleccionar sesiones concretas para R3–R5 y ejecutar únicamente las herramientas de lectura/validación correspondientes. No se declarará concluida la conciliación R6 ni aceptados los escenarios E2E C1–C4 con este único resultado.


## Cierre operativo del ciclo de conexión · 2026-12-01 · CUSTODIA-v0.60

- La primera consulta MCP productiva se mantiene como **ACEPTADA**: `khora_custodia_catalogo(limite=20)`, resultado `SUCCESS`, auditoría `PERSISTED`, 114 sesiones en el universo del propietario, 20 elementos en la primera página y cursor de continuación firmado.
- El commit documental `e23c4b2239735ebac3f703d747427e6169c821f3` provocó automáticamente un Preview de Vercel `dpl_3nQmMXXoUtqrZTZTaswtp5DiCJbJ`. Se canceló de inmediato y se consultó de nuevo: `readyState=CANCELED`. No se inició ni modificó Production.
- Los previews automáticos anteriores de esta rama continúan documentados como cancelados; no debe promoverse ninguno.
- La versión documental `CUSTODIA-v0.60` permanece en la rama de continuidad; `main` permanece en `0e191959b47d14d3c9a97c476850f937de56c9fc`, y el objeto central de `main` continúa en `CUSTODIA-v0.55`.
- Siguiente operación Custodia: consumir el cursor del catálogo y completar la enumeración (continuidad, unicidad y total) antes de escoger sesiones para R3–R5. No ejecutar lecturas de contenido masivas ni audio completo hasta terminar y validar la paginación.
- El secreto no se incorporó al repo. El token permanece bajo control del propietario y debe revocarse individualmente en KHORA cuando deje de ser necesario. No revocar globalmente.


## Revalidación de auditoría MCP y continuidad de paginación · 2026-12-01 · CUSTODIA-v0.61 (rama documental)

### Verificación de solo lectura en Neon Production

Se revalidó el acceso manual y la primera llamada registrada en v0.59 mediante el rol khora_lector, en la rama productiva br-gentle-band-ah23rczb. Todas las consultas fueron SELECT; no se leyó token_hash, ni payloads de contenido privado.

- public.mcp_manual_tokens conserva un token manual no revocado (revocado_en IS NULL) para el recurso canónico https://khora-web.vercel.app/api/mcp, con exactamente los tres scopes Custodia: custodia:metadata:read, custodia:content:read y custodia:integrity:verify.
- La fila registra generación 1, emisión 2026-12-01T22:54:03.142Z, último uso 2026-12-01T23:25:25.866Z y expiración 2027-03-01T22:54:03.140Z. El vencimiento efectivo es de aproximadamente 90 días, no 30. La etiqueta persistida es ChatGPT; no coincide con la etiqueta sugerida CUSTODIA-Free-Bridge. Esto no invalida el token, pero debe recordarse al revocarlo individualmente al terminar. No se revocó ni modificó.
- public.eventos_sistema conserva el evento MAN-900, estado=OK, outcome=SUCCESS, privacy_class=SYSTEM_AUDIT, hora 2026-12-01T23:25:26.164Z y correlation ID 77ce8175-79db-4a59-9e3a-61b857c8ff5f. El evento identifica tool=khora_custodia_catalogo, operation=tool.khora_custodia_catalogo, método MCP y ruta /api/mcp, con release SHA 0e191959b47d14d3c9a97c476850f937de56c9fc. Corrobora que la herramienta fue ejecutada con resultado exitoso y auditado; el evento no almacena el cursor ni la respuesta del catálogo.
- Se revalidó el inventario actual de public.dictado_session: 57 checkpoint (57 con checkpoint cifrado), 57 complete (40 con checkpoint cifrado y 57 con volcado_id) y 93 uploading (sin checkpoint cifrado ni volcado_id). Los conteos coinciden con el inventario previamente documentado.

### Reconciliación de la evidencia de CUSTODIA-v0.59/v0.60

- El resultado de catálogo de 114 sesiones y 20 elementos en la primera página permanece consignado en v0.59/v0.60. La auditoría de Neon aporta corroboración independiente de la llamada, pero no contiene los 20 elementos ni el cursor firmado.
- El cursor de continuación no está incorporado al objeto canónico ni aparece en los campos de auditoría consultados. No se puede reconstruir ni reutilizar legítimamente desde este contexto. No se declara completa la paginación.
- La rama documental actual es docs/custodia-backend-continuity-20261201, con cinco commits por delante y cero por detrás de main; el único archivo divergente es este OCP. main permanece en 0e191959b47d14d3c9a97c476850f937de56c9fc, con objeto CUSTODIA-v0.55. No se cambió main.

### Resultado y límites del ciclo

- Verificado: token manual vigente y no revocado por metadata; tres scopes de Custodia; evento de ejecución MCP exitoso; inventario actual de sesiones.
- No verificado en este ciclo: vigencia criptográfica del secreto en cliente, contenido del catálogo, cursor firmado, continuidad/unicidad de sus páginas y lectura real de checkpoints/audio.
- No ejecutado: llamadas nuevas al MCP de KHORA, lectura de transcripciones o audio, DML/DDL, backfill, TRUNCATE, restauraciones, cambios de referencias, modificaciones de objetos B2/Blob, cambios de permisos, revocaciones o despliegues manuales.
- La estación propietaria PC10RCIF4EI4 no estaba conectada a Remote Desktop Commander durante esta revalidación. La estación PC-14 usada únicamente para leer la exportación no sustituye la identidad ni el perfil propietario CENTRAL\fila4; no se utilizó para operar KHORA.
- Siguiente acción operativa: cuando PC10RCIF4EI4 esté disponible bajo CENTRAL\fila4, usar el Bearer que permanece bajo control del propietario para iniciar una nueva consulta khora_custodia_catalogo(limite=20) y obtener un cursor nuevo. A partir de ahí, recorrer todas las páginas y verificar continuidad, unicidad de sessionId y total 114 antes de seleccionar sesiones para R3–R5. No compartir el secreto en el chat. Si el token deja de estar disponible o expira, el propietario deberá emitir uno nuevo con los mismos tres scopes; no reutilizar otro perfil/dispositivo ni ampliar permisos.

