# Checklist maestro de backlog — KHORA-MCP

**Tipo:** documento vivo de seguimiento del backlog; no crea tareas, frentes, módulos, controles, responsables ni folios nuevos.  
**Corte técnico del backlog:** 2026-11-01 · America/Mexico_City (los resultados de ejecución listados conservan esa fecha).  
**OCP padre:** [OCP.md](./OCP.md) (entrada normalizada candidata R49); [expediente histórico v0.3.13](./OBJETO-CANONICO.md).  
**Control de responsabilidad vigente al 2026-11-09:** [CONTROL-RESPONSABILIDAD.json](./CONTROL-RESPONSABILIDAD.json), generación 10; blob leído de vuelta `fc6432f884a8adeea59326adeabd38bc67242797`.  
**Índice de tareas formales:** [Tareas provisionales](./📁%20🧭%20-%20Tareas%20provisionales/README.md).  
**Titular global vigente:** `chatgpt-khora-mcp-01a1c17f-ca60-73bb-8045-48eeff29141d`.  
**Corresponsable arquitectónico Jules:** `chatgpt-khora-mcp-module-jules-01a19912-7918-7602-af7a-e2828585e314`.

## Convenciones de estado

- `[x]` Evidencia ejecutada y cotejada.
- `[ ]` Pendiente de ejecutar o revisar.
- `[!]` Bloqueado por una compuerta, dependencia o autorización.
- `[~]` En curso; existe avance, pero no satisface el cierre.

Los estados se aplican a cada punto, no al conjunto de una tarea. No se cierran tareas por compilación, despliegue, documentación o metadatos aislados. El cierre exige el criterio del núcleo de tarea, evidencia adecuada y lectura de vuelta. La autorización global no sustituye los permisos específicos de Production, secretos, bases de datos, migraciones o escrituras upstream.

---

## 1. TASK-001 — Continuidad documental y reconstrucción del workspace

**Estado:** `completada`  
**Núcleo:** [KHORA-MCP-TASK-001](./📁%20🧭%20-%20Tareas%20provisionales/📁%20🧩%20-%20KHORA-MCP-TASK-001%20-%20Continuidad%20y%20reconstrucci%C3%B3n%20del%20workspace/README.md)

### Continuidad documental

- [x] Recuperar y preservar el export conversacional del 1 de noviembre.
- [x] Cotejar tamaño, SHA-256 y lectura de vuelta exacta del export.
- [x] Persistir el manifiesto documental con alcance expresamente limitado a los exports incluidos.
- [x] Actualizar OCP, índice y TASK-001 con la evidencia de persistencia y transferencia de responsabilidad.
- [x] Verificar el control global en generación 9, conservar la titularidad saliente y mantener la autoridad arquitectónica modular Jules.

### Workspace RDC — ciclo de trabajo 1

- [x] Identificar el dispositivo conectado: `015RENTA01`, Windows x64, perfil `C:\Users\PC`.
- [x] Localizar Git portable preexistente bajo `%LOCALAPPDATA%\KhoraTools\MinGit-2.56.0.4`; ejecutar y verificar `git version 2.56.0.windows.4`. No se instaló ni sobrescribió software en este ciclo.
- [x] Conservar intacta la rama local `feat/khora-mcp-module-jules-20261101` en `khora-jules-main`; el árbol local está limpio y su HEAD coincide con la rama remota en `c5f56d070e0a5f4cb0956f5f2ee6094e18a05f73`.
- [x] Verificar que esa rama Jules está divergida de `main`: 27 commits ahead, 32 behind, merge-base `8850b47fdfc2b24a670f653b1e3cf883f2bde055`. No se hizo merge ni rebase.
- [x] Crear un checkout independiente desde `origin/main` en `C:\Users\PC\Desktop\Khora\khora-mcp-main`, sin sobrescribir carpetas preexistentes.
- [x] Leer de vuelta `HEAD`, `origin/main`, remoto y estado Git del nuevo checkout: ambos SHA `16b84131e4a61dfaca618570e4c241597fa38cf8`; rama `main`; árbol limpio.
- [x] Ejecutar `node --check` sobre `khora-web/tools/jules-rdc-bridge/bridge.mjs`: PASS.
- [x] Parsear `jules.ps1` y `credential.ps1` con el parser de PowerShell: PASS.
- [x] Verificar que Git ignora `.khora-local/` y que la carpeta no existe en el checkout restaurado.
- [x] Confirmar que `khora-web/node_modules` no está materializado en el nuevo checkout.
- [x] Verificar que `.env.local`, `.vercel`, `khora-web/node_modules` y `.khora-local` están ausentes del checkout restaurado, sin leer contenidos; confirmar las reglas de exclusión aplicables, incluida `.khora-local/` para la ruta DPAPI.
- [x] Materializar las dependencias desde `package-lock.json`; `npm ls --depth=0 --omit=optional` terminó con exit 0 y árbol completo. La invocación npm ci tuvo código 1 en el wrapper PowerShell por una advertencia emitida en stderr; esa llamada no se declara exit 0.
- [x] Ejecutar en el checkout actual suite unitaria (572/572), typecheck, UI Review, contrato de navegación y build (Next.js 16.4.0, 78/78 páginas); todos finalizaron con exit 0.
- [x] Cotejar las pruebas del checkout nuevo con el SHA exacto `a9bed89b3bb0c48291b836348e2d264f11ece5f8` de `main` y registrar los resultados de ejecución.

**Salvedad de instalación:** `npm ci --no-audit --no-fund` materializó los paquetes, pero el wrapper PowerShell reportó código 1 al elevar una advertencia deprecada de npm desde stderr. La verificación independiente `npm ls --depth=0 --omit=optional` terminó con código 0 y mostró el árbol completo. Se conserva esta diferencia en vez de afirmar que npm ci salió con 0.  
**Estado de cierre:** completada; pruebas y build del checkout nuevo aprobados.

### Integridad del workspace

- [x] Mantener separado el checkout incompleto preexistente `khora-main`; no contiene `.git` y no se modificó.
- [x] Mantener separado el checkout `khora-jules-main` y su rama divergente; no se reescribió su historial.
- [x] Preservar sin cambios las carpetas históricas `khora-main` y `khora-jules-main`; no se borraron, renombraron, fusionaron ni reescribieron.
- [x] Registrar el estado local final y leer de vuelta la evidencia en TASK-001, el índice, OCP v0.3.12 y este checklist.

## 2. TASK-002 — General: acceso MCP, catálogo y observabilidad

**Estado:** `en_curso`  
**Núcleo:** [TASK-002 — General](./📁%20🧭%20-%20Tareas%20provisionales/📁%20🧩%20-%20KHORA-MCP-TASK-002%20-%20General%20-%20acceso%20y%20observabilidad/README.md)

- [ ] Revalidar el endpoint `/api/mcp`, transporte y negociación desde un cliente MCP real.
- [ ] Inventariar las capacidades efectivamente expuestas: herramientas, recursos, prompts e instrucciones especializadas.
- [ ] Comparar `tools/list` y capacidades descubiertas con los contratos y handlers reales de `main`.
- [ ] Probar OAuth, identidad del sujeto, scopes y publicación selectiva; distinguir metadatos públicos de invocaciones autenticadas.
- [ ] Probar gates positivos y negativos: propietario, `jules:read`, `jules:write`, `norm:turn` cuando aplique y denegación fail-closed.
- [ ] Verificar ACL por `subject + source + branch + capability` para sujetos adicionales, sin grants implícitos.
- [ ] Verificar migración ACL, privilegios mínimos y rol efectivo de `KHORA_READONLY_DATABASE_URL` sin revelar secretos.
- [ ] Ejecutar una consulta de observabilidad autenticada con datos reales, filtros, cursores y paginación.
- [ ] Comprobar aislamiento por sesión, saneamiento y exposición mínima de resultados.
- [ ] Verificar interoperabilidad con los clientes MCP comprendidos en el alcance.
- [ ] Resolver Preview mediante configuración segura no productiva; no copiar secretos de Production.
- [ ] Mantener Dictado como consumidor de diagnóstico: sin cambios de UX, audio, transcripciones ni datos.

### Evidencia estática y comprobación pública — Ciclo 2

- [x] Revisar la matriz de scopes declarada por `MCP_TOOL_SCOPES`: herramientas de audio/volcados, runtime, normativas y Jules usan scopes diferenciados.
- [x] Inspeccionar el handler `/api/mcp`: config obligatoria, guard de `KHORA_READONLY_DATABASE_URL` en Production, validación Bearer/JWT o token manual, issuer/audience, generación de revocación y rechazo por scope insuficiente.
- [x] Confirmar que `tools/list` filtra capacidades por scopes del token; los handlers Jules usan `jules:read` / `jules:write` sin `norm:turn`, mientras el host aplica su gate normativo al resto de herramientas sustantivas.
- [x] Revisar estáticamente las consultas de observabilidad: parámetros SQL, filtros opcionales por sesión/componente/severidad/resultado/fase/scope/categoría, límite de 1–200, ventana de 1–86400 segundos y cursor incremental con `id > cursor`.
- [x] Consultar Production sin credenciales: OAuth Authorization Server metadata HTTP 200; Protected Resource metadata HTTP 200; `GET /api/mcp` sin Bearer HTTP 401 y `WWW-Authenticate` apuntando al recurso protegido canónico.
- [x] Revisar el contrato de privacidad del `ObservationEnvelope`: rechaza patrones de audio/transcripción y claves prohibidas en métricas, y limita cadenas de métricas a 200 caracteres.
- [x] Verificar que la ingesta estructurada limpia patrones conocidos de credenciales en mensaje/detalle y que una prueba unitaria comprueba la exclusión de campos de transcripción en telemetría de Dictado. La suite no se ejecutó en este ciclo.
- [x] Comprobar que la auditoría MCP registra metadatos y no args, tokens, texto, SQL, stack ni excepciones crudas; esto no constituye un sanitizador del payload exitoso devuelto al cliente.

### Hallazgo de privacidad pendiente — no aceptado como seguro todavía

- [~] Mitigar y validar la exposición de `detalle` y `metrics` en la rama local `fix/mcp-runtime-privacy-20261101`; el cambio aún no está integrado ni desplegado.
- [~] La proyección MCP ahora aplica una allowlist tipada y de rangos a métricas retornadas; la ruta heredada de persistencia sigue requiriendo validación integral y pruebas de ambas rutas de ingesta.
- [~] La vista global está restringida al propietario configurado tanto en descubrimiento/invocación MCP como en emisión de tokens manuales; el aislamiento real por sujeto/sesión todavía requiere aceptación con identidad real.
- [ ] Definir el filtro de privacidad/minimización esperado y agregar pruebas que cubran ambas rutas de ingesta, todos los campos retornados por MCP y el aislamiento entre sesiones/sujetos.
- [ ] Ejecutar las pruebas y confirmar el comportamiento con una identidad real de solo lectura, sin consultar ni exportar contenido sensible.

