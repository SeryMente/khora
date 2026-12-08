# Servidor MCP de Khora — documento canónico

**Estado:** [revisión #296](https://github.com/SeryMente/khora/pull/296) fusionada a main por autorización expresa del operador, commit `93b77fc0cc1b3fb62ca69fdc725d18f8730bc6ee`. Despliegue y recuperación de dictados no acreditados. **Base:** `dbc73afada1ad29abf46f4599d22cc3158a9a986`. Este documento reúne el contrato operativo del servidor multiuso; el [sprint](../../docs/SPRINT-MCP-OBSERVABILIDAD-DICTADO.md) conserva únicamente historia y evidencias. No acredita despliegue, recuperación completa ni compatibilidad no probada.

**Orientación:** [conexión](#conexión) · [catálogo](#catálogo) · [contratos](#contratos) · [ciclo](#ciclo-normativo) · [seguridad](#autorización-y-configuración) · [datos](#datos-y-efectos) · [diagnóstico](#diagnóstico) · [compatibilidad](#compatibilidad) · [pruebas](#pruebas-y-mantenimiento).

## Conexión

- **Producto:** Khora. **Protocolo:** Protocolo de Contexto de Modelos (MCP). **Componente:** un servidor multiuso, no uno por capacidad.
- **Recurso:** `https://khora-web.vercel.app/api/mcp`. GET/POST mediante transporte HTTP transmisible del SDK 1.30.0, sin identificador de sesión de transporte; el ciclo normativo sí persiste. No se acredita stdio ni un punto SSE separado.
- **Descubrimiento:** `/.well-known/oauth-protected-resource` y `/.well-known/oauth-authorization-server`; recurso, issuer y audiencia deben concordar. El SDK negocia su protocolo; la versión del paquete/servidor no es la versión negociada.
- **Petición:** Bearer en `Authorization`; JSON y aceptación de `application/json` / `text/event-stream` según el cliente. No poner credenciales en mensajes, URL, repositorio ni evidencias.

**Recorrido mínimo:** comprobar admisión real del cliente → configurar recurso → autorizar permisos efectivos mínimos → autenticar → descubrir `tools/list` → abrir ciclo → operar → registrar principios → verificar → liberar. Un Bearer manual no elimina los controles normativos ni demuestra compatibilidad.

Antes de ejecutar ese recorrido desde otra plataforma, resolver la identidad normativa: hoy el código impone **ChatGPT**, también en tokens, persistencia y formato visible. No suplantarla desde Notion. Cambiar identidad/admisión de clientes requiere aprobación específica; no forma parte de esta propuesta. No ofrecer instalación de un clic ni configuración importable sin soporte probado del cliente.

## Catálogo

**Normalización candidata (2026-12-07):** catálogo transversal, independiente del frente consumidor. Control MCP ofrece selección explícita de todas las ocho capacidades generales del propietario o selección personalizada con etiquetas funcionales. No cambia scopes de transporte, ACL, vigencia, tokens anteriores ni permisos por identidad. El perfil exclusivo de registros de voz conserva su frontera real y límite de 24 h; no forma parte de la selección completa general. El catálogo completo anuncia **28 herramientas canónicas**; se conservan 31 nombres invocables, tres de ellos alias de compatibilidad. `tools/list` primero aplica autorización y después oculta un alias únicamente si su contraparte canónica ya está autorizada y visible. No concede acceso nuevo por deduplicación.

`?` indica opcional; los demás campos son obligatorios. Las herramientas sustantivas históricas añaden **`_norm_turn_token`** (mínimo 16 caracteres), **`_thinking_mode`** y **`_output_format_version`**. Excepción deliberada: las siete herramientas `khora_custodia_*` son consultas de solo lectura, usan scopes propios, identidad del propietario exacta, predicados SQL por actor y guardia del grupo `khora_custodia_reader`; no abren ciclo normativo ni pueden mutar información. Modos: `THINKING`, `INSTANT`, `UNKNOWN`, `UNAVAILABLE`; no inventar una señal observada. La versión deriva de `REQUIRED_OUTPUT_FORMAT_VERSION`: **v1.7.7** en esta base. La gobernanza usa NORM-CHECK **v0.5.0**, verificador `norm-check/0.5.0`; servidor anunciado `khora-mcp` **1.3.0**. Son versiones distintas.

| Herramienta / propósito | Entradas de negocio | Salida principal / límite |
|---|---|---|
| `khora_custodia_catalogo` / inventario de recuperables remotos | `limite?` (1–100), `cursor?` firmado | Todas las sesiones remotas del propietario, incluidas incompletas, selladas, sin checkpoint y sin partes. Cursor fijado a actor y huella del inventario. Solo metadatos; no texto, snapshot, URLs ni bytes |
| `khora_custodia_archivos` / inventario de archivo | `limite?` (1–100), `offset?` | Registros archivados del propietario, paginados; metadatos, folio, estado, hashes y estado de audio, sin transcripción ni URL de Blob |
| `khora_custodia_revisiones` / historial de recuperaciones | `session_id`, `limite?` (1–100), `cursor?` firmado | Revisiones persistidas, timestamps de servidor/cliente, hashes y manifiesto/partes; no devuelve texto o snapshot. Verificación almacenada no equivale a relectura física |
| `khora_custodia_leer_recuperacion` / leer recuperación textual | `session_id`, `revision_id?` | Última revisión o revisión específica; descifra texto, comprueba SHA-256 y consistencia del snapshot, y devuelve metadatos permitidos. Señala explícitamente que IndexedDB local no es visible |
| `khora_custodia_leer_archivo` / leer transcripción archivada | `id` (folio o UUID), `version?` | Contenido verbatim actual o versión histórica del archivo; propietario validado en resolución, consulta principal e historial |
| `khora_custodia_leer_audio` / leer audio por bloques | `id`, `formato?`, `parte?`, `offset_bytes?`, `limite_bytes?` (1–262144), `sha256_esperado?` | Bytes Base64 después de relectura, descifrado y SHA/longitud; el bloque tiene tope de 256 KiB. No presenta la metadata del reproductor como prueba de disponibilidad física |
| `khora_custodia_verificar_integridad` / verificar objetos originales | `session_id`, `limite?` (1–50), `despues_de_parte?` | Relee B2 y compara longitud/SHA por parte; devuelve estados `VERIFIED`, `MISMATCH`, `MISSING` o `UNVERIFIABLE`, con tope acumulado 32 MiB/45 s por llamada. No revela URLs ni bytes y no altera objetos |
| `khora_resumen` / dimensionar volcados | `fecha_inicio?`, `fecha_fin?`, `estado?` | `por_estado`, `total`, `filtros_aplicados`; agregados, no contenido |
| `khora_listar_volcados` / inventariar | `estado?`, `fecha_inicio?`, `fecha_fin?`, `orden?` (`ASC`/`DESC`), `limite?`, `offset?` | `volcados`, `limite`, `offset`, `total_retornados`; extracto de 300 caracteres, no verbatim completo; máximo 100 |
| `khora_leer_volcado` / alias de compatibilidad para `khora_custodia_leer_archivo` | `id` (folio o UUID), `version?` | Actual: metadatos, `texto`, `error_descifrado`; histórica: `volcado_id`, `folio`, `titulo`, `version`, `texto`, `sha256`, `motivo`, `creado_en`, `usuario`, `es_version_historica` |
| `khora_buscar_volcados` / localizar una frase | `busqueda`, `limite?`, `offset?` | `busqueda`, `total_coincidencias`, `limite`, `offset`, `resultados` con fragmentos y posición; máximo 100; no texto completo |
| `khora_versiones_volcado` / conciliar versiones | `volcado_id` | Identidad, estado, versión/aprobación, `versiones`, `auditoria`; no sustituye la lectura de cada versión |
| `khora_listar_audios` / inventariar audio | `limite?` (1–100), `offset?` | Capturas del propietario, incluidas abiertas; partes y estado del MP3. El índice no certifica los bytes. Requiere `volcados:read` y ciclo normativo. |
| `khora_leer_audio` / alias de compatibilidad para `khora_custodia_leer_audio` | `id` (sesión, UUID o folio), `formato?` (`original`/`mp3`), `parte?`, `offset_bytes?`, `limite_bytes?` (1–262144) | Bytes Base64 tras relectura, descifrado y comprobación de tamaño/SHA-256; `siguiente_offset` hasta null. Original por parte ordenada; MP3 derivado completo. No genera voz ni muta datos. Solo propietario. |
| `khora_ui_review` / revisar representación | `pantalla?`, `volcado?`, `solo_metadatos?` | Inventario o HTML con corpus real; controles sin respuesta. Pantallas: ingreso, archivo, revision, aprobacion, ingesta, registro, grafo |
| `khora_observacion_instantanea` / estado observado | `session_id?` | `runtime`, actividad de cinco minutos, última observación, sesiones, fallos, `event_cursor`, almacenamiento e interpretación; umbral de estado obsoleto 15 000 ms |
| `khora_estado_vivo` / alias de compatibilidad para `khora_observacion_instantanea` | Ninguna | Reutiliza la observación instantánea sin filtro; no es una fuente distinta |
| `khora_eventos_desde` / lectura incremental | `cursor?` entero ≥0, `limite?` entero 1–200, `session_id?` | `cursor_entrada`, `cursor_siguiente`, `limite`, `retornados`, `hay_mas`, `eventos`; continuar con el cursor devuelto |
| `khora_eventos_recientes` / diagnóstico retrospectivo | `segundos?`, `limite?`, `session_id?`, `component?`, `severity?`, `outcome?`, `fase?`, `scope?`, `category?` | `ventana_segundos`, `limite`, `retornados`, `eventos`; ventana 1–86400 s (300 predeterminado), 1–200 eventos (50 predeterminado) |


| `jules_list_sources` / fuentes conectadas a Jules | `page_size?` (1–100), `page_token?` | `jules:read`; devuelve fuentes y `nextPageToken` |
| `jules_list_sessions` / sesiones Jules | `page_size?` (1–100), `page_token?` | `jules:read`; devuelve sesiones y token de paginación |
| `jules_get_session` / estado de sesión | `session_id` | `jules:read`; devuelve estado, URL, outputs y tiempos reportados por Jules |
| `jules_list_activities` / mensajes y retroalimentación | `session_id`, `page_size?` (1–100), `page_token?` | `jules:read`; mensajes del agente/usuario, plan, progreso, terminación y fallos |
| `jules_create_session` / delegar desarrollo | `source`, `starting_branch`, `prompt`, `title?` | `jules:write`; fuerza `requirePlanApproval=true` y `AUTO_CREATE_PR` |
| `jules_send_message` / responder a Jules | `session_id`, `prompt` | `jules:write`; el POST aceptado no prueba que Jules ya haya respondido |
| `jules_approve_plan` / aprobar plan | `session_id`, `plan_id`, `plan_sha256` | `jules:write`; relee sesión/plan dos veces y exige ID/huella actuales + estado `AWAITING_PLAN_APPROVAL`; el API upstream no ofrece precondición atómica, por lo que T22 conserva un residual TOCTOU |

**Permisos efectivos:** las siete herramientas nuevas de Custodia se distribuyen entre `custodia:metadata:read`, `custodia:content:read` y `custodia:integrity:verify`; no requieren `norm:turn`. Las ocho herramientas históricas de volcados/audio requieren `volcados:read` **y** `norm:turn`; las cuatro de observabilidad, `runtime:read` **y** `norm:turn`; las siete herramientas Jules requieren el scope `jules:read` o `jules:write` que corresponda, **sin** `norm:turn`; mantienen sus controles de acceso específicos. Todo scope de lectura (`custodia:*:read`, `custodia:integrity:verify`, `volcados:read`, `runtime:read`) exige el correo de `MCP_ALLOWED_EMAIL`; las consultas SQL vuelven a filtrar por ese propietario. La respuesta `tools/list` oculta herramientas cuyos scopes efectivos no estén concedidos.

| Herramienta / propósito | Entradas (sin los tres controles sustantivos) | Permiso / salida y efecto |
|---|---|---|
| `khora_mcp_health` / diagnóstico de acceso completo | `thinking_mode`, `output_format_version` | Publica los tres permisos. Informa `ok`, `status`, `full_access`, `missing_scopes`, versiones/hashes o razón de indisponibilidad. Una concesión parcial produce `DEGRADED`, no prueba caída total ni exige ampliar permisos para una tarea parcial |
| `khora_norm_open_turn` / fijar ciclo y fuentes | `conversation_id?`, `turn_number?` entero positivo, `thinking_mode`, `output_format_version` | `norm:turn`; persiste/reutiliza turno, devuelve identidad, intento, token y snapshots; ver contrato ejecutable |
| `khora_norm_apply_principle` / registrar siguiente principio | `turn_token`, `folio` (`P` + tres dígitos), `status` (`A`/`N`/`C`), `anchor?`, `reason_code?` | `norm:turn`; ledger persistido, secuencia, total, siguiente principio, completitud; A/C requieren anchor válido y N razón válida |
| `khora_norm_verify_turn` / verificar y registrar | `turn_token`, `receipt` completo | `norm:turn`; `result`, `verification_record`, persistencia/cierre o siguiente intento; solo `VERIFIED` cierra |
| `khora_norm_release_turn` / liberar salida verificada | `turn_token` | `norm:turn`; `VERIFIED_RELEASE`, salida/hashes, token de liberación y caducidad; no libera un intento incompleto |

**ACL efectiva de Jules:** `jules:read` y `jules:write` son scopes necesarios, no concesiones globales. Cada llamada exige además una fila activa exacta en `khora_private.jules_source_acl` para el sujeto autenticado, el recurso `sources/...` y la rama literal. Fuentes, ramas y sesiones se filtran en servidor; una sesión sin contexto verificable se deniega. La creación consulta `sources.get` y confirma que la rama exista antes de `sessions.create`. El rol usado por `KHORA_READONLY_DATABASE_URL` solo necesita `USAGE` sobre `khora_private` y `SELECT` sobre la ACL, una vez identificado su rol real. Detalle: [JULES-ACCESS-CONTROL.md](./JULES-ACCESS-CONTROL.md).

**No confundir capacidades:** listar/buscar no recupera verbatim; observabilidad no lee dictados; revisión devuelve representación, no una interfaz interactiva; salud diagnostica, no sustituye una operación. `DEGRADED` con permisos parciales no prueba caída total ni justifica conceder todos los permisos.

**Límites concretos:** listado/búsqueda usan límite predeterminado 20, máximo 100 y offset desde 0; la búsqueda omite filas que no puede descifrar. `eventos_desde` ordena por id ascendente y obtiene una fila adicional para calcular `hay_mas`; continuar con `cursor_siguiente`. Los eventos recientes no proporcionan una recuperación histórica exhaustiva. Severidades: `INFO/WARN/ERROR/CRITICAL`; resultados: `SUCCESS/FAILURE/PARTIAL/SKIPPED/PENDING`. La observación puede agregar sesiones activas fuera del filtro: no presentar `session_id` como aislamiento global. Estado con más de 15 segundos es obsoleto, no prueba de sesión cerrada.

## Contratos

**Fuente de scopes común:** `lib/mcp-access-policy.ts` define los permisos del recurso, OAuth y Bearer manual, y las restricciones de propietario. `lib/server/mcp-tool-contract.ts` conserva la matriz de 31 nombres registrados y sus tres alias de descubrimiento. La matriz y los esquemas registrados siguen siendo la fuente de verdad; la deduplicación no cambia la autorización de llamada directa. Custodia usa esa matriz para anunciar y exigir el mismo permiso; los tres perfiles comparten registro y diagnóstico sin fusionar sus límites. **Fuente ejecutable única:** cada forma Zod registrada en [route.ts](../app/api/mcp/route.ts) genera el JSON Schema de `tools/list` mediante [mcp-tool-contract.ts](../lib/server/mcp-tool-contract.ts). No mantener una lista manual paralela. Publicación exterior: `additionalProperties: false`; una llamada directa al SDK elimina claves exteriores desconocidas en lugar de rechazarlas. El comprobante conserva extras, incluso anidados: no eliminar evidencia firmada.

El comprobante `receipt` se comparte con el verificador mediante [normative-receipt-schema.ts](../lib/server/normative-receipt-schema.ts). Todos estos campos son obligatorios:

| Campo | Contrato estructural |
|---|---|
| `protocol`, `protocol_version` | `NORM-CHECK`, `v0.5.0` |
| `cycle` | `id` no vacío; `attempt` entero ≥1 |
| `si` | `version`; `git_commit_sha` y `git_blob_sha` hexadecimales minúsculos de 40; `sha256` y `manifest_sha256` de 64 |
| `methodology` | `version`; commits/blobs de 40 y `sha256` de 64 |
| `input_sha256`, `output_sha256`, `evidence_sha256` | Hexadecimales minúsculos de 64 |
| `nonce` | Cadena de 16–128 caracteres |
| `principles` | Lista no vacía; `folio` y estado `A/N/C`; A/C exige `anchor` conforme a `^[A-Za-z][A-Za-z0-9._:-]{0,63}$`; N exige `reason_code` conforme a `^[A-Z0-9_:-]{1,32}$` |
| `output` | Texto candidato completo, no vacío; no un extracto ni un comprobante |
| `output_header`, `methodology_output_header` | Al menos 32 caracteres no blancos tras trim en la validación básica |
| `created_at` | Cadena ≥10 caracteres e interpretable por Date.parse |
| `runtime` | `platform = ChatGPT`, modo admitido y versión de salida vigente |

Los extras permitidos no sustituyen campos obligatorios ni se convierten silenciosamente. `cycle.id` solo blanco, fechas inválidas y encabezados blancos se rechazan semánticamente aunque un JSON Schema estructural pueda admitirlos. Los tipos públicos exportados se conservan; un campo auxiliar presente con tipo inválido no se repara.

**Ejemplos válidos sin secretos:** `input(name)` y `receipt()` en [mcp_contract_concordance.test.ts](../tests/unit/mcp_contract_concordance.test.ts) generan entradas completas para las quince herramientas y se prueban contra publicación y registro reales. Son fixtures sintéticos ejecutables en aislamiento: sus tokens/hashes no autorizan uso productivo ni acreditan un ciclo verificado. La estructura exacta evoluciona en el esquema, no en copias de JSON en guías.

## Ciclo normativo

1. **OPEN:** `khora_norm_open_turn` fija SI (Sistema de Instrucciones) y metodología de `SeryMente/metodologia`, contrastando H1 → lectura → H2; solo acepta snapshot estable. Emite identidad de ciclo, intento, nonce, token, manifiesto y encabezados. Token de turno: 12 horas según la implementación.
2. **TAREA:** las diez herramientas sustantivas verifican actor, ciclo, intento, nonce, snapshot y contexto de runtime antes de invocar el servicio. Los tres controles se retiran antes de pasar argumentos al manejador de negocio.
3. **APLICACIÓN:** `khora_norm_apply_principle` persiste el siguiente folio en el orden canónico; no admite saltos/reordenación. A=aplicado, N=no aplicable, C=conflicto resuelto. Las condiciones de anchor/razón también se comprueban en el servicio.
4. **VERIFY:** bloquea turno, coteja ledger completo/ordenado con receipt, calcula hashes y valida fuentes históricas, cobertura (faltantes, duplicados, desconocidos), encabezados y salida. Solo `VERIFIED` cierra; `INVALID/INCOMPLETE` conserva el intento y prepara el siguiente. No reutilizar token de intento anterior/cerrado.
5. **RELEASE:** solo tras verificación consistente libera salida/hash, orden y comprobante; emite `VERIFIED_RELEASE` y token de liberación de cinco minutos. No es permiso para saltar verificación en otro ciclo.

**Persistencia:** `normative_turns` mantiene turno/ledger; `normative_receipts`, intentos. `(cycle_id, attempt)` es único: no sobrescribir rechazos; existe respuesta idempotente para intentos ya guardados. El bootstrap/migraciones existentes se conservan; no se aplica ninguna migración por esta propuesta.

**Registro de salida:** `verification_record` es una proyección de `normative_receipts`, no otra fuente persistida. `schema = cycle-verification/v1`; incluye `cycle_id`, `attempt`, `status`, `evidence_sha256`, `si_version`, `si_git_commit_sha`, `si_sha256`, `manifest_sha256`, `methodology_version`, `methodology_git_commit_sha`, `order_verified`, `application_log_sha256`, `verifier_version`, `recorded_at`, `receipt_id` (nullable). Primer almacenamiento y respuesta idempotente lo conservan. Contrato: [norm-check.ts](../lib/server/norm-check.ts), `buildCycleVerificationRecord`.

**Límite:** un comprobante estructural no prueba comprensión ni corrección semántica profunda. La salida canónica de seis líneas y su identidad literal se validan en [normative-output.ts](../lib/server/normative-output.ts). El servidor bloquea herramientas, no el texto nativo del cliente: una garantía de cierre conversacional exige un runtime/adaptador que controle ese bucle. Si Khora no está disponible, no inventar verificación positiva.

## Autorización y configuración

OAuth usa PKCE; los metadatos anuncian authorization_code, refresh_token y offline_access. La renovación depende también del cliente. `KHORA_API_KEY` es compatibilidad servidor-a-servidor, no credencial de usuario/modelo. Los Bearer de OAuth validan firma, issuer, audiencia, actor, scopes y generación; los manuales validan hash, recurso, vigencia, revocación individual y generación. No basta que un token tenga formato correcto. El challenge inicial anuncia runtime:read; no representa el conjunto mínimo efectivo de todas las herramientas.

| Configuración del servidor | Uso; valores nunca incluidos en este documento |
|---|---|
| `MCP_CANONICAL_URL` | Recurso exacto; de su origen se deriva issuer |
| `MCP_OAUTH_CLIENT_ID`, `MCP_OAUTH_CLIENT_SECRET` | Cliente preconfigurado; secreto solo en el servidor |
| `MCP_OAUTH_REDIRECT_URIS` | Redirecciones separadas por comas |
| `MCP_JWT_SECRET` | Firma/verificación; jamás sustituir con claves de ejemplo |
| `MCP_ALLOWED_EMAIL` | Identidad autorizada |
| `KHORA_NORM_GITHUB_TOKEN` | Alternativa administrativa al secreto de lectura guardado en Seguridad → Bóveda; Contents: read, sin fallback amplio |
| `JULES_API_KEY` | Clave de Jules, solo en el entorno del servidor; nunca en código, cliente, prompts o logs |
| `KHORA_READONLY_DATABASE_URL` | Conexión MCP; obligatoria en producción. La ruta de Custodia exige que su rol efectivo pertenezca a `khora_lector` y pase la guardia de privilegios; no basta con que el nombre de la URL diga readonly |

`getMcpConfig()` devuelve null si falta configuración obligatoria o la URL no es válida; la ruta responde 503. `034_custodia_mcp_readonly_access.sql` es un grant manual, aditivo y limitado a SELECT por columna. No se autoejecuta ni asigna membership al login de `KHORA_READONLY_DATABASE_URL`: primero debe identificarse ese login dentro del entorno autorizado y unirse al grupo `khora_custodia_reader` (login `khora_lector`) tras revisar los privilegios efectivos. La ruta falla cerrada hasta cumplir esa condición. Los valores de fallback se limitan al modo de prueba; no activar ese modo como arreglo productivo. La configuración no demuestra por sí sola que el rol SQL tenga privilegios correctos: comprobarlos en el entorno autorizado.

**Admisión:** cliente estático configurado; registro dinámico con redirecciones HTTPS en notion.com/notion.so y sus subdominios; documentos de identidad HTTPS específicos de chatgpt.com. No ampliar listas para forzar una prueba. El descubrimiento anuncia autorización en `/oauth/authorize`, tokens en `/api/oauth/token` y registro en `/api/oauth/register`; contrastar siempre metadatos del despliegue.

**Bearer manual:** se emite en el Control MCP existente, una sola vez en claro; almacena hash/prefijo. Cualquier token que incluya scopes de lectura de Custodia, `volcados:read` o `runtime:read` exige el correo exacto de `MCP_ALLOWED_EMAIL` y canoniza el subject a esa identidad. Usuarios adicionales pueden conservar tokens limitados a `jules:read`, `jules:write` y `norm:turn`; Jules aplica además su ACL exacta de sujeto/fuente/rama. Scopes no vacíos, admitidos y sin duplicados; vigencia predeterminada 90 días, presets 5/30 minutos, 1/4/8 horas, 1 día, 1 semana y 30/90/365 días; duración personalizada entera de 1 segundo a 365 días. `POST /api/mcp/manual-token` recibe `expires_in_seconds` como número entero; `expires_in_days` conserva 30/90/365 para clientes anteriores, sin combinar ambas unidades. Dictado conserva su máximo y valor predeterminado de 24 horas, con presets 5/30 minutos, 1/4/8 horas y 24 horas y duraciones menores configurables. La expiración se calcula desde `NOW()` de PostgreSQL en la emisión; se rechaza `expira_en <= NOW()` tanto al autenticar como al registrar uso. No se alteran tokens ya emitidos ni las vigencias o permisos de OAuth. El panel vuelve a consultar los tokens al alcanzar la próxima expiración conocida y al recuperar visibilidad; elimina el secreto mostrado al vencer o revocarse ese token. `server_now` orienta la presentación; PostgreSQL sigue siendo la autoridad de admisión. La administración usa el sujeto canónico del propietario ya admitido; la revocación global conserva también el sujeto anterior de esa sesión dentro de la misma transacción. Los valores predeterminados de emisión son únicamente los tres scopes de Custodia. Cada usuario administra sus propios tokens; la generación global invalida manuales y OAuth. Autenticar actualiza `ultimo_uso_en`: no es una lectura sin efectos.

## Datos y efectos

| Familia | Fuente y efectos que deben distinguirse |
|---|---|
| Contenido/revisión | `volcado`, versiones y auditoría; descifrado de texto/HTML real autorizado. Lectura del corpus, no prueba de cobertura de toda captura/dictado |
| Custodia remota | `dictado_session`, `dictado_checkpoint`, `dictado_audio_parte`, `dictado_mp3` y archivo relacionado; inventario de sesiones remotas, revisiones, texto, audio y validación física B2. El rol solo recibe columnas explícitas SELECT |
| Recuperación local | IndexedDB cifrado y clave no exportable del perfil del navegador; **no es accesible desde el MCP remoto**. Su conteo/estado no debe mezclarse con el catálogo remoto como si fuera el mismo universo |
| Observabilidad | `khora_runtime_state` y `eventos_sistema`; tiempos, sesiones y eventos persistidos, no telemetría privada de la mente/ventana del modelo. Global: únicamente `PUBLIC_METRIC`, `ANONYMIZED_TELEMETRY`, `SYSTEM_AUDIT` y snapshots `ANONYMIZED_RUNTIME_STATE`; no se devuelve `detalle` crudo, estado libre ni métricas fuera de la allowlist tipada. El filtro de sesión abarca todas las consultas de instantánea, cursor y listados. `USER_DATA` y clases desconocidas no salen por las herramientas globales; la proyección Dictado por propietario permanece independiente. |
| Gobernanza | Fuentes versionadas de metodología, turnos/ledger y comprobantes; lecturas históricas, caché por blob y escrituras normativas |
| Envoltura de servicio | Eventos de llamada con operación, correlación, resultado, duración y razón; no incluir payloads/secretos. Middleware HTTP y bridge FastAPI conservan trazabilidad en los almacenes existentes |
| Autenticación | Consulta de generación y token; actualización de uso del manual. No confundir sufijo `read` del permiso con ausencia total de escrituras |

**Recuperación íntegra:** conciliar inventario/páginas remotas → resolver identificadores → consultar revisiones → leer checkpoint y texto archivado → comprobar descifrado/SHA → verificar físicamente objetos B2 por bloques. No confundir el número de partes marcado `verificado` con una relectura actual del Blob. El catálogo remoto no incluye IndexedDB local; esa copia exige acceso al perfil/navegador correspondiente y no se puede deducir desde MCP. Historial: comprobar `completo`, `secciones_fallidas` y `diagnosticos`; un error SQL ya no equivale a vacío confirmado. Listado y búsqueda declaran cobertura de los elementos examinados e ilegibles; `completo` describe esa consulta/página, no todo el corpus. Lectura actual e histórica señalan descifrado fallido y la envoltura impide presentarlo como recuperación exitosa. No publicar dictados, HTML autobiográfico ni muestras sensibles en el repositorio. Corroborar por separado captura/transcripción → volcado: no toda captura está necesariamente en esa tabla.

**Superficies existentes:** Seguridad → Control MCP (`/sistema/mcp`): OAuth, tokens, scopes y revocación; Sistema → Evidencia normativa (`/sistema/otros`): últimos 50 comprobantes, totales, detalle y verificación manual; Sistema → Registro (`/sistema/registro`): observabilidad. REST legado GET/POST `/api/norm-check` no es otro servidor MCP. No se rediseñan estas interfaces.

## Diagnóstico

| Señal | Interpretación y recuperación segura |
|---|---|
| HTTP 503 | Configuración ausente o falta del acceso de lectura obligatorio en producción; revisar configuración del despliegue sin revelar valores |
| HTTP 401 y `WWW-Authenticate` | Bearer ausente/inválido, audiencia/issuer o generación revocada; autenticar por el flujo admitido, no desactivar validaciones |
| `insufficient_scope` | Falta el permiso de la operación; comprobar concesión y dependencia normativa, solicitar solo lo necesario |
| `NORMATIVE_TURN_REQUIRED` | Consultar el diagnóstico exacto del token/ciclo/runtime; completar, verificar o liberar según el estado, no reabrir a ciegas ni reutilizar un token cerrado/de otro intento |
| Error de esquema | Comparar entradas con `tools/list`, incluidos receipt.output, versión y controles; no fabricar evidencia para satisfacerlo |
| `INVALID` / `INCOMPLETE` | Leer razones, conservar intento y corregir causa; no declarar cierre ni saltar ledger |
| Estado obsoleto / historial vacío | Consultar frescura y errores; no deducir ausencia de actividad ni integridad del corpus |
| Autorización o identidad de cliente no admitida | Detener ese recorrido y documentar incompatibilidad/bloqueo; no añadir redirecciones ni identidad falsa para forzar éxito |

La revocación negativa debe probarse con credenciales de prueba y alcance autorizado, nunca revocando accesos productivos para obtener evidencia.

### Mensajes para quien usa Khora

La explicación va en `message` y la acción en `recovery`; `code` queda como referencia técnica. Frases cortas, palabras comunes y responsables claros: usuario, aplicación o administrador. Nombrar el servicio y, cuando ayude a resolver el problema, el repositorio concreto. No usar el código como explicación ni atribuir una causa que no se haya comprobado. Conservar la separación entre respuesta pública y motivos protegidos de autorización.

| Caso | Explicación que recibe la persona |
|---|---|
| Falta acceso GitHub del servidor | Al servidor Khora le falta la credencial para leer sus instrucciones privadas en GitHub. El administrador debe configurar lectura de SeryMente/metodologia; no es el token de dictados |
| GitHub no permite encontrar/abrir las instrucciones | Khora no pudo encontrar o abrir sus instrucciones privadas en GitHub. Esa respuesta no permite distinguir entre ambas causas |
| Acceso a Khora rechazado | Khora no recibió una credencial de acceso que pudiera aceptar. Volver a conectar; no afirmar si faltaba, venció o fue revocada |
| Falta permiso para una operación | Esta conexión no tiene el permiso necesario para la operación que pediste. Revisar solo el permiso requerido, no conceder todos |
| Causa desconocida | Khora encontró un fallo que todavía no sabe explicar. El administrador debe revisar el registro con el identificador de seguimiento |

El texto ejecutable completo está en `mcp-diagnostics.ts`; no mantener otra lista completa de mensajes. Pruebas de redacción: explicación/acción breves, sin repetir el código ni jerga de acceso, cobertura del inventario conocido, causa desconocida explícita y ambigüedad de GitHub preservada. Cambiar el texto no cambia permisos, códigos, reintentos, evidencias o compuertas. No acredita que un despliegue anterior muestre estos mensajes.

### Contrato de resultados y credenciales · revisión 2026-10-16

**Estado comprobado (2026-10-16):** #296 y #299 están en main; #299 fue publicado en producción. Tras guardar la credencial, la salud supera GitHub y detecta `METHODOLOGY_VERSION_MISSING`: el documento real sí contiene los campos, pero el lector tenía escapes duplicados. Se corrigen ambos recorridos (actual e histórico), manteniendo obligatorios versión, nombre y fecha; las pruebas incluyen documentos válidos y cada campo ausente. No atribuir un fallo de reconocimiento a credenciales ni afirmar lectura de dictados sin completar su ciclo. Antecedente: `SI_MAIN_FETCH_404` en la revisión auditada `dbc73afada1ad29abf46f4599d22cc3158a9a986`, que consultaba el repositorio privado sin autenticación.

**Tres credenciales, no intercambiables:** Bearer OAuth/manual de acceso a Khora; `turn_token` del ciclo normativo; credencial GitHub del servidor. Se requiere un secreto en Seguridad → Bóveda (instrucciones MCP), o la alternativa administrativa `KHORA_NORM_GITHUB_TOKEN`, token de alcance fino con **Contents: read**, limitado al repositorio normativo seleccionado. Proveerlo solo como secreto privado del servidor cuando se autorice desplegar. No reutilizar Bearer, turn_token ni un `GITHUB_TOKEN` amplio. El código no acredita los permisos efectivos de un secreto aún no provisionado. No existe fallback anónimo ni relajación de controles.

Los diez accesos normativos comparten un helper: solo `api.github.com/repos/SeryMente/metodologia/`, sin redirecciones, `no-store`, máximo diez segundos incluyendo lectura y ocho MiB por respuesta; exige JSON válido y conserva después validaciones de snapshot, referencia e integridad. Un 404 autenticado **no distingue inexistencia de recurso inaccesible**: no inventar cuál de ambos ocurrió.

**Formato común:** los fallos de herramientas llevan `isError: true`, texto JSON `{ok:false, diagnostic}` y `_meta["khora/diagnostic"]`. `diagnostic` contiene `code`, `message`, `stage`, `operation`, `dependency`, `retryable`, `recovery`, `correlation_id` y `evidence` permitida (estado HTTP, autenticación enviada/ausente, operación normativa). Registro único: `mcp-diagnostics.ts`. Nunca copiar excepciones, SQL, cuerpos externos, claves, tokens, URLs internas ni valores de argumentos al diagnóstico. Un fallo desconocido declara `MCP_INTERNAL_ERROR`, causa no determinada y recuperación por correlación; no promete diagnóstico omnisciente.

| Resultado / capa | Contrato y recuperación |
|---|---|
| Datos, vacío, parcial, ausencia, obsolescencia, rechazo | `_meta["khora/result"]`: `SUCCESS`, `EMPTY`, `PARTIAL`, `ABSENT`, `STALE`, `REJECTED`, `INCOMPLETE`; conservar estado y razones de negocio. Vacío solo representa la consulta realizada; no garantiza inventario global |
| Bearer y OAuth | HTTP, códigos OAuth y challenges conservados. Razones sensibles de JWT, recurso/issuer/generación, grant/PKCE/refresh se registran solo correlacionadas; respuesta pública resistente a enumeración. Un token manual no activo permanece indistinguible entre ausente, vencido o revocado: la consulta existente no separa esas causas |
| Cuerpo, campos y cliente | Códigos propios para cuerpo/formato, parámetros OAuth ausentes, grant no admitido, scopes, redirección/metadatos, origen y campos del token manual. Errores de validación del SDK se sustituyen por diagnóstico seguro sin repetir argumentos; comparar con tools/list |
| Permisos y ciclo | `MCP_SCOPE_REQUIRED` con challenge; códigos normativos conocidos conservados para identidad, token, intento, estado, orden y evidencia. Corregir según código, no abrir/reabrir indiscriminadamente |
| GitHub normativo | `NORM_GITHUB_CREDENTIAL_MISSING`, `CREDENTIAL_REJECTED`, `FORBIDDEN`, `NOT_FOUND_OR_INACCESSIBLE`, `RATE_LIMITED`, `TIMEOUT`, `NETWORK`, `UNAVAILABLE`, `RESPONSE_INVALID`, `HTTP_ERROR` (todos con prefijo `NORM_GITHUB_`). Referencia, contenido e integridad siguen bajo los controles normativos originales |
| Contenido e historial | `MCP_VOLCADO_NOT_FOUND`, `MCP_VERSION_NOT_FOUND`, `MCP_DECRYPTION_FAILED`; `completo`, cobertura y diagnósticos para búsqueda/lectura/listado; historial con secciones fallidas y razón SQL segura, no `[]` como prueba de ausencia |
| Base de datos | Configuración, tabla/columna ausente, permiso denegado y disponibilidad distinguidos sin SQL ni cadena de conexión. Otras causas usan fallback, no inferencia |
| Revisión y observabilidad | Renderizador devuelve fallo real, no éxito con objeto error; conserva estado HTTP seguro. Runtime ausente/obsoleto no significa sesión cerrada. No se añadió timeout al renderizador ni se cambió su experiencia |
| Telemetría | `_meta["khora/audit"]` indica `PERSISTED` solo si el registrador devuelve true; `UNAVAILABLE` si false, excepción o presupuesto de 750 ms agotado. No sustituir ni repetir la operación de negocio por fallo de auditoría. El registro tardío podría completarse; no afirmar que se perdió definitivamente |

Las rutas HTTP de MCP, intercambio/registro OAuth, tokens manuales y revocación normalizan errores con `diagnostic`, `x-khora-correlation-id`, `x-khora-audit` y no-store; preservan estado, error OAuth/challenge y código/id JSON-RPC. Los cuerpos exitosos con credenciales no se leen ni transforman. La denegación del consentimiento ya no revela cuenta activa ni esperada en el redirect; la validación de identidad se conserva. Las páginas de consentimiento, metadatos y endpoints legados no se convierten por ello en superficies exhaustivamente probadas; son parte de la aceptación integral pendiente.

**Evidencia y límites:** 47 pruebas dirigidas aprobadas, cero fallidas, tipos dirigidos aprobados en fixture parcial. Incluyen las quince herramientas por la ruta/transporte SDK reales con dependencias externas sustituidas, excepciones de los quince servicios, las cuatro reproducciones causales corregidas, fallos HTTP/GitHub, tiempo/tamaño, datos parciales, registros fallidos y secretos sintéticos. No equivalen a ejecución real de todas las ramas OAuth/SQL/criptografía ni a build/suite integrales, permisos efectivos del secreto o compatibilidad productiva. La aceptación sigue abierta hasta cubrir esas ramas y pruebas autenticadas sin omitir resultados conocidos. No se cambiaron scopes, políticas de admisión, identidad ChatGPT, ledger ni compuertas; la fusión fue autorizada expresamente y ejecutada; despliegue manual y cambios de identidad siguen pendientes de autorización.


## Compatibilidad

| Recorrido | Estado demostrado | Pendiente |
|---|---|---|
| Notion | Conexión registrada, catálogo descubierto y salud invocada; `SI_MAIN_FETCH_404`, sin scopes faltantes reportados | Recuperación GitHub privada, identidad normativa legítima, tarea completa y lectura de dictados |
| ChatGPT | Identidad contemplada; conexión no probada en esta revisión | Cliente/versionado, autenticación, operación, verificación y liberación reales |
| Segundo cliente independiente | No verificado | Identificar cliente y resolver admisión/identidad aprobadas antes de probar |
| SDK HTTP aislado | Ruta real y transporte real con dependencias externas sustituidas | No prueba criptografía, OAuth, base de datos ni plataforma comercial |

**Aceptación abierta:** conexiones reales Notion + otro cliente; pruebas integrales y autenticadas de aislamiento de propietario; verificación efectiva de rol/GRANT en producción; persistencia y recuperación completas; permisos insuficientes/revocación controlados; concordancia de revisión desplegada. Medir tiempo hasta primera operación válida, intervenciones iniciales y recurrentes, campos, fallos y recuperación; registrar plataforma/versión, fecha, método, muestra y evidencia. No existe aún línea base real de fricción. HTTP público, código, tools/list, llamada autenticada y recuperación íntegra son evidencias diferentes.

## Pruebas y mantenimiento

Las pruebas cargan el archivo real de la ruta, ejecutan registro, guardas y transporte HTTP del SDK; sustituyen identidad/almacenamiento/servicios externos mediante una lista cerrada de dependencias que rechaza imports inesperados. No reconstruyen `withNormTurn` ni la lista de excepciones. Un validador JSON Schema independiente coteja la publicación con Zod, incluidos campos obligatorios anidados y evidencia condicional. Los rechazos comprueban que no se alcanza el servicio.

Con dependencias del lockfile instaladas, ejecutar desde `khora-web`:

```sh
node --import tsx --test tests/unit/mcp_contract_concordance.test.ts tests/unit/mcp_tool_auth_metadata.test.ts tests/unit/norm_check_parser.test.ts tests/unit/mcp_diagnostics.test.ts
```

La prueba documental coteja las quince filas contra el catálogo ejecutable y comprueba versión/enlace desde README. Resultados y entorno del último ciclo: [Addendum C007](../../docs/SPRINT-MCP-OBSERVABILIDAD-DICTADO.md). No sustituye `npm run typecheck`, compilación/suite integrales ni pruebas autenticadas del despliegue. GitHub negó acceso a check-runs; las vistas previas de proveedores quedaron bloqueadas por sus planes. El escáner remoto no estaba habilitado: revisión local acotada no es certificación exhaustiva.

**Regla de mantenimiento:** cambio de herramienta/entrada → misma forma Zod y catálogo → pruebas positivas/negativas → evidencia versionada. Cambios de permisos, admisión, identidad o experiencia requieren presencia/aprobación específica; no esconderlos en un refactor documental. La fusión #296 se autorizó por separado; no deducir de ella autorización para cambiar identidad, provisionar secretos o ejecutar un despliegue manual.

**Mapa de implementación:**
- [Ruta y registro](../app/api/mcp/route.ts) → [metadatos/esquemas](../lib/server/mcp-tool-contract.ts).
- [Configuración y admisión](../lib/server/mcp-config.ts) → [tokens manuales](../lib/server/mcp-manual-token.ts).
- [Diagnóstico](../lib/server/mcp-diagnostics.ts) → [envoltura](../lib/server/mcp-diagnostic-boundary.ts) → [GitHub normativo autenticado](../lib/server/normative-github.ts).
- [Contenido](../lib/server/mcp-tools.ts) · [revisión](../lib/server/mcp-ui-review.ts) · [observabilidad](../lib/server/mcp-observability.ts).
- [Servicio normativo](../lib/server/mcp-normative.ts) → [estructura compartida](../lib/server/normative-receipt-schema.ts) → [verificador/registro](../lib/server/norm-check.ts) → [formato visible](../contracts/FORMATO-REGISTRO-VERIFICACION-CICLO.schema.json).
- [Especificación metodológica](https://github.com/SeryMente/metodologia/blob/main/ESPECIFICACION-EVIDENCIA-NORMATIVA-POR-CICLO.md): autoridad externa versionada, no otro manual de conexión.

## Secretos GitHub en Seguridad → Bóveda

La misma sección permite introducir credenciales por uso, sin crear un gestor paralelo: instrucciones MCP (solo lectura de SeryMente/metodologia) y repositorios del Entorno Persistente (permisos elegidos por el operador, incluida escritura solo donde haga falta). No se reutiliza el token de dictados ni la credencial EP para las instrucciones.

- Ruta: /sistema/seguridad?tab=boveda. Requiere sesión del propietario y PIN vigente. GET devuelve solo presencia y fecha; nunca valor, prefijo o hash. POST comprueba lectura en GitHub y cifra antes de persistir. DELETE retira de Khora, no revoca en GitHub. Cuerpo máximo 2 KiB; origen canónico obligatorio en cambios; diez cambios por quince minutos bajo bloqueo transaccional. Los fallos no reflejan contenido del token ni respuestas privadas del proveedor.
- Tabla github_credentials, migración 029. Cifrado AES-256-GCM reutilizando la protección existente X_KHORA_KEY y vínculo autenticado propietario/uso. La clave permanece fuera de la base de datos; rotarla sin recifrar impide recuperar estos secretos. El rol público no recibe acceso; las dos tablas habilitan seguridad por fila sin políticas para lectores, de modo que los roles no propietarios tampoco leen mediante concesiones generales de SELECT. El registro github_credential_events conserva solo propietario, uso, operación y fecha. No se habilita lectura de secretos al rol de dictados.
- MCP usa KHORA_NORM_GITHUB_TOKEN si el administrador la configuró; en su ausencia lee exclusivamente el secreto norm. Se conserva la restricción de destino a api.github.com/repos/SeryMente/metodologia/, sin redirecciones, y todo el ciclo obligatorio. Un fallo de bóveda se informa como NORM_SECRET_UNAVAILABLE, no como token ausente ni error de GitHub.
- El catálogo EP usa la credencial ep guardada; conserva GITHUB_TOKEN como configuración histórica del catálogo cuando no hay credencial ep. La entrega al lanzador no usa ese fallback ni el secreto norm: POST /api/ep/github-credential exige sesión EP vigente del propietario con ep:bootstrap y ep:github:read. Solo las sesiones nuevas reciben este permiso. Respuesta privada no cacheable; el lanzador la convierte a SecureString y conserva su protección y limpieza existentes. No hay herramienta MCP para exportar secretos. El cliente EP autenticado recibe necesariamente su credencial operativa; no se afirma que quede oculta al proceso local autorizado.
- Se aceptan tokens github_pat_ de permisos específicos. Un 200 de lectura no prueba todos los permisos ni operaciones de escritura; GitHub no permite deducir su alcance completo a partir de esa comprobación. Configurar el mínimo en GitHub es responsabilidad explícita del operador. No introducir el mismo token amplio en ambos usos.
- Prueba productiva con credencial real pendiente hasta que el propietario la introduzca. El despliegue del campo no equivale a acceso real a repositorios o dictados.

## Custodia de audio

Contrato y mantenimiento: [Custodia continua de dictados](./CUSTODIA-DICTADOS.md). Las dos herramientas de audio usan la conexión autenticada existente y `volcados:read`; no publican direcciones Blob, no incluyen credenciales y no omiten el ciclo normativo. No conceder automáticamente permisos nuevos. El contenido Base64 es privado: consumirlo como archivo, nunca copiarlo al registro de eventos. Un MP3 pendiente o fallido no es un audio disponible. Las capturas históricas sin propietario comprobable no se adjudican por inferencia.


## Candidato · MCP Jules · 2026-10-25

**Estado de esta rama:** `feat/mcp-jules-mvp-20261025-a71c9e2`. Las siete herramientas nuevas y sus cambios de autorización están en una rama candidata; no se afirma merge, despliegue, credencial real validada ni conexión desde ChatGPT.

**Contrato:** `jules_list_sources`, `jules_list_sessions`, `jules_get_session`, `jules_list_activities`, `jules_create_session`, `jules_send_message` y `jules_approve_plan`. El servidor existente se amplía; no se crea un segundo endpoint MCP. `jules:read` protege cuatro herramientas de lectura; `jules:write` protege tres herramientas de escritura. OAuth, metadatos, tokens manuales y la interfaz de Control MCP reconocen los scopes. Los tokens manuales nuevos conservan por defecto únicamente los scopes preexistentes hasta que el operador seleccione explícitamente los de Jules.

**Guardas:** todas las herramientas sustantivas conservan el ciclo normativo existente. Se fuerza `requirePlanApproval=true` al crear una sesión. La aprobación solo se acepta si Jules informa `AWAITING_PLAN_APPROVAL`; los mensajes de seguimiento solo se envían en `AWAITING_USER_FEEDBACK`, `IN_PROGRESS` o `PAUSED`. La fuente se valida como recurso Jules, los identificadores de sesión se normalizan antes de construir rutas y los errores externos se devuelven saneados sin el cuerpo de respuesta del proveedor.

**Automatización:** el contrato permite consultar actividades paginadas y responder en la misma sesión. El sondeo persistente cuando ChatGPT no invoca herramientas no forma parte del delta mínimo; exige trabajador externo, checkpoint durable, deduplicación, backoff, límites y mecanismo de apagado. No se declara webhook de Jules porque no está documentado en la referencia REST consultada.

**Evidencia actual:** tests y checks estáticos añadidos en la rama, pero todavía sin salida de ejecución en este ciclo. Estado de tests: **PENDIENTE DE EJECUCIÓN**. También están pendientes el test autenticado contra Jules con `JULES_API_KEY`, la revisión de CI, el despliegue y la conexión real desde ChatGPT. No convertir la escritura de código o la apertura de un PR en aceptación productiva.

### Perfil manual exclusivo de Dictado
El Control MCP permite elegir únicamente `dictado:read`, incompatible con otros scopes, con vigencia configurable de 1 segundo a 24 horas (24 horas por defecto) y revocación individual. El servidor exige Bearer manual activo, identidad propietaria, generación vigente y rol SQL de Custodia de solo lectura. No se habilitan Jules, herramientas globales de ingresos, observabilidad global ni mutaciones normativas. Las siete herramientas existentes de Custodia se anuncian con el scope exclusivo para este perfil; las credenciales anteriores conservan sus contratos. El archivo se filtra por vínculo comprobable con `dictado_session` además de propietario; registros legados sin sesión se admiten únicamente con procedencia explícita (fuente dictado, origen web, sin otro vínculo); textos ambiguos quedan excluidos. El texto archivado exige comprobación de SHA para este perfil, sin entregar URLs de objetos. La recuperación remota distingue tiempos de Crónica e intención de publicación, recalcula su checklist desde texto verificado y consulta exclusivamente el handoff del propietario vinculado a sesión e intención. El estado queued/disabled se reporta solo si hay fila válida; no es publicación efectiva. Un permiso faltante se reporta como UNAVAILABLE_READ_GRANT. Se proyectan campos acotados de Diálogo, sin snapshots crudos ni rutas de objetos. La telemetría de Dictado se restringe a sesión del propietario, fase dictado, componente ingreso_workspace y 20 eventos sin detalle ni metrics. No acredita estado físico del navegador. La autenticación actualiza último uso; no altera los ingresos.

El formato master_wav es un derivado efímero de las dos pistas verificadas: se genera al leer y se pagina con SHA de continuación; no sustituye la custodia de originales. Requiere manifiesto completo, estado terminado, coincidencia de partes y límites de tamaño y continuidad.

**Consulta de Dictado:** `khora_custodia_catalogo` admite modalidad dictado/cronica/dialogo/desconocida, estado y desde/hasta ISO con offset (fecha de creación). Cursor firmado por filtros, actor y universo. Se filtran páginas fuente de hasta 20; totalItems es el universo sin filtrar, scannedItems cuenta la página recorrida; continuar aun si items es vacío y hasMore es true. Modalidad desconocida no se infiere del texto. El catálogo de archivo conserva el filtro de sesión vinculada y propietario.

**Recuperación exclusivamente local:** Seguridad → Control MCP → Dictado · Recuperación local. Requiere consentimiento explícito para consultar el dispositivo autenticado; no transmite contenido durante inventario. Una segunda confirmación permite sincronizar una selección mediante los endpoints existentes de Custodia, con dueño, revisión, huellas y confirmaciones, sin recuperar en otra sesión, archivar ni borrar copias locales. MCP no recibe claves del navegador ni habilita operaciones de escritura.

**Audio de Diálogo:** formato original, parte e indicador fuente (microphone o chrome_tab) contrastado con manifiesto y hashes registrados; atribución de pista, no identidad de hablante. master_wav es un derivado generado en lectura, no un objeto persistido; requiere ambas fuentes y se limita a 100 partes, 40 MB totales, 20 MB por pista, 30 min por marcas y presupuesto de lectura de 45 s. En formatos de Dictado se exige SHA para offsets posteriores a cero. Cuando no se puede formar el master, los originales siguen consultables por partes. No afirmar prueba de hardware real desde fixtures.

**Descubrimiento y cobertura:** el metadato protegido expone `khora_manual_bearer.profiles` para `dictado:read` exclusivo (24 horas por defecto y máximo, mínimo 1 segundo), separado de los scopes emitibles por OAuth. El catálogo de Dictado incluye contrato estático de interfaz Ingresos/Dictado y panel de recuperación; nunca representa un navegador activo. Para manifiestos de Diálogo utilizar parte_offset, turno_offset y segmento_offset con revision_id exacto; nextOffset, scanned e invalid distinguen páginas y cobertura. La telemetría remota utiliza observacion_antes_de (ID bigint decimal) y observacion_limite (1–100); nextBeforeId indica continuidad. Los límites por respuesta no eliminan registros de las páginas siguientes. Una ausencia de tabla de handoff es SCHEMA_UNAVAILABLE, no un resultado confirmado vacío.