### Implementación candidata y verificación local — Ciclo 5 (parcial)

**Procedencia:** el checkout RDC estaba en la rama local `fix/mcp-runtime-privacy-20261101`, con base `c85c39fbf7ed177e2bc90b682825addeb8b6a238` y modificaciones locales sin commit. Ese diff ya existía al iniciar esta fase; no se atribuye su autoría original. Se preservó y se continuó sobre esa rama. No se hizo reset, stash, checkout, merge ni rebase.

**Mitigaciones locales verificadas por código:**
- [x] Aplicar `MCP_GLOBAL_READ_OWNER_REQUIRED` para scopes `runtime:read` y `volcados:read` en publicación de `tools/list` y ejecución de handlers; el sujeto se compara en forma case-insensitive con `MCP_ALLOWED_EMAIL`.
- [x] Aplicar el mismo control en el endpoint de emisión de tokens manuales y en `createManualMcpToken`, antes de generar/persistir un token. `jules:read` permanece como scope no global sujeto a sus propias ACL.
- [x] Filtrar las consultas runtime por clases `PUBLIC_METRIC`, `ANONYMIZED_TELEMETRY` y `SYSTEM_AUDIT`; snapshots solo por `ANONYMIZED_RUNTIME_STATE`.
- [x] Proyectar eventos a una allowlist explícita: no se devuelve `detalle`; métricas admitidas solo por claves, tipos y rangos conocidos; valores de `USER_DATA` se redactan.
- [x] Proyectar estado de runtime a banderas, enumeraciones y contadores concretos; omitir campos libres, objetos anidados y rutas no permitidas.
- [x] Aplicar el filtro `session_id` a las seis consultas de la instantánea, al cursor y a las consultas de eventos recientes e incrementales.

**Verificaciones locales del branch:**
- [x] Pruebas focalizadas: **48/48 PASS**, exit 0.
- [x] Suite unitaria completa: **578/578 PASS**, 0 fallos, 0 omitidos, exit 0.
- [x] `npm run typecheck`: PASS, exit 0.
- [x] `npm run ui-review:check`: PASS, exit 0.
- [x] `npm run ui:contract`: PASS, exit 0.

**Pendiente de cierre del ciclo:** el build no se ejecutó o no pudo ser cotejado. El comando de solo lectura previo al build y consultas de sesión posteriores quedaron sin respuesta del relay RDC; el inventario aún mostraba el dispositivo como Online, pero con `Last seen` de cinco minutos. No se presume que el preflight haya concluido. No se verificó el estado Git final después de los cambios, no se hizo `git diff --check`, commit, push, despliegue ni llamada a DB/Production.

**Estado:** mitigación candidata con pruebas locales aprobadas, pero sin build/read-back final; no se acepta todavía como arreglo integrado ni se cierra TASK-002. E2E de OAuth real, `tools/list` con identidad real, consulta autenticada de observabilidad y verificación del rol de BD permanecen pendientes.

**Límite de evidencia:** los GET públicos solo verifican metadatos y el rechazo sin credencial. No se ejecutó OAuth real, `tools/list` autenticado, invocación de herramientas, query a Neon ni verificación del rol efectivo de la base de datos.

**Cierre:** catálogo/contratos leídos de vuelta, permisos positivos y negativos probados con identidad real y al menos una consulta de observabilidad autenticada satisfactoria.

## 3. Custodia — contrato de lectura MCP

**Estado:** pendiente de reconciliación; no existe una tarea independiente numerada en el índice.  
**Referencia:** OCP y rama histórica `work/mcp-custodia-read-contract-20261031`.

- [ ] Recuperar el contrato y el estado remoto actual de la rama.
- [ ] Confirmar el baseline y determinar si existen cambios funcionales propios; el corte histórico registró que quedó en un baseline de gobierno sin commits funcionales propios.
- [ ] Reconstruir el alcance de las tres herramientas read-only de Custodia y sus contratos.
- [ ] Validar scopes, límites por recurso y denegación ante sujetos no autorizados.
- [ ] Implementar/ejecutar pruebas de contrato y lectura con datos no sensibles.
- [ ] Integrar únicamente dentro del host MCP único, sin almacén ni endpoint autoritativo paralelo.
- [ ] Preservar Custodia B2 y sus ramas; cualquier cambio cruzado requiere coordinación.

**Clasificación pendiente:** decidir si este bloque se integra en TASK-002 o continúa como subbloque sin ID hasta que su alcance quede confirmado. No asignar un ID local nuevo sin instrucción.

## 4. TASK-003 — Jules: puente local OAuth y RDC

**Estado:** `en_curso`  
**Núcleo:** [TASK-003 — Jules](./📁%20🧭%20-%20Tareas%20provisionales/📁%20🧩%20-%20KHORA-MCP-TASK-003%20-%20Jules%20-%20puente%20local%20OAuth%20y%20RDC/README.md)  
**Autoridad arquitectónica:** corresponsable modular Jules; coordinar con ella cambios internos, de contrato, scopes, ACL, pruebas y aceptación.

- [x] Verificar que existe una rama remota de modularización Jules y que su clon local corresponde exactamente a su HEAD.
- [x] Identificar los artefactos añadidos en la rama: `mcp-jules.ts`, contexto/registro modular y documento del módulo.
- [x] Detectar la divergencia respecto de `main` actual: 27 ahead / 32 behind; preservar rama y no integrarla a ciegas.
- [ ] Comparar la rama Jules con el OCP/control actuales y preparar un plan de reconciliación coordinado.
- [ ] Completar pruebas locales del puente con dependencias instaladas y sin sustituir resultados históricos por resultados actuales.
- [ ] Verificar cliente `stdio`, callback loopback, OAuth 2.1 Authorization Code + PKCE y registro dinámico.
- [ ] Obtener consentimiento OAuth explícito del propietario en la interfaz oficial.
- [ ] Aprovisionar DPAPI CurrentUser en el SID vigente y comprobar escritura, descifrado, ACL y lectura de vuelta.
- [ ] Confirmar que el access token vive solo en memoria y que `JULES_API_KEY` permanece exclusivamente en Production.
- [ ] Descubrir las siete herramientas con `tools/list` y sus scopes efectivos.
- [ ] Ejecutar lecturas autenticadas reales de fuentes, sesiones y actividades.
- [ ] Verificar denegaciones y comportamiento fail-closed.
- [ ] Verificar elegibilidad del espacio ChatGPT para escritura y documentar el cliente realmente utilizado.
- [ ] Diseñar una prueba de escritura limitada solo tras autorización específica del operador.
- [ ] Conservar explícitamente el riesgo residual T22: el doble preflight no elimina la carrera entre comprobación y aprobación remota del plan.

**Cierre:** consentimiento real, DPAPI verificado en el perfil vigente, siete herramientas descubiertas, lecturas auténticas y límites de escritura aceptados. Crear sesiones, enviar mensajes o aprobar planes no forma parte del smoke test de lectura.

## 5. Cierre transversal y aceptación del frente

- [ ] Obtener CI con pasos realmente ejecutados; jobs con `steps=[]` no son evidencia de tests.
- [ ] Revalidar dependencias y advisories registrados históricamente antes de declarar auditoría completa.
- [ ] Confirmar que `main` contiene exactamente el código aceptado.
- [ ] Conciliar migraciones, privilegios y controles de acceso con el estado efectivo de Production.
- [ ] Verificar concordancia OAuth ↔ scopes ↔ `tools/list` ↔ handlers.
- [ ] Ejecutar suite automatizada y contratos con evidencia de ejecución real.
- [ ] Ejecutar aceptación end-to-end de lectura y escritura mediante un cliente elegible y autorizado.
- [ ] Verificar saneamiento, privacidad, denegaciones y no-reintento de operaciones no idempotentes ambiguas.
- [ ] Documentar SHA, entorno, URL, identidad, scopes, pruebas, límites y resultado.
- [ ] Actualizar OCP, índice y núcleos de tarea con el estado final y evidencia leída de vuelta.

## 6. Decisiones de alcance y consistencia documental

- [ ] Reconciliar la redirección estratégica del control —OCP MCP local-only y cambios de retirada de Jules de Cora— con el alcance operativo del OCP padre. No interpretar esta nota como autorización para producción.
- [ ] Resolver la clasificación de Custodia sin crear tareas paralelas ni IDs improvisados.
- [ ] Corregir las referencias de generación obsoletas de TASK-002 y TASK-003: sus encabezados todavía citan generación 5; el control vigente es generación 9.
- [ ] Mantener una sola identidad de frente, un OCP y un control; Jules y General siguen siendo partes del mismo KHORA-MCP.
- [ ] Mantener FOL1 PREPARADO, NO ACTIVO; no asignar folio global ni de sesión.

---

## Registro de ciclos

### Ciclo de trabajo 1 — restauración y verificación estática · 2026-11-01

**Ejecutado y verificado:** dispositivo/perfil RDC, MinGit preexistente, clon nuevo de `main`, igualdad exacta HEAD/origin, árbol limpio, sintaxis Node del puente, parseo PowerShell y exclusión/ausencia de `.khora-local`. Se preservó la rama Jules divergente sin reescritura.

**No ejecutado:** instalación de dependencias, suite completa, typecheck, UI Review, contrato y build del checkout nuevo. La política de seguridad que bloqueó npm ci en el corte anterior sigue siendo una compuerta; no fue eludida.

**Resultado del ciclo:** continuidad documental y checkout principal restablecidos; TASK-001 permanece `en_curso` hasta pruebas completas. El siguiente paso es resolver la instalación de dependencias por una vía permitida o documentar su bloqueo definitivo, y en paralelo auditar los contratos/estado efectivo de General sin usar credenciales ni efectuar escrituras.

### Ciclo de trabajo 2 — auditoría estática y metadata pública · 2026-11-01

**Ejecutado y verificado:** lectura estática de los contratos de scopes, autenticación, revocación, `tools/list`, consultas de runtime y flujo de privacidad de eventos; tres GET públicos de Production con resultados 200/200/401; evidencia de redacción de patrones conocidos y prueba existente para telemetría de Dictado.

**Hallazgo:** la consulta MCP devuelve `detalle` y `metrics` sin filtro visible por `privacy_class`; el camino heredado de ingesta puede guardar `metrics` sin la validación de privacidad del envelope estructurado. El filtro por `session_id` es opcional. Se registra como riesgo por revisar, no como vulnerabilidad explotable demostrada. No se cambió código ni se consultó la base de datos.

**No ejecutado:** OAuth autenticado, descubrimiento real de herramientas, consultas a Neon, pruebas automatizadas, rol efectivo DB, aislamiento real por sujeto y lectura real de observabilidad.

**Resultado del ciclo:** baseline General parcialmente inspeccionado; su aceptación sigue pendiente y se añade una compuerta explícita de privacidad/sesión antes de declarar seguro el acceso a runtime. No se modificó Production, secretos, base de datos ni ramas.

### Ciclo de trabajo 3 — sincronización del checkout y artefactos locales · 2026-11-01

**Ejecutado y verificado:** checkout principal limpio antes de sincronizar; `git fetch origin main` y fast-forward no forzado `16b84131e4a61dfaca618570e4c241597fa38cf8 → 22c6a7c8ec83d6e705d8dce747f9c4ba43972b63`; read-back confirmó `HEAD = origin/main`, rama `main` y árbol limpio. Se comprobó que `.env.local`, `.vercel`, `khora-web/node_modules` y `.khora-local` no existen en el checkout; `.env.local`, `.vercel` y `node_modules` están ignorados y la ruta DPAPI dentro de `.khora-local/` está cubierta por la regla raíz. No se leyó contenido secreto ni se copió ningún artefacto.

**No ejecutado:** instalación de dependencias, suite, typecheck, UI Review, contrato o build. La compuerta previa de npm permanece sin cambio causal.

**Resultado del ciclo:** la continuidad del checkout queda sincronizada y su higiene local verificada. TASK-001 sigue `en_curso` por la instalación/pruebas pendientes.

### Ciclo de trabajo 4 — dependencias, validación completa y cierre TASK-001 · 2026-11-01

**Entorno:** RDC `015RENTA01`, perfil `C:\Users\PC`, checkout `C:\Users\PC\Desktop\Khora\khora-mcp-main`, rama `main`. El conjunto de pruebas/build se ejecutó sobre el commit `a9bed89b3bb0c48291b836348e2d264f11ece5f8`, igual a `origin/main` en ese corte.

**Dependencias y herramientas:** Node `v24.22.2`, npm `11.19.1`, MinGit `2.56.0.windows.4`; lockfile v3 con 690 entradas y siete paquetes con install scripts. El paquete completo quedó materializado y `npm ls --depth=0 --omit=optional` terminó con exit 0. `npm ci --no-audit --no-fund` se reportó como exit 1 por el wrapper PowerShell al convertir una advertencia npm deprecada de stderr en error; no se oculta ni se etiqueta esa invocación como exit 0.

**Pruebas:** `typecheck`, `ui-review:check`, `ui:contract`: PASS, exit 0. `test:unit`: **572/572 PASS**, cero fallos/omitidos, exit 0. El test de sincronización del contrato Metodología pasó con GitHub CLI portable `2.103.3`, instalada bajo LOCALAPPDATA, usada sin autenticación ni cambio permanente de PATH.

**Build:** `npm run build`: PASS, exit 0; Next.js `16.4.0`; TypeScript OK; **78/78** páginas generadas; trazas y optimización completadas. Warnings no bloqueantes: convención `middleware` deprecada (migración recomendada a `proxy`) y referencias a APIs incompatibles con Edge Runtime en dependencias.

**Higiene/seguridad:** `.env*`, `.vercel` y `.khora-local` ausentes; dependencias y build ignorados por Git. El preflight de almacenamiento fue `not_requested`; no hubo consulta ni escritura a DB. `AUTH_SECRET` fue aleatorio, efímero y retirado del entorno al finalizar. Se produjo localmente el ZIP de Harmonia `0.3.5` (221,728 bytes; SHA-256 `5B0060C3B1C56CE5713A05FE732CD01417463D8E7E0BDEF70ED5C5D416A418B4`) y fue retirado después de verificar que no estaba versionado.

**Resultado:** el criterio de TASK-001 se satisface y la tarea se marca `completada` en su núcleo y en el índice. El OCP se elevó a v0.3.12 (§28). No se realizó consentimiento OAuth, DPAPI real, llamada Jules autenticada, escritura Jules, migración, grant, merge funcional ni despliegue. TASK-002 y TASK-003 permanecen abiertas.

### Ciclo de trabajo 5 — control de lectura global y privacidad runtime · 2026-11-01

**Resultado parcial:** revisión del branch local `fix/mcp-runtime-privacy-20261101` y continuación de sus cambios preservados. Se añadió defensa en profundidad para reservar lecturas globales al propietario configurado y para proyectar datos runtime mediante allowlists por campo/tipo/rango. Las consultas se filtran por clase de privacidad y por sesión cuando se solicita. Las pruebas focalizadas pasaron 48/48; suite total 578/578; typecheck, UI Review y contrato, todos con exit 0.

**Límite:** la rama tiene modificaciones sin commit y la autoría original del diff preexistente no está establecida. El build quedó pendiente porque el relay RDC dejó sin resolver la lectura de proceso/sesión tras un timeout. No se desplegó, no se leyó ni escribió DB/Production, y no se ejecutó OAuth con credenciales reales. TASK-002 sigue `en_curso`.

## Límites permanentes

- No descargar, copiar, imprimir ni introducir secretos de Production en el host local o Preview.
- No extraer cookies, sesiones de navegador ni Bearers manuales.
- No ejecutar creación de sesiones Jules, envío de mensajes o aprobación de planes sin autorización específica del operador.
- No aplicar migraciones, conceder ACL, desplegar, fusionar ramas o alterar Production por inferencia.
- No reescribir ni fusionar la rama Jules divergente sin coordinar con su responsable arquitectónico.
- Toda actualización de este documento debe conservar la procedencia, registrar estado observado y realizar lectura de vuelta del archivo actualizado.


## Continuidad de incorporación — 2026-12-07 (R49)

Inscripción KHORA-MCP y fuentes de origen cotejadas 3/3. Normalización documental candidata; conservar los estados de TASK-001, TASK-002, TASK-003 y Custodia hasta nuevas pruebas. Prioridad inmediata: TASK-002 acceso y observabilidad, diagnóstico y aceptación autenticada del servidor MCP, precisamente objeto de este frente. No convertir falta de autenticación en bloqueo general de trabajo documental o diagnóstico. Las escrituras de producto siguen sujetas a autorización. No crear otro backlog, tarea numerada ni control. Ver [OCP](OCP.md) y [CDD](CORPUS-DIRECTRICES.md).



### Ciclo 07-12-2026 · TASK-002 — expiración flexible y consolidación de MCP

Mandato literal de Interprete registrado en el [CDD](CORPUS-DIRECTRICES.md). El usuario reporta que los tokens funcionan bien; se conserva lo existente. Se acota la implementación a Bearer manual y consolidación del registro/contratos de herramientas, sin ampliar scopes, alterar OAuth, conceder grants ni tocar datos. Candidato producto: [8b5468bdce588a30a914a3e0ab08066accc4bc87](https://github.com/SeryMente/khora/commit/8b5468bdce588a30a914a3e0ab08066accc4bc87), rama `ocp/khora-mcp/expiracion-flexible-20261207`, base main `2c33690adc87f9d59860dac7bd6afcebe3ad4796`. Presets 5 y 30 min, 1 h, 30/90/365 días; duración personalizada en segundos desde 1 s hasta 365 días, perfil Dictado exclusivo hasta 24 h. Valores anteriores y tokens emitidos preservados. DB calcula vigencia desde NOW(); API acepta segundos y conserva días de clientes previos. Registro y diagnóstico de 31 herramientas unificados; permisos de Custodia derivados de matriz, listas de scopes comunes, no se eliminan capacidades. No se altera autoridad Jules. Primera revisión del candidato `87bd01146e7494458d663d2164a1a68042a4f4a5` cotejada 14/14; CI anterior falló en typecheck TS2345 por tipo demasiado estrecho del metadato; se corrigió en la revisión actual junto con fixture y conservación de duración al cambiar perfil, y se releen exactamente los cinco deltas. [CI vigente](https://github.com/SeryMente/khora/actions/runs/47858329846), ejecución iniciada; resultado final por acreditar en este recibo de corte. No declarar live, merge, certificación completa ni prueba autenticada real. **NI:** certificar revisión exacta con CI y resolver autorización específica de integración/despliegue; luego verificar emisión/caducidad corta real. Control generación 10 intacto. R4 permanece hasta reconciliación central/contratos ancestrales; no bloquea este trabajo autorizado.

**Evidencia adicional de este ciclo:** comparación del candidato `8b5468bdce588a30a914a3e0ab08066accc4bc87` frente a main: 31/31 nombres exactos, matriz de scopes exacta, cuerpos de handlers de negocio exactos tras retirar las siete declaraciones de scope duplicadas, autenticación/revocación sin cambio, control generación 10 sin cambio; 15 archivos afectados, ninguna migración ni módulo de negocio de Jules/Custodia/observabilidad/audio modificado. Comprobaciones estáticas de expiración y compatibilidad 11/11. [CI](https://github.com/SeryMente/khora/actions/runs/47858329846) al corte: khora-web-gate=success; calidad=success; api-tests=success. Pasos web: Run npm run typecheck=success; Run npm run ui-review:check=success; Run npm run ui:contract=success; Run npm run test:unit=success. Suite ejecutada y aprobada en este SHA. No se fusiona ni despliega sin autorización específica; pruebas reales de aceptación de vigencia corta pendientes en entorno autorizado.


### Ciclo de endurecimiento — 07-12-2026 · TASK-002

Mandato literal: «Busca sin hacer bluring y sin salirte del alcance. Endurece, pule, alisa los bordes.» Interpretación operativa: corregir defectos demostrables del encargo vigente, sin bloating ni ampliar capacidades. Candidato endurecido [77681cfddcb73bd4565a2c2a4519ae329669c992](https://github.com/SeryMente/khora/commit/77681cfddcb73bd4565a2c2a4519ae329669c992), rama `ocp/khora-mcp/expiracion-flexible-20261207`, padre `8b5468bdce588a30a914a3e0ab08066accc4bc87`. Se corrigen validación de scopes y UUID, errores HTTP de emisión/revocación, mensajes de vigencia, discrepancia del propietario canónico al administrar tokens y revocación global de ese propietario y la identidad de su sesión en la misma transacción; sin cambiar emisión OAuth ni permisos. Panel: reconsulta al próximo vencimiento y al volver a ser visible, sin sondeo periódico; retira el secreto vencido o revocado, distingue lista desconocida de lista vacía, evita respuestas fuera de orden y edición durante emisión. La hora del servidor orienta la presentación; PostgreSQL conserva autoridad de caducidad. Auditoría emplea nombres conocidos del catálogo tanto Khora como Jules, sin divulgar argumentos. No se agregan herramientas, perfiles, grants, migraciones ni servicios. Relectura 10/10 archivos del delta; catálogo y matriz de scopes exactos al candidato anterior, handlers de negocio y autenticación Bearer manual exactos, código local Custodia exacto, control generación 10 preservado. [CI 47860279399](https://github.com/SeryMente/khora/actions/runs/47860279399): 3/3 jobs SUCCESS, TypeScript, UI Review, contrato UI y 721/721 unitarias PASS, cero fallos/omitidas. Las pruebas nuevas de identidad/revocación y diagnóstico pasan. No es prueba de ejecución SQL real ni aceptación de navegador/producción; no merge ni despliegue, ni modificación de datos. NI: autorización de integración y despliegue del SHA certificado y prueba real de caducidad/revocación. R4 y reconciliación central pendientes, sin cambio de titularidad.


### Ciclo PAO 07-12-2026 · TASK-002 — aceptación aislada previa a publicación

Mandato de Interprete: continuar agotando los requerimientos disponibles con máxima calidad y devolver lista de pendientes. Se conserva NI de integración, publicación y verificación de expiración flexible; no se interpreta el mandato genérico como revocación de la exigencia de autorización específica de despliegue.

- Producto certificado: [77681cfddcb73bd4565a2c2a4519ae329669c992](https://github.com/SeryMente/khora/commit/77681cfddcb73bd4565a2c2a4519ae329669c992), base main `2c33690adc87f9d59860dac7bd6afcebe3ad4796`, 3 commits por delante y 0 por detrás. Comparación de árboles completos: contenido de producción `46235d5edd12f920247a72c0c84f7f1cb31b638e` idéntico a main leído; 19 blobs de cambio acotados al candidato frente a ambos, sin migraciones ni workflows productivos modificados.
- Vercel Preview del SHA exacto, [dpl_xVV4rF6wCcJpEn12XneX5yebGu2h](https://vercel.com/victorhugotorresmendez-8991s-projects/khora-web/xVV4rF6wCcJpEn12XneX5yebGu2h), READY, build 193 s. No equivale a producción. Live `dpl_BSg4jVNUTjkwYtgdf5B9XU4LkjWN`, SHA anterior `46235d5edd12f920247a72c0c84f7f1cb31b638e`, READY. Consulta de logs de errores/fatales agrupados por ruta, últimos 30 min, no devolvió grupos; no prueba ausencia absoluta de incidentes.
- [Verificación aislada PostgreSQL 16](https://github.com/SeryMente/khora/actions/runs/47879532831), SHA de evidencia `632a90a41322a92ccb9779ba05e2d32bd3cce31b`, rama `ocp/khora-mcp/verificacion-postgres-20261207`: delta de un solo workflow CI respecto al candidato; no integrar esa rama a main. Job `146840217927` SUCCESS, 14/14 comprobaciones reales: migraciones existentes 011/024/027 en instancia efímera; emisión exacta 300/1800/3600/73/31536000 segundos y 30/90/365 días, persistencia hash y autenticación; descubrimiento real 31 herramientas con transporte del módulo MCP/SQL, siete exclusivas de Dictado y denegación fuera de alcance; revocación individual y aislamiento; expiración de 1 segundo comprobada mediante rechazo 401; revocación global transaccional, identidad canónica y tercero preservado. CI aislado 4/4 jobs SUCCESS, incluido gate web. No se usaron datos, secretos, roles productivos o cuenta real; las pruebas no equivalen a aceptación autenticada de Vercel Live ni de un cliente externo Business. Ninguna mutación de producto ni datos reales en este ciclo.
- Directorio R49 releído, blob `11b8b7001a5995cfe873a17afd95d7551e44cfb8`; inscripción y control de KHORA-MCP mantienen identidad y alcance, fuente central aún apunta al expediente heredado. Reconciliación corresponde a Integridad. IPZ/contratos ancestrales vivos no acreditados; R4 persiste.

**Pendientes del NI:** (1) autorización explícita de integrar/desplegar SHA de producto (revalidar main/preview exactos inmediatamente antes); (2) usar ruta productiva existente, no publicar la rama de prueba, acreditar alias live y SHA real; (3) aceptación con credencial efímera autorizada, lista de herramientas, lectura mínima, rechazo al caducar y revocación individual de token de prueba; no revocar globalmente producción ni pegar secretos en el chat; (4) persistir recibo y releer. Si falla publicación, preservar evidencia y plantear rollback a despliegue anterior mediante autorización correspondiente, sin revertir frentes ajenos. Pendientes del frente fuera de este subciclo: TASK-002 conexión Business y roles/aislamiento reales, TASK-003 Jules bajo su autoridad, reconciliación documental central y enlace conversacional/contratos ancestrales. No activar OCP 1.n.

 
### Ciclo PAO 07-12-2026 · TASK-002 — preparación de integración y aceptación de navegador

Mandato reiterado: agotar los requerimientos disponibles, máxima calidad y lista de pendientes; no ampliar alcance. **DG:** operabilidad integral segura de KHORA-MCP. **NI:** integración y publicación segura del candidato endurecido y comprobación de expiración. Control generación 10 y R4 preservados. No conceder autorización de producción por inferencia.

- [PR #399](https://github.com/SeryMente/khora/pull/399), abierto exclusivamente como DRAFT, head `77681cfddcb73bd4565a2c2a4519ae329669c992`, base `2c33690adc87f9d59860dac7bd6afcebe3ad4796`, mergeable=true; no fusionado. Relectura de 19/19 blobs modificados del producto; 0 por detrás de main. Auto-Merge on Success omite borradores. CI PR `47885760483` SUCCESS; UI Quality `47885760511` y khora-ok/gate `47885760410` pendientes al corte. No marcar listo mientras falten compuertas. El PR contiene sólo el candidato producto, no pruebas/workflows de la rama aislada.
- **P0 de publicación identificado, no incidente consumado:** [Post-Deploy Smoke Test, workflow 311370794](https://github.com/SeryMente/khora/blob/77681cfddcb73bd4565a2c2a4519ae329669c992/.github/workflows/post-deploy-smoke.yml) active; comprueba `https://khora-ten.vercel.app/` por HTTP 200 y texto, no SHA. API Vercel devuelve 404 para ese deployment y para pertenencia del dominio al proyecto `prj_hRN86BKITXYKTnNlp0ygVhaMwFfx` (team `team_QBa5UlffJWznZ8ogFfKjaGQb`); `khora-web.vercel.app` sí pertenece y verified=true. [Auto-Revert on Smoke Fail, workflow 311456938](https://github.com/SeryMente/khora/blob/77681cfddcb73bd4565a2c2a4519ae329669c992/.github/workflows/auto-revert-on-smoke-fail.yml) active; toma LAST_SHA de main y ejecuta git revert/push ante failure de smoke, sin cotejar SHA exacto fallido, ambiente, evento manual o despliegue obsoleto. Historial consultado devuelve ejecuciones recientes skipped: no acredita reversión efectiva ni que la compuerta se ejecute satisfactoriamente. No modificar workflows compartidos sin responsable/autoridad. Evitar activar publicación mientras la compuerta no sea segura. Solicitar intervención focal de Integridad/propietario de CI de Khora.
- Propuesta mínima a dicho responsable: mantener ruta de publicación existente, restringir smoke a despliegue productivo y SHA exacto; usar dominio acreditado y recibo `/ep-main-live.json` con SHA de despliegue, validar admisión HTTP pública MCP (401/challenge cuando sin token) sin acceso de datos; distinguir despliegue superado de fallo real. Reversión: no revertir último main a ciegas, verificar procedencia/entorno/SHA, relectura de main y estado live, detener si hay carrera o SHA distinto; rollback explícito del despliegue exacto o mecanismo autorizado con guardias y evidencia. No ejecutar rollback, revocación global, grants ni modificación de otros frentes en este encargo.
- [Navegador aislado, run 47885478318](https://github.com/SeryMente/khora/actions/runs/47885478318), SHA `81865eb5feddf7a4d69a16dac4b421b74ee9efad` (rama de evidencia; único delta .github/workflows/ci.yml). PostgreSQL 14/14 nuevamente, navegador real: sesión sintética, protección de origen ajeno, presets, cambio de perfil y validación personalizada PASS; emisión UI devuelve HTTP 403, no se acredita causa ni éxito de aceptación. En fixture faltaban tablas de auditoría/runtime: los 14 controles anteriores no acreditan persistencia de auditoría. Segunda revisión de fixture `cee09320e045bbd82c95fcd25e3b9ea1f1ab90fb`, [run 47886080717](https://github.com/SeryMente/khora/actions/runs/47886080717), añade exclusivamente migraciones existentes 022/023 a PostgreSQL efímero, alinea origen local del servidor y navegador y conserva código de diagnóstico sin revelar credenciales. Relectura exacta; delta único workflow de evidencia respecto al producto. Resultado pendiente al corte; no simular aceptación ni atribuir el 403 a producción. No se tocaron datos reales, secretos, código productivo, main o alias.
- Directorio central releído R49 blob `229dd4bb0c963e72705b24ee2be1a490eeb1d97f`, KHORA-MCP sigue apuntando a v0.3.13 original. Localizadores IPZ/OCP y frentes/integridad/OCP no accesibles en main; Barril es puntero no íntegro. Delta R64 de Integridad no es canon instalado. R4 continúa.

**P0 pendientes:** (a) cerrar aceptación de navegador/HTTP y causa del 403; (b) reparar/validar compuerta productiva compartida con autorización responsable; (c) autorización explícita para integrar y publicar candidato exacto, revalidación de PR/gates/main antes de tocar main; (d) certificar alias Live/SHA y expiración/revocación con credencial efímera autorizada, sin revocación global. **Pendientes del frente:** cliente Business autenticado/roles reales/aislamiento y Jules TASK-003 bajo control; conciliación documental por Integridad y enlace/contrato IPZ. No reabrir checks ya acreditados salvo divergencia.

**Retorno OCP-44/INT-35 a Integridad:** En `SeryMente/metodologia/main/DIRECTORIO-WORKSPACE.json` resolver KHORA-MCP existente, misma autoridad generación 10, control blob `fc6432f884a8adeea59326adeabd38bc67242797`. Cotejar rama documental viva `SeryMente/khora:ocp/khora-mcp/incorporacion-r49-20261207`, localizador `docs/frentes/observabilidad-mcp/{OCP.md,CORPUS-DIRECTRICES.md,BACKLOG-CHECKLIST.md,CONTROL-RESPONSABILIDAD.json}`, conservar antecedente v0.3.13, no duplicar ID ni inferir enlace conversacional. Reconciliar entrada con guardia de concurrencia y relectura, conservar R4 donde falte contrato ancestral. Derivar la brecha P0 de smoke/auto-revert descrita arriba al responsable del pipeline, acordar delta mínimo y certificarlo antes de autorizar publicación de PR #399. Retornar recibo exacto; no activar OCP 1.n ni conceder permisos/productivos por inferencia.


### Ciclo PAO 07-12-2026 · TASK-002 — aceptación de navegador acreditada

Mandato reiterado de agotar los requerimientos disponibles y devolver pendientes; temporal, no nueva directriz, DG/NI ni nueva autoridad. Se conserva NI de integración y publicación segura. Candidato producto inalterado `77681cfddcb73bd4565a2c2a4519ae329669c992`; base main `2c33690adc87f9d59860dac7bd6afcebe3ad4796`. Directorio R49 releído blob `94549216f642f5dc77e589db797e2766c4ba9b28`, control generación 10 sin cambio; delta Integridad R67 sigue siendo recuperación documental, no canon instalado ni autorización de propagación. R4 condicionada preservada.

**Cierra el P0 de aceptación aislada/403:** [run 47886080717](https://github.com/SeryMente/khora/actions/runs/47886080717) 4/4 jobs SUCCESS; job `146863410918`, SHA de evidencia `cee09320e045bbd82c95fcd25e3b9ea1f1ab90fb`; único delta de la rama de evidencia frente a candidato: .github/workflows/ci.yml, excluida de PR #399. Logs a las 18:04:43 UTC POSTGRES_REAL_PASS 14/14; a las 18:05:39 UTC MCP_BROWSER_REAL_PASS 11/11. Sesión local sintética, autenticación HTTP y origen ajeno denegado, presets/compatibilidad, cambio de perfil sin ampliar vigencia, validación personalizada, emisión/revocación real de 73s, emisión exacta 300/1800/3600s, retirada automática de secreto/lista al vencer, 401 posterior y ausencia de secretos en listado. El 403 anterior deja de reproducirse al corregir origen local y completar esquema de fixture mediante migraciones existentes; no se atribuye retrospectivamente causa única ni se afirma defecto productivo. No se modificó aplicación. Suma de comprobaciones de niveles diferentes: 721 unitarias + 14 integración + 11 navegador = 746 aprobadas (no una suite única). No usar el total como certificación de todas las herramientas ejecutadas, producción, ni autorización OAuth real externa. No repetir la batería focal sin divergencia.

**Integración:** [PR #399](https://github.com/SeryMente/khora/pull/399) continúa DRAFT y no fusionado, head/base exactos, cuerpo actualizado sólo en evidencia de aceptación; relectura exacta y borrador preservado. Estado de checks al corte: khora-ok / gate (47885760410)=in_progress; CI (47885760483)=success; UI Quality (47885760511)=success. No activar auto-merge con marca ready. Vercel Live no se modificó.

**Compuerta compartida:** AGENTS.md blob `c1260411e2de6f53c42809822b9d119857d229d0` delimita frente MCP y exige no apropiarse de otros. El deploy principal existente `.github/workflows/deploy-production.yml` blob `f4a3a02a714717d4eb8a14d5cbdeb6b2012218b6` ya crea Deployment Production fijado a context.sha, escribe ep-main-live.json, verifica el recibo del deployment por SHA y realiza smoke contra khora-web.vercel.app. No reemplazar este flujo ni añadir otro. El P0 permanece en los dos workflows adicionales activos 311370794/311456938 que consultan dominio ajeno/no acreditado y revierten último main sin guardar vínculo causal; el [README de auto-merge/revert](https://github.com/SeryMente/khora/blob/77681cfddcb73bd4565a2c2a4519ae329669c992/.github/workflows/README-auto-merge-revert.md) documenta decisión histórica de automatizar merge y reversión, no autoriza cambiarla ni publicar este candidato por inferencia. Corrección focal a titular de infraestructura: reutilizar recibo EP-IN-080 (ep-medio-architectura.md §§ procedencia/alias, blob `382e4a929a984a96926fd6f9080f80bedd109a0b`), identificar SHA exacto/Deployment Production de evento, comprobar dominio canónico y distinguir SHA pendiente/superado de fallo atribuible; impedir reversión cuando no se acredite el mismo SHA, procedencia del evento o main haya cambiado; no permitir reversión de smoke manual o ajeno. Mantener ruta de rollback autorizada y actualizar documentación/manifiesto sólo por propietario de infraestructura. No se implementa ni ejecuta cambio compartido aquí. Además, integrity-refresh puede producir un commit automático posterior en main: en integración comparar el SHA resultante del merge y cualquier commit posterior (árbol y delta) antes de acreditar live; no revertirlo por error.

**Saldo inmediato:** cerrar gate integral PR; resolver compuerta compartida con titular; autorización expresa para integrar/publicar; luego certificar SHA real, alias y aceptación autenticada en Vercel Live con token efímero autorizado. No revocación global productiva. Quedan pendientes conexión Business y roles/aislamiento efectivos, Jules TASK-003 conforme a su autoridad y reconciliación central/IPZ. El retorno OCP-44/INT-35 anterior sigue vigente, complementado por este recibo; no crear otro encargo o duplicar frente. No se modifica código, datos, workflows compartidos, control ni CDD en este ciclo, ya que no existe nueva directriz permanente.


### Ciclo PAO 07-12-2026 · TASK-002 — integridad del candidato y compuerta pendiente

Mandato temporal reiterado de agotar acciones disponibles; se preserva DG/NI, titularidad y alcance, sin repetir pruebas acreditadas. Directorio R49 blob `94549216f642f5dc77e589db797e2766c4ba9b28`; control generación 10, blob `fc6432f884a8adeea59326adeabd38bc67242797`, confirma que decisiones productivas/irreversibles requieren autorización específica del operador. `local:khora/default` figura sólo como referencia histórica, OCP raíz/revisión no localizados, sin autoridad operativa vigente acreditada para asumir su pipeline; no inferir adjudicación. Integridad R67 no es canon instalado. R4 preservada.

PR #399 DRAFT, base `2c33690adc87f9d59860dac7bd6afcebe3ad4796`, head `77681cfddcb73bd4565a2c2a4519ae329669c992`, no fusionado y sin conflicto declarado; Live READY `dpl_BSg4jVNUTjkwYtgdf5B9XU4LkjWN` sigue en `46235d5edd12f920247a72c0c84f7f1cb31b638e`. Gate E2E [47885760410](https://github.com/SeryMente/khora/actions/runs/47885760410): khora-ok=in_progress; paso activo al corte: Run npx playwright install --with-deps. CI y UI Quality del PR ya SUCCESS, aceptación focal 746 comprobaciones acumuladas, no equivale a aprobación de gate integral. No relanzar por rutina ni declarar éxito mientras no haya recibo.

**Integridad:** AGENTS.md y ep-medio-architectura.md contienen obligación de huellas EP; el manifiesto compartido actual `ep-integrity-manifest.sha256`, blob `1139051e4a7b8882ccfcf0818fb844bedff37e2c`, idéntico en main y candidato, conserva hashes distintos para 12 de los 19 archivos de producto modificados. Los otros siete no pertenecen al alcance declarado de ese manifiesto; uno es el módulo nuevo de política compartida. Calculadas las 19 huellas SHA-256 desde el contenido UTF-8 recuperado por GitHub, con auto-prueba SHA-1/SHA-256 sobre vector abc y verificación de SHA-1 de objeto Git blob (cabecera blob + longitud exacta + NUL + bytes) 19/19 contra GitHub; no se infiere integridad de archivos no examinados ni se modifica el manifiesto compartido. El generador existente scripts/generar_manifiesto_integridad.sh preserva alcance y recalcula hashes; no crear otro manifiesto operativo. La evidencia permite al titular reconciliar 12 entradas ya existentes y decidir explícitamente las siete restantes, en especial el nuevo módulo, antes de acreditar integridad final; cotejar SHA exacto del árbol resultante y relectura del manifiesto. No ampliar alcance del manifiesto ni introducir modificaciones globales unilateralmente. Si se regenera tras merge por el workflow existente, cotejar el commit automático y su efecto en live; no atribuirlo al candidato anterior. No se impone nuevo requisito funcional ni se modifica SHA de producto.

**Saldo:** gate integral; resolver smoke/reversión compartidos y reconciliación de huellas por autoridad de infraestructura; autorización explícita de publicación; aceptación real en Live; cliente Business, roles/aislamiento, Jules y reconciliación central. Se mantienen los retornos previos OCP-44/INT-35; incorporar el delta de huellas a su resolución sin duplicar encargos. No mutación de producto ni Production. No simular persistencia de auditoría o consentimiento externo a partir de pruebas locales.

Las 19 huellas exactas del candidato y las 12 rutas ya declaradas se encuentran en el último ciclo del [OCP](OCP.md). No se duplica el manifiesto.


### Ciclo PAO 07-12-2026 · TASK-002 — autorización de publicación y corrección compartida

A pregunta explícita sobre corregir el smoke y la reversión compartidos, e integrar/desplegar PR #399 tras superar compuertas, Interprete responde literal «Resuelvelo COnsdierate autorizado». Autoridad temporal específica de corrección acotada y publicación condicionada, no nueva F ni permiso de modificar datos/secretos, otros módulos, revocar globalmente o ampliar funciones. Generación 10 intacta, directorio R49 releído `0649320fdd3c44963be213972827686860a49c08`; R4 metodológica permanece. DG/NI no cambian.

Se corrigió en rama del PR #399 el pipeline existente: [492d87d](https://github.com/SeryMente/khora/commit/492d87d5eb4c89e568c64228ec8bdb44e55b6aac). Comprobación única de salud `.github/scripts/verify-khora-live.mjs`: alias canónico y recibo EP-IN-080 antes/después; login esperado saludable; sólo tres 404/5xx atribuibles al mismo SHA califican como fallo confirmado; errores de red, estados ambiguos y procedencia ausente/cambiada no autorizan rollback. Auto-revert exige fuente automática de workflow/repo, Deployment Production, SHA de main, nueva comprobación de salud y procedencia, push no forzado del revert exacto; omite merge/root, revert previo y commits que modifiquen guardas para no restaurar el pipeline inseguro. No se ejecutó reversión real. Despacha ruta productiva existente tras revert confirmado. Deploy principal verifica alias exacto y sólo ejecuta en main. Integrity-refresh corrige ruta de navegación obsoleta (system_navigation_hardened.test.ts) y prefijo duplicado. Documentación/arquitectura alineadas sin cambiar funcionalidad. CI prueba guardas. No nueva infraestructura.

[Prueba aislada exacta](https://github.com/SeryMente/khora/actions/runs/47889796778), job 146876633791: 7/7 pruebas, cinco YAML válidos, generador existente + sha256sum 614/614; se incorporó el recibo completo de huellas sin placeholders, [5447ba8](https://github.com/SeryMente/khora/commit/5447ba8d90bae016c010e270874109191fc5e5c8), lectura exacta. Alcance de 595 a 614 rutas: se retiran dos rutas inexistentes mediante reconciliación del alcance declarado; se incorporan rutas ya exigidas por refresh y archivos del cambio autorizado MCP/pipeline. No se modifica otro archivo de producto por este ajuste.

**Concurrencia real:** main avanzó a `ec4f610ce91f42c7eef891679097e917bdee8035` por Dictado #400, autorización del operador registrada en su commit. Se preservaron los 12 archivos, única coincidencia documental CUSTODIA-DICTADOS.md resuelta aplicando sólo la sustitución literal de vigencia al documento de main, conservando ambos deltas. [Merge de actualización d9c8496](https://github.com/SeryMente/khora/commit/d9c8496736128bef74e251c1dc71d214b03c542a), padres 5447ba8 y ec4f610, manifiesto 614 rutas, recalculadas tres huellas afectadas. Nuevo PR head exacto, 0 detrás, sigue DRAFT no fusionado. Revalidación de manifiesto completo/guardas [47890249617](https://github.com/SeryMente/khora/actions/runs/47890249617) y compuertas PR [CI 47890167339](https://github.com/SeryMente/khora/actions/runs/47890167339), [UI 47890167293](https://github.com/SeryMente/khora/actions/runs/47890167293), [E2E 47890167254](https://github.com/SeryMente/khora/actions/runs/47890167254), pendientes de recibo final al corte. No confundir certificación previa con candidato integrado; no liberar hasta validar el SHA exacto, manifest y main vigentes.

**Siguiente:** verificar compuertas; si todas pasan y main no cambió, marcar PR listo y fusionar con guardia expected_head_sha, respetando automatización existente; cotejar merge/árbol y despliegue Vercel de SHA exacto, alias, prueba de admisión y aceptación real con token efímero autorizado sin exponer credenciales. No repetir comprobaciones sin divergencia; registrar cada resultado y saldo. La autorización de publicación ya no es bloqueo. Restan conexión Business y conciliación central con Integridad (no instalar 1.n).


**Continuación del mismo ciclo — diagnóstico y cierre de la corrección de procedencia:** Dictado #400 está Live READY `dpl_33avduMcnjiUbCXPQuoSbFkhAfrH`, SHA `ec4f610ce91f42c7eef891679097e917bdee8035`, pero el [workflow anterior 47889107014](https://github.com/SeryMente/khora/actions/runs/47889107014), job 146874158899, terminó FAILURE en Verify exact main provenance tras build READY. Logs CLI 68.7.0 suprimen respuesta/error del vercel curl; no atribuir causa única sin ese detalle. [Diagnóstico real sin credenciales](https://github.com/SeryMente/khora/actions/runs/47890958508), job 146880750480: alias canónico /ep-main-live.json 200 con esquema/branch/SHA exactos, raíz 307 al login local esperado; hostname inmutable protegido devuelve 302 en ambos paths. Vercel confirma SSO all_except_custom_domains; no se modifica protección ni se crea enlace, grant o bypass. El entorno de chat devolvió DNS no resoluble y web no accesible; el runner autorizado acredita HTTP real. La lista de archivos Vercel sólo mostró archivo fuente empaquetado y lambdas, no sirve para negar existencia de marcador estático. No hubo mutación de Dictado ni de Live.

[Corrección focal b20b42e](https://github.com/SeryMente/khora/commit/b20b42e36dc29caa7ae0dc55427b6312ef18702b) elimina comprobación redundante con vercel curl de URL inmutable: mantiene inspección autenticada del build y verifica SHA exacto de main y recibo en alias canónico, con hasta 30 intentos y consulta de main antes de cada uno; después comprobación de salud compartida. No cambia lógica MCP ni SSO. Añade prueba contractual, README y ajusta tres hashes del manifiesto. Cuatro archivos del delta releídos exactamente. [Prueba final exacta](https://github.com/SeryMente/khora/actions/runs/47891212547), job 146881666921: 8/8 pruebas, 5 YAML válidos, 614/614 SHA-256, regeneración sin diff; no implica prueba real de reversión o publicación. La revisión d9c8496 había aprobado CI y 614/614; el cambio material exige recertificar compuertas del SHA b20b42e. PR #399 sigue DRAFT, sin merge; nueva evidencia incorporada al cuerpo. Gates exactos [CI](https://github.com/SeryMente/khora/actions/runs/47891169658), [UI](https://github.com/SeryMente/khora/actions/runs/47891169674), [E2E](https://github.com/SeryMente/khora/actions/runs/47891169661): en ejecución al corte. Autorización expresa permanece acreditada; no requerir confirmación repetida ni saltar gates. Siguiente paso condicionado: confirmar los tres resultados exactos y main vigente, marcar listo y fusionar #399; acreditar merge/SHA/Live, alias HTTP 200 marcador exacto y salud, y aceptación real con credencial autorizada. Sin publicación de este candidato al corte. DG/NI, control, CDD y R4 preservados. No se incrementa suite ni código sin nueva brecha material.


### Ciclo PAO 07-12-2026 · TASK-002 — compuertas del candidato definitivo

Mandato reiterado de agotar requerimientos disponibles con máxima calidad y devolver pendientes. Preservar DG/NI, autorización específica de integración/publicación ya registrada, control generación 10 y R4 condicionada. Candidato producto `b20b42e36dc29caa7ae0dc55427b6312ef18702b` y main `ec4f610ce91f42c7eef891679097e917bdee8035` cotejados sin divergencia, PR #399 DRAFT y mergeable, no fusionado. Directorio R49 releído blob `0649320fdd3c44963be213972827686860a49c08` (inscripción heredada pendiente de reconciliación). No mutación de producto ni reinicio de pruebas por rutina.

**Nuevas evidencias:** [CI exacto 47891169658](https://github.com/SeryMente/khora/actions/runs/47891169658) 3/3 SUCCESS, job web 146881514878: 723/723 unitarias y 8/8 guardas, cero fallos/omitidas, typecheck/UI contract aprobados. [UI 47891169674](https://github.com/SeryMente/khora/actions/runs/47891169674): UI Contract SUCCESS, UI E2E en ejecución. [Gate integral 47891169661](https://github.com/SeryMente/khora/actions/runs/47891169661): build y paso npm run e2e SUCCESS, smoke complementario en ejecución; no se afirma gate completo ni número final de E2E hasta logs. Check-runs del SHA exacto CodeQL y Analyze (actions/python/javascript-typescript) SUCCESS; UI E2E y khora-ok pendientes. Protección de rama API 403 (no accesible por integración); no inferir ausencia ni eludir política. Mantener borrador hasta que los dos checks pendientes concluyan SUCCESS y main siga exacto, luego usar merge autorizado con expected_head_sha. No omitir compuertas por tiempo. Manifiesto 614/614 y 8 guardas del recibo anterior permanecen acreditados. No activar OCP 1.n.

**Aceptación pendiente:** tras fusión, acreditar el SHA real resultante, Vercel READY/alias, recibo público exacto y admisión MCP (sin token: 401/challenge; metadatos). Aceptación autenticada exige credencial efímera emitida por mecanismo legítimo (Control MCP), scope mínimo, comprobar tools/list y prueba negativa de expiración/revocación individual. No existe herramienta KHORA-MCP expuesta en el inventario de este chat; no sustituir con credenciales de DB, OAuth falsificado, revocación global ni secretos en conversación. Conexión Business y reconciliación central quedan pendientes. Autorización no es bloqueo; sólo se difiere fusión/despliegue por compuertas pendientes.


**Actualización del mismo ciclo:** Gate integral [47891169661](https://github.com/SeryMente/khora/actions/runs/47891169661), job 146881687054, SUCCESS para SHA `b20b42e36dc29caa7ae0dc55427b6312ef18702b`: 159 E2E aprobadas, 6 omitidas y smoke 4/4 aprobado. CodeQL y los demás checks del candidato aprobados; único check restante UI E2E en [47891169674](https://github.com/SeryMente/khora/actions/runs/47891169674), job 146881711110, en ejecución al corte. PR #399 conserva DRAFT, main `ec4f610ce91f42c7eef891679097e917bdee8035`, mergeable y sin fusión. No modificar código ni relanzar pruebas mientras se ejecuta la última compuerta; fusionar sólo cuando UI E2E apruebe y se verifique nuevamente head/base y main. Autorización específica vigente; persistir y releer cada transición. Sin publicación ni aceptación autenticada productiva todavía.


### Cierre de compuertas e integración autorizada — 07-12-2026

UI E2E [47891169674](https://github.com/SeryMente/khora/actions/runs/47891169674), job 146881711110, SUCCESS 20/20; todos los checks exigidos del candidato `b20b42e36dc29caa7ae0dc55427b6312ef18702b` completados SUCCESS, otros checks externos neutral. Gate E2E 159 PASS, 6 omitidos; smoke 4/4; 723 unitarias, guardas 8/8, manifiesto 614/614, CodeQL SUCCESS. No se modifica código ni se omiten compuertas. Al reconsultar PR #399 se observó transición concurrente DRAFT→ready y luego merge efectuado; no se envió una segunda orden de fusión. [PR #399](https://github.com/SeryMente/khora/pull/399) merged=true, [merge `3d3f277280a8c925a4b0931bda914fd882e4a988`](https://github.com/SeryMente/khora/commit/3d3f277280a8c925a4b0931bda914fd882e4a988), padres base Dictado `ec4f610ce91f42c7eef891679097e917bdee8035` y candidato `b20b42e36dc29caa7ae0dc55427b6312ef18702b`. Árbol exacto de ambos candidato y merge `67cbbf9fbdfde20eeeae6720a34192ac1101742b`. Main acredita integración; Integrity Manifest Refresh [47894725658](https://github.com/SeryMente/khora/actions/runs/47894725658) SUCCESS. [Deploy Production 47894725781](https://github.com/SeryMente/khora/actions/runs/47894725781) iniciado por push de main. Vercel alias aún en `ec4f610ce91f42c7eef891679097e917bdee8035`, dpl_33avduMcnjiUbCXPQuoSbFkhAfrH READY al cotejo. No declarar candidato Live hasta recibo y alias exactos. Pendientes P0: publicación, procedencia y admisión productiva, aceptación autenticada mediante credencial efímera legítima; P1 Business y conciliación central. DG/NI, autoridad 10, CDD y R4 preservados.


### Ciclo PAO 07-12-2026 — bloqueo externo de publicación, sin regresión

Mandato literal: «Enonces que falta? Resuelvelo ya de extremo a extremo sin detenerte.» Continúa la autorización específica de publicación de PR #399, DG/NI y titularidad generación 10; no autoriza gastos, cambio de plan, traslado de infraestructura ni eludir límites del proveedor. Directorio central releído, blob c44c0b5c754453bd30c57be0c210c93abc41686d, inscripción KHORA-MCP heredada, R4 y conciliación pendientes.

**Resultado:** main permanece en merge `3d3f277280a8c925a4b0931bda914fd882e4a988`, árbol certificado exacto. [Deploy Production 47894725781](https://github.com/SeryMente/khora/actions/runs/47894725781), job 146894081825, FAILURE en paso Deploy to Vercel, 2026-12-07T18:48:35.9984617Z, literal: «Resource is limited - try again in 1 day (more than 100, code: "api-deployments-free-per-day").» Checkout, GitHub Deployment, estampado, instalación y settings previos pasaron. No inició build remoto de esta publicación. [Límites oficiales Vercel](https://vercel.com/docs/limits): 100 despliegues por 86400 s en Hobby; no se acredita hora precisa de liberación, no confundir con cuota Blob. Consultas por proyecto/team y SHA de merge/candidato no devuelven deployment reutilizable; alias canónico conserva anterior SHA `ec4f610ce91f42c7eef891679097e917bdee8035`, READY `dpl_33avduMcnjiUbCXPQuoSbFkhAfrH`. No promoción de preview, segundo proyecto, cuenta adicional, gasto ni reintentos repetidos. No se modifica código o producción. CI post-merge e Integrity Refresh SUCCESS; UI Quality post-merge en curso al cotejo; checks pre-merge del árbol idéntico ya aprobados.

**Comprobación real de guarda:** [Auto-Revert on Smoke Fail 47895023227](https://github.com/SeryMente/khora/actions/runs/47895023227), job 146895138511, SUCCESS con disposición «Merge/root, revert or safety-control commit; reviewed recovery required.» No revert ejecutado: main conserva SHA certificado. La restricción de cuota no se convirtió en reversión de código. No afirmar que se comprobó toda ruta de rollback en producción. Gmail muestra avisos de builds de varias ramas de evidencia y producto, incluyendo nuestras ramas MCP; no se acredita desglose de los 100 despliegues. No existe respuesta localizada específica de soporte para este límite; gestiones anteriores Blob no resuelven esta cuota. Evitar más pushes o relanzamientos de prueba innecesarios; no alterar automatización de otros frentes por inferencia.

**Recuperación exacta:** cuando Vercel permita publicar de nuevo, cotejar main, árbol, alias y compuertas. Si main sigue en `3d3f277280a8c925a4b0931bda914fd882e4a988`, reintentar únicamente job fallido del run 47894725781 (GitHub Actions, Re-run failed jobs), sin reconstruir candidato por rutina. Si main avanzó, no relanzar SHA obsoleto: verificar cambios posteriores y ruta productiva del main vigente. Confirmar deployment READY del SHA esperado, alias canónico y recibo EP-IN-080, smoke y metadatos/admisión MCP; aceptar emisión, uso, expiración y revocación individual con credencial legítima efímera y permisos mínimos. No hay herramienta MCP KHORA disponible en este chat y búsqueda de plugins no localiza una conexión específica; no usar credenciales administrativas/DB como sustituto, no exponer secretos ni revocar globalmente. La aceptación real y Business permanecen pendientes. El bloqueo de cuota es externo y no queda resuelto en este turno; no programado ni ejecutado reintento. Conserva retorno a Integridad y estado abierto. No reabrir pruebas aprobadas sin cambio material.

### Ciclo PAO 07-12-2026 — publicación CLI y primera aceptación autenticada

Mandatos temporales: «Busca publicar via cli a ver si puedes, no te detengas hasta haber agotado toda posibilidad»; «Solo intenta pro cli por todas las vias posibles asuime que si se puede»; «Okl resuelve de ee2e»; «Resuelve de extrmeo a extgrmeo, trabaja unso 20 minutos sin deetenerte vuelvo despues». Autorización específica de publicación y prueba real preservada; no nueva F, no activación normativa ni concesión de permisos por inferencia. Registro central KHORA-MCP R49-20261207 releído (blob `66245d31d5e3751d54925f5dd3215d049ade7faf`); control generación 10 intacto; R4 condicionada y reconciliación central pendientes. Esta evidencia sustituye únicamente el estado operativo de bloqueo anterior, sin reescribir antecedentes.

**Publicación recuperada:** reintento acotado de job fallido en [Deploy Production 47894725781, intento 2](https://github.com/SeryMente/khora/actions/runs/47894725781/attempts/2), job `146926751083`, conclusión SUCCESS a 2026-12-07T19:59:12Z. CLI 68.7.0, build remoto READY, verificación exacta de procedencia y smoke `KHORA_LIVE_HEALTHY` 19:59:05Z. Vercel `khora-web` proyecto `prj_hRN86BKITXYKTnNlp0ygVhaMwFfx`, deployment `dpl_GQ1PCMJKoW1tv2ZWy4XzpZYNMNPz`, source cli, target production, alias `khora-web.vercel.app`, SHA `3d3f277280a8c925a4b0931bda914fd882e4a988` coincidente con main; sin cambio de código, cuenta, plan o guardas. Recibo `https://khora-web.vercel.app/ep-main-live.json` releído por CLI en PC-14 con SHA exacto y `publishedUtc=2026-12-07T19:54:00Z`. Metadatos OAuth AS/resource HTTP 200; GET MCP sin credencial 401; POST tools/list sin credencial y con valor inválido 401 y WWW-Authenticate presente. Dos registros stderr en Vercel de advertencia de compatibilidad futura de pg-connection-string/SSL (no errores funcionales acreditados, no ampliar alcance ni relajar SSL). No afirmar ausencia exhaustiva de incidentes.

**Primera aceptación productiva con credencial legítima:** el operador suministró un token manual para esta prueba. No copiar, reproducir, almacenar, identificar por prefijo/huella ni reenviar fuera del endpoint autorizado. La primera vía de portapapeles de PC-14 devolvió `CLIPBOARD_TOKEN_NOT_MATCHED` antes de enviar una petición; no era un fallo del MCP. Prueba directa posterior por Node CLI mediante entrada estándar en proceso efímero de PC-14, HTTP POST JSON-RPC tools/list al endpoint canónico, HTTP 200, 12 herramientas: cuatro Jules read (list_sources, list_sessions, get_session, list_activities); cuatro Custodia (catalogo, archivos, revisiones, verificar_integridad); cuatro norm (open_turn, apply_principle, verify_turn, release_turn). El código de `khora-web/lib/server/mcp-tool-contract.ts` y el filtro de `khora-web/app/api/mcp/route.ts` del SHA publicado explican visibilidad compatible con `jules:read`, `custodia:metadata:read`, `custodia:integrity:verify`, `norm:turn`; no se acreditaron los scopes almacenados ni la vigencia concreta del token. No se invocaron herramientas normativas ni se escribió en Jules. El perfil observado no equivale al perfil mínimo propuesto de tres herramientas. No se acredita aún una prueba negativa de llamada con scope ausente, lectura mínima real, caducidad/revocación individual ni conexión nativa Business. Se inició una segunda comprobación CLI de initialize/list/lectura metadata/scope negativo, pero la conexión RDC devolvió estado pendiente antes de entregar proceso; no hay recibo ni envío de credencial en esa segunda comprobación al corte. La credencial compartida en chat se considera expuesta; no reutilizar fuera de la prueba ni registrar, revocar individualmente si sigue activa, jamás revocación global. No se asume que el token tenga cinco minutos por haberlo solicitado como preset. Pruebas aisladas previas de expiración/revocación conservan su evidencia, no equivalen a producción.

**Saldo TASK-002:** [x] publicación CLI; [x] procedencia y smoke; [x] admisión no autenticada negativa y metadatos OAuth; [x] autenticación manual y catálogo real limitado; [ ] handshake/lectura mínima y negativa de scope con credencial autorizada; [ ] acreditar emisión y caducidad/revocación individual en Live (preset/custom), y [ ] cliente ChatGPT Business autenticado/roles/aislamiento. No inventar acceso a herramienta nativa inexistente, usar sesión legítima del propietario y permisos mínimos. Próximo paso: completar pruebas restantes con token efímero individual en el mismo host; conservar compatibilidad y seguridad. No relanzar publicación, cambiar código ni reabrir compuertas aprobadas sin divergencia. TASK-003, responsabilidad Jules y demás backlog preservados.

**Retorno OCP-44/INT-35:** Integridad, reconciliar la entrada única KHORA-MCP de `SeryMente/metodologia/main/DIRECTORIO-WORKSPACE.json` R49, sin modificar control generación 10 ni inferir conversación activa. Fuente candidata viva `SeryMente/khora:ocp/khora-mcp/incorporacion-r49-20261207`, localizador `docs/frentes/observabilidad-mcp/{OCP.md,CORPUS-DIRECTRICES.md,BACKLOG-CHECKLIST.md,CONTROL-RESPONSABILIDAD.json}`; preservar v0.3.13 de origen y los SHA de expediente/control, acreditar escritura y relectura con lease. Publicación CLI y primera aceptación productiva se acreditan en el presente recibo; retoma R4 por brecha ancestral IPZ/contrato y enlace vigente. No activar 1.n ni MCP normativo, no cerrar TASK-002/003 sin criterios restantes.

### Ciclo PAO 07-12-2026 — normalización transversal y poda del catálogo MCP

**Mandato de Interprete:** «lo que quiero es eliminar esa clasificación que surgió, digamos orgánica conforme a la necesidad y hacer que todas las herramientas que ahora están disponibles sean las mismas para todos los frentes, porque de todas maneras, o sea, está bien si las puedo diferenciar y nada más darles acceso compartimentalizado. Pero tampoco tengo un problema en darles acceso completo a todas las herramientas y no me sirve nada que estén categorizadas por dictado, Jules, etcétera. […] normalizar el conjunto de herramientas, deduplicarlas en caso de que haya duplicados, podar el conjunto de herramientas, por así decirlo, para que solamente esté lo esencial y aterrizar esta versión del MSP.»

**Decisión técnica proporcional:** catálogo común de Cora independiente del OCP consumidor; la selección completa solicita explícitamente los ocho scopes generales ya existentes, la personalizada muestra capacidades funcionales, no nombres de frentes. No otorgar permisos automáticamente por pertenencia a un frente, ni fusionar lectura/escritura, sujetos, recursos o ACL. Preservar los tokens existentes y sus vigencias (incluidas personalizadas) y la frontera exclusiva de registros de voz de 24 h. Este último perfil no es sólo una clasificación estética: filtra datos por procedencia y tiene esquemas especializados, fuente de audio y diálogo. Mantenerlo como restricción opcional, no otorgarlo por defecto ni ampliar los tokens anteriores. No activar MCP normativo de Metodología ni alterar Jules/ACL ni las compuertas normativas vigentes.

**Candidato implementado, no Live:** [PR #403 DRAFT](https://github.com/SeryMente/khora/pull/403), rama `ocp/khora-mcp/catalogo-transversal-20261207`, SHA `7c8fbe89b1ae132b99acc027d7a5fce7b6017ff5`, base main/Live certificado `3d3f277280a8c925a4b0931bda914fd882e4a988`. 31 nombres invocables conservados; 28 nombres canónicos en descubrimiento de acceso completo objetivo (reducción 3/31 = 9.677%). Alias `khora_estado_vivo`→`khora_observacion_instantanea`, `khora_leer_volcado`→`khora_custodia_leer_archivo`, `khora_leer_audio`→`khora_custodia_leer_audio`. Mismos servicios de negocio en las parejas; esquemas/guardas históricos diferentes se mantienen. Ocultar redundante sólo DESPUÉS del filtro por permisos, si su canónico ya es visible; conservar llamadas directas antiguas y descubrimiento alternativo cuando scope histórico no concede canónico. No confundir poda del catálogo con retirada física de API ni considerar duplicados el inventario, búsqueda, recuperación, versiones, diagnóstico y eventos incrementales por similitud nominal. Se conservan siete acciones externas Jules, no se modifica su módulo, y cuatro pasos normativos existentes con su gate; coordinación necesaria antes de retirar contratos o modificar autoridad. Nueve archivos modificados: política de presentación/selección, contrato de alias, route de descubrimiento, Control MCP, dos archivos de pruebas, dos documentos de contrato, manifiesto con siete hashes recalculados contra base exacta (sin ampliar alcance). No migraciones, dependencias, mutaciones de datos, claves ni grants nuevos.

**Verificación:** diff y relectura de rama/parent exactos y 9 archivos; PR draft mantiene producción intacta. Pruebas nuevas cubren las 256 combinaciones de scopes en función de deduplicación, catálogo 28 por transporte SDK real con servicios sustituidos, compatibilidad directa de nombres históricos, denegación sin scope y selección completa explícita. No afirmar pruebas ejecutadas antes de recibo. [CI push](https://github.com/SeryMente/khora/actions/runs/47934981708), [CI PR](https://github.com/SeryMente/khora/actions/runs/47935020139), [Gate](https://github.com/SeryMente/khora/actions/runs/47935020104), [UI](https://github.com/SeryMente/khora/actions/runs/47935020200) en curso al corte. Pendiente prueba visual de control y aceptación con credenciales reales, certificación de Live, adopción nativa Business. La denominación histórica full_access de khora_mcp_health acredita sólo sus tres scopes de núcleo, no los ocho de la selección completa; aclarar contrato de salud sin romper consumidores. Las operaciones específicas de fuente/diálogo en el perfil restringido no se extrapolan al catálogo general sin revisar su contrato/propietario. Antes de eliminar nombres físicamente, inventariar consumidores, probar migración y compatibilidad, coordinar con Custodia/Jules; ninguna retirada irreversible sin ese cotejo. No se afirma que cada herramienta se haya invocado en producción.

**NI inmediato:** completar compuertas del candidato #403, revisar compatibilidad de consumidor y experiencia, acreditar autorización específica para integrar/publicar esta nueva revisión; posteriormente verificar SHA exacto Live y aceptación autenticada. Conserva DG, TASK-002/003 y resto del backlog. R4 condicionada de KHORA-MCP, control gen 10 inalterado, directorio R49 y reconciliación ancestral IPZ pendientes. No crear tarea/frente duplicados ni declarar cierre del MCP. IF01 DIRECTA/DETERMINISTA→CONTINUAR_ORDINARIO, sin Codex ni cambio de plan.

### Pulido de Control MCP — 07-12-2026

Literal de Interprete: «Muy bien, pule bien el diseño». En el mismo PR #403, revisión candidata `4a213cd458488110d6b2097f8930e70c0afcbbbc` (base Live `3d3f277280a8c925a4b0931bda914fd882e4a988`), se refinó exclusivamente la superficie existente `/sistema/mcp` y sus pruebas. Jerarquía visual, tipografía proporcional, tema canónico claro/oscuro, campos etiquetados, acceso completo explícito vs personalización desplegable, resumen visible de permisos, advertencia de escritura/aprobación y dependencias normativas sin concesión implícita. Estado desconocido de revocación ya no se presenta como generación válida; recuperación local, tokens activos y revocación global quedan separados. No cambio de rutas, catálogo de 28 canónicas/31 invocables, scopes, vigencias, servidores, confirmaciones, APIs, ACL, datos o dependencias. Tres archivos en el delta de pulido: página, prueba E2E existente y manifiesto; dos huellas reconciliadas con base exacta. Pruebas nuevas de navegador para escritorio y móvil cubren selección, vigencia, emisión con fixture y estado no confirmado; capturas se adjuntan antes de emitir el secreto sintético. CI del SHA nuevo iniciada: [run 47936173197](https://github.com/SeryMente/khora/actions/runs/47936173197). Los 727/727 unitarios del SHA anterior siguen siendo evidencia histórica, no certificación del nuevo. Sin publicación ni integración; conservar autoridad generación 10 y retoma R4 condicionada. NI: compuertas del nuevo SHA, revisión visual y autorización productiva específica. No se añaden capacidades.

### Certificación del pulido · PAO 07-12-2026

Mandato literal: «Continua agotando los requerimientos que tenemod sispoinibles. Cubre el maximo terreno, con la mas alta calidad, sin detenerte o parar de trabajar hasta gastar el time out del turno.» Retoma ordinaria del NI del PR #403, sin nueva F ni transferencia. Directorio R49-20261207 releído, blob `fbbdf73f59f7b9963923dae096756f2702b9244a`, inscripción exacta KHORA-MCP, control gen 10 intacto. CDD y OCP candidato vivos conservados; retoma R4 condicionada por reconciliación central/ancestral pendiente.

**Candidato exacto `4a213cd458488110d6b2097f8930e70c0afcbbbc`:** [CI PR 47936186739](https://github.com/SeryMente/khora/actions/runs/47936186739) 3/3 SUCCESS; 727/727 unitarias, 0 fail, 0 skip; 256 combinaciones de scopes verificadas, 28 nombres canónicos/31 invocables, compatibilidad directa, selección completa y autorización previa a deduplicación. Typecheck, UI Review, UI Contract, CodeQL SUCCESS. [UI Quality 47936186898](https://github.com/SeryMente/khora/actions/runs/47936186898) 24/24 E2E PASS; las cuatro comprobaciones nuevas de Control MCP (elección explícita/permisos/vigencia/emisión sintética y generación no confirmada en escritorio/móvil) PASS. Capturas adjuntas en resultados locales Playwright, no exportadas en artifact de UI Quality; no afirmar inspección visual directa ni aceptación real de credenciales. [Gate integral 47936186892](https://github.com/SeryMente/khora/actions/runs/47936186892): build SUCCESS, estado al corte en ejecución: Run npm run e2e. No sustituir evidencia de ese gate por la suite focalizada.

**Integridad independiente:** alcance de manifiesto 614/614 preservado por comparación de árboles Git exactos y huellas; 606 blobs/modos y SHA-256 declarados sin cambio respecto de base certificada `3d3f277280a8c925a4b0931bda914fd882e4a988`; 8 archivos declarados modificados recalculados SHA-256 tanto en base como candidato, concordancia 8/8, 0 excepciones, sin rutas añadidas/duplicadas. Hash de control probado con vector conocido. Diferencia de producto 10 archivos, tres commits adelante/cero detrás, ningún cambio de dependencias, migraciones, ACL, pipeline, handlers de negocio o grants. No se modifica código en este ciclo. El PR contiene el recibo actualizado. Distinciones: `khora_mcp_health.full_access` sigue siendo el diagnóstico de tres scopes de núcleo, no el acceso completo de ocho; perfil exclusivo de voz conserva filtros y campos específicos; el propietario autorizado por Jules puede iniciar sesiones sin aprobación manual de plan conforme al contrato heredado. No cambiar autoridad modular ni este comportamiento sin autorización.

**Publicación:** cinco contextos Vercel fallidos con mensaje literal `Deployment rate limited — retry in 24 hours.` para el SHA candidato; listado por proyecto khora-web y SHA no devuelve deployment. No acreditar Preview ni atribuir fallo de código al rechazo de cuota. Production sigue READY en `dpl_GQ1PCMJKoW1tv2ZWy4XzpZYNMNPz`, SHA `3d3f277280a8c925a4b0931bda914fd882e4a988` igual a main. PR #403 DRAFT, mergeable true / mergeable_state unstable. La lectura administrativa de protección de rama responde 403; no se cambian protecciones ni se presume ausencia. El auto-merge de khora-ok puede fusionar un PR no draft; mantener draft hasta acreditar autorización productiva específica y compuertas. No generar nuevos Preview ni eludir cuotas. Una vez autorizado y acreditado el gate, revalidar base/candidato y compuertas, integrar sólo el cambio aceptado sin revertir ajenos; usar workflow CLI existente, verificar alias/SHA exacto, READY y smoke; si cuota bloquea, aplicar recuperación selectiva autorizada y no promover build ajeno. Aceptación real restante: sesión legítima sin exposición de credencial, catálogo 28 con acceso completo, lectura mínima autorizada, negativa de scope, expiración y revocación individual, cliente Business; no ejecutar escritura Jules ni activar MCP normativo. No revocar todos los accesos.

**Saldo:** reducción de brecha por CI y UI E2E confirmadas, integridad verificada. Pendientes acotados: gate integral, inspección visual directa (no disponible en artifact), autorización/merge y publicación, aceptación real. Conservar TASK-002/003 y reconciliación de Integridad. IF01 DIRECTA/DETERMINISTA, no Codex ni gasto. No afirmar ejecución continua durante un periodo garantizado.
