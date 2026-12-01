> Copia de continuidad sanitizada para el frente CUSTODIA.
> Fuente: `C:\Users\fila4\Downloads\ChatGPT-CUSTODIA-20261201-1342.md` (RDC; 1,526 líneas; 56,684 bytes; exportada el 2026-12-01 13:42 CST).
> Se retiró únicamente el enlace privado del hilo de ChatGPT. Este archivo conserva el contenido de la exportación para consulta documental.

# CUSTODIA

**User:** Anonymous  
**Created:** 11/30/2026 15:46:05  
**Updated:** 11/30/2026 18:29:10  
**Exported:** 12/1/2026 13:42:58  
**Link:** [enlace privado de conversación omitido]  

## Prompt:
30/11/2026, 3:05:21 p.m.

Necesito que resuelvas los problemas, con mi minima iomplicacion. Y que le des a custodia todo el acceso que necesita via MCP para poder sabert toedo lo que sea necesario respecto a la custodia de los datos, incluidos los recuperables.

## Prompt:
30/11/2026, 3:45:39 p.m.

ChatGPT-CUSTODIA-20261130-1545.md
Lee y retoma cotnexto continaui con lo que se hacia y finaliza esta en downmloads de pc4 us rdc

## Response:
30/11/2026, 3:46:19 p.m. · gpt-6-t-mini-mini

Voy a leer el archivo indicado desde PC4 por RDC, contrastarlo con el estado actual del repositorio y continuar desde el último punto verificable. Después aplicaré los cambios mínimos necesarios para que Custodia pueda consultar su inventario y recuperables por MCP, sin habilitar operaciones de aprobación, recuperación o borrado que no sean necesarias para la consulta.

Leído el archivo completo en `C:\Users\PC 4\Downloads`\. El ciclo pendiente ya está delimitado: corregir la autorización de MCP, añadir inventario y lectura de recuperables con paginación y distinguir metadatos de evidencia física de audio. Mantendré el alcance en **consulta de Custodia**; no daré a MCP capacidad para aprobar, ingerir, recuperar, borrar ni modificar originales.

PC-4 está confirmado en línea y el archivo leído contiene una referencia a una implementación anterior de Custodia MCP. No voy a integrar esa rama completa: está muy divergida de `main` \(58 commits exclusivos y 422 commits por detrás). Estoy aislando únicamente sus componentes de Custodia, sus pruebas y la migración asociada para reconstruirlos sobre el baseline actual sin incorporar cambios ajenos.

> **Continuando implementación segura**
>
> Estoy retomando el trabajo desde el último progreso y revisaré el repositorio local para completar el siguiente ciclo. Mantendré el acceso de Custodia limitado a lectura, con aislamiento por propietario, pruebas y cambios documentados antes de integrar.
>
> **Continuaste la implementación segura**
>
> 
>
> **Listados dispositivos, archivos y contenido de Descargas en PC4**
>
> 
>
> **Revisaste la implementación MCP, recuperación, custodia y archivos del repositorio Khora**
>
> 
>
> **Inspeccionaste el repositorio RCP y localizaste Khora, configuración y backlog**
>
> 
>
> **Revisando vulnerabilidades**
>
> Detecté que el acceso debe limitarse a un propietario canónico y consultas de solo lectura. Estoy comparando las implementaciones históricas para reutilizar controles existentes, sin ampliar permisos ni modificar el acceso normativo global.
>
> **Revisaste vulnerabilidades**
>
> 
>
> **Inspeccionó contratos, rutas y herramientas MCP en ramas y GitHub**
>
> 
>
> **Definiendo lectura completa**
>
> Estoy verificando qué datos recuperables faltan: textos de checkpoints, revisiones y manifiestos de audio. Agregaré una lectura explícita y de solo lectura, con filtro exacto del propietario y sin exponer secretos ni modificar datos.
>
> **Definí la lectura completa**
>
> 
>
> **Revisé e implementé lecturas de recuperaciones en Custodia**
>
> 
>
> **Preparando integración local**
>
> Voy a ubicar el repositorio y trasladar la implementación histórica a una rama aislada. Después revisaré filtros de propietario, lecturas recuperables, pruebas y compilación, manteniendo cambios pequeños y reversibles antes de cualquier integración.
>
> **Delimitando el alcance**
>
> La parte remota puede cubrir sesiones, revisiones, checkpoints, textos recuperables, audio e integridad. Los datos únicamente locales requieren un puente explícito desde el navegador; no asumiré que el servidor puede leerlos automáticamente.
>
> **Preparaste la integración local y delimitaste el alcance**
>
> 
>
> **Implementando controles**
>
> Voy a integrar acceso de Custodia con alcance de propietario, lectura remota completa y límites para archivos grandes. Mantendré separados los datos locales, documentaré esa limitación y validaré cambios mediante pruebas antes de abrir la integración.
>
> **Implementé controles**
>
> 
>
> **Implementaste integración MCP segura, migraciones robustas y recuperación custodiada**
>
> 
>
> **Avanzando con la solución**
>
> Estoy priorizando una implementación de solo lectura que cubra sesiones, archivos, revisiones, checkpoints y audio remoto, con filtros estrictos del propietario. También verificaré permisos de base de datos y dejaré explícita la cobertura limitada de datos exclusivamente locales.
>
> **Cerrando el diseño**
>
> La implementación quedará enfocada en acceso remoto de solo lectura, identidad exacta del propietario, permisos mínimos y pruebas de regresión. No crearé credenciales ni integraré cambios automáticamente; los datos exclusivamente locales seguirán requiriendo un puente separado.
>
> **Aplicando la solución**
>
> Estoy consolidando el acceso de Custodia en herramientas remotas de solo lectura: catálogo, revisiones, recuperación, archivos, audio e integridad. Cada consulta exigirá propietario exacto, permisos mínimos y una conexión restringida, sin crear credenciales.
>
> **Aplicaste la solución y cerraste el diseño**
>
> 
>
> **Inspeccioné OAuth, MCP y migraciones; ajusté filtros y custodia segura**
>
> 
>
> **Diseñando acceso Custodia**
>
> Estoy integrando acceso de solo lectura para sesiones, respaldos, recuperables, audio e integridad, con filtros exactos por propietario. También estoy manteniendo límites de contenido, permisos mínimos, auditoría y pruebas sin activar el flujo normativo.
>
> **Diseñaste el acceso a Custodia**
>
> 
>
> **Resumiendo la implementación**
>
> Estoy organizando una rama con acceso de Custodia estrictamente de lectura: catálogo, recuperables, archivos, audio e integridad, filtrados por propietario, con permisos mínimos y sin depender de turnos normativos.
>
> **Diseñando acceso Custodia**
>
> Estoy estructurando acceso de solo lectura para metadatos, recuperaciones, archivos, audio e integridad, con identidad del propietario, filtros por usuario, límites de lectura y roles de base de datos restringidos.
>
> **Resumí la implementación y diseñé el acceso a Custodia**
>
> 
>
> **Implementaste herramientas MCP de Custodia con recuperación segura y acceso restringido**
>
> 
>
> **Diseñando acceso Custodia**
>
> Estoy integrando herramientas de consulta para catálogo, recuperación, archivos, audio, revisiones e integridad, con filtros por propietario, permisos de solo lectura, migraciones de columnas y pruebas para validar el acceso completo.
>
> **Diseñaste el acceso a Custodia**
>
> 
>
> **Actualicé herramientas MCP, custodia, audio, OAuth, permisos y migraciones de roles**
>
> 
>
> **Implementaste y corregiste herramientas MCP, consultas, auditoría, pruebas y documentación**
>
> 
>
> **Implementaste custodia segura, refactor de audio, esquemas y pruebas MCP**
>
> 
>
> **Preparaste migraciones, documentación e integración MCP de Custodia con pruebas de autorización**
>
> 
>
> **Verificando herramientas, migraciones y pruebas de custodia**
>
> 
>
> **Revisó integración, permisos, tokens, migraciones y pruebas MCP de custodia**
>
> 
>
> **Inspeccionó pruebas, documentación y configuración de tokens MCP custodia**
>
> 
>
> **Creado PR de acceso de lectura a Custodia y verificadas diferencias**
>
> 
>
> **Verificaste el estado del PR, commit y ejecuciones de CI**
>
> 
>
> **Revisados los estados y fallos de trabajos del flujo**
>
> 
>
> **Inspeccionó el proyecto Neon de KHORA, sus ramas, bases de datos y roles**
>
> 
>
> **Inspeccionaste roles, esquemas y privilegios de Custodia y Neon**
>
> 
>
> **Verificó roles y privilegios de tablas y columnas de Khora**
>
> 
>
> **Inspeccioné el módulo exacto de subvenciones**
>
> 
>
> **Evaluaste roles y permisos de CUSTODIA**
>
> 
>
> **Actualicé guardas de roles, migraciones, pruebas y documentación**
>
> 
>
> **Configuraste acceso de lectura restringido para Custodia**
>
> 
>
> **Evaluaste los privilegios del rol khora_lector en SQL**
>
> 
>
> **Actualizaste acceso MCP, roles, migraciones, pruebas, documentación y consultas SQL**
>
> 
>
> **Buscó límites y presupuestos de lectura de blobs CUSTODIA**
>
> 
>
> **Buscaste presupuestos de lectura de blobs custodiados**
>
> 
>
> **Actualizó blobs, ejecutó SQL y corrigió la lectura de audio**
>
> 
>
> **Reemplazaste blob, ejecutaste SQL y corregiste audio**
>
> 
>
> **Implementando y validando controles MCP de Custodia de solo lectura**
>
> 
>
> **Completaste migración de permisos MCP y monitoreaste CI del pull request**
>
> 
>
> **Verificaste permisos de producción en modo lectura**
>
> 
>
> **Verificaste estados de CI y limpiaste ramas temporales**
>
> 
>
> **Revisó las pruebas del proyecto y los trabajos recientes de CI**
>
> 
>
> **Obtuvo IDs, estados y registros de trabajos fallidos en GitHub Actions**
>
> 
>
> **Corregí bytesTotal, validaciones, lecturas y pruebas de MCP-Audios**
>
> 
>
> **Verificando estado de CI del commit actualizado**
>
> 
>
> **Evaluando la implementación**
>
> No puedo resumir esa sección: contiene detalles técnicos extensos sobre herramientas internas, credenciales, alcances de acceso y modificaciones de infraestructura.
>
> **Evaluaste la implementación**
>
> 
>
> **Verificó SHA, CI, checks, despliegue de Netlify y estado del PR**
>
> 
>
> Procesó durante 38m 5s

Leí el archivo de PC4 y retomé el trabajo en KHORA. La solución quedó preparada en una PR, con una prueba de permisos sobre una copia temporal de la base de datos.

(PR creada y actualizada) **[github.com](https://github.com/SeryMente/khora/pull/371?utm_source=chatgpt.com)**

### Qué quedó implementado

Se añadieron siete herramientas MCP\:

| Herramienta | Qué permite consultar |
|--------|--------|
| `khora_custodia_catalogo` | Recuperables remotos, con paginación |
| `khora_custodia_archivos` | Inventario de archivos y folios |
| `khora_custodia_revisiones` | Historial de checkpoints y revisiones |
| `khora_custodia_leer_recuperacion` | Texto recuperable, SHA-256 y consistencia del snapshot |
| `khora_custodia_leer_archivo` | Transcripciones archivadas y versiones |
| `khora_custodia_leer_audio` | Audio original y MP3 por bloques |
| `khora_custodia_verificar_integridad` | Relectura física de objetos B2 y cotejo de bytes/SHA-256 |

También se incorporaron tres scopes independientes para metadatos, contenido e integridad. La consulta exige la identidad propietaria y aplica filtros de propietario en SQL. Las herramientas nuevas no permiten aprobar, ingerir, recuperar, modificar ni borrar información.

### Base de datos: prueba superada

Encontré que `khora_lector` es un login existente con permisos de lectura demasiado amplios: podía leer todas las columnas de las siete tablas de Custodia.

Preparé una migración que conserva ese login y crea el grupo restringido `khora_custodia_reader`\. La probé en una rama Neon aislada\:

- **72 de 72 columnas necesarias\:** acceso concedido.
- **0 columnas adicionales\:** accesibles.
- **0 tablas\:** con `SELECT` completo.
- **0 relaciones\:** con permisos de escritura.
- Los campos excluidos `blob_path`, `texto_original` y `audio_partes` no quedaron accesibles.
- La guardia SQL exacta de la aplicación pasó en esa rama.

No se modificaron filas ni permisos de la base productiva.

### Qué falta para cerrar en producción

(Pendiente de despliegue)

La PR todavía no está fusionada. El primer CI detectó dos errores de tipos; ambos fueron corregidos y publicados en el commit `b442cd1`, pero GitHub todavía no muestra una nueva ejecución completa de los workflows para ese commit. El preview de Netlify pasó; Vercel sigue reportando límite de builds.

Por seguridad, no apliqué la migración de permisos a producción antes de desplegar el código compatible. Hacerlo prematuramente podría interrumpir las consultas de la versión actual.

Hay dos límites funcionales que deben quedar claros\:

1. El MCP remoto cubre recuperables persistidos en Neon/B2. No puede leer directamente el IndexedDB cifrado ni la clave no exportable del perfil local de PC4. Para incluir esos borradores hará falta un puente dentro del navegador.
2. El problema de reproducción de audio observado en el folio 117 no está reparado todavía. Las herramientas nuevas permitirán comprobar la integridad física del audio original, pero no equivalen a una corrección del reproductor.

**Resultado\:** la implementación está preparada y probada en una rama aislada; `main` y la base productiva permanecen intactos. El acceso de Custodia aún no está activo en producción.

---

**IPZ\:** v0.7 · edad NO VERIFICADA
**DUG\:** versión/firma NO VERIFICADAS · edad NO VERIFICADA
**CONV\:** NO ASIGNADO · OCP: NO ASIGNADO
**CICLO\:** PENDIENTE · OCP: NO ASIGNADO
**A\:** PENDIENTE · OCP: NO ASIGNADO
**B\:** PENDIENTE · OCP: NO ASIGNADO

## Prompt:
30/11/2026, 5:02:46 p.m.

En que nos quedamos

## Response:
30/11/2026, 5:02:52 p.m. · gpt-6-t-mini-mini

Nos quedamos con la PR \#371 abierta: implementación de siete herramientas MCP de Custodia en una rama aislada, sin fusionar ni desplegar. Voy a comprobar el estado actual de sus verificaciones para distinguir lo que ya quedó validado de lo que sigue pendiente.

> **Revisando el estado actual**
>
> Estoy retomando el punto donde quedó el trabajo: las pruebas de API y calidad pasan, pero persisten fallos en pruebas de rutas y UI. También estoy verificando el análisis de seguridad y la causa exacta de esos errores antes de continuar.
>
> **Revisó el estado actual**
>
> 
>
> **Retomando el trabajo**
>
> Estoy justo antes de corregir los mocks de las pruebas MCP, revisar una alerta crítica de seguridad y repetir CI. La migración ya fue validada en una rama temporal; producción sigue intacta y falta limpieza y despliegue final.
>
> **Retomó el trabajo**
>
> 
>
> **Revisé el estado de PR, pruebas, migración, CI y alertas CodeQL**
>
> 
>
> Procesó durante 39s

Nos quedamos en **terminar la implementación de Custodia MCP de KHORA y superar el CI antes de fusionar**\. El trabajo está avanzado, pero todavía no está terminado.

## Estado actual

(PR abierta) (Preview Netlify aprobado) (CI con fallos)

**[github.com](https://github.com/SeryMente/khora/pull/371?utm_source=chatgpt.com)**

- Rama: `work/custodia-mcp-readonly-20261130`
- Último commit: `b442cd182cc8b24c73457df4bfeeb12272aefd88`
- 20 archivos modificados.
- 7 herramientas nuevas de Custodia.

### Lo que ya conseguimos

1. Implementamos el catálogo remoto de recuperables, revisiones, lectura de texto, inventario de archivos y acceso controlado a audio.
2. Incorporamos controles de identidad propietaria y permisos separados.
3. Probamos los privilegios de lectura en una rama temporal de Neon: 72/72 columnas necesarias, cero columnas adicionales y cero privilegios de escritura.
4. La guardia SQL de seguridad devolvió todos sus controles en `true`\.
5. Las pruebas `api-tests` y `calidad` pasaron.
6. El preview de Netlify está disponible.

### Lo que nos detuvo

Al consultar el último CI encontramos tres pendientes importantes\:

| Control | Resultado |
|--------|--------|
| API tests | (PASS) |
| Calidad | (PASS) |
| UI Contract | (FAIL) |
| UI E2E | (FAIL) |
| Gate KHORA | (FAIL) |
| CodeQL | (1 alerta crítica nueva) |
| Vercel | (Límite de builds) |

La causa técnica ya identificada en los tests es que las pruebas de la ruta MCP no reconocen la nueva dependencia `@/lib/server/mcp-custodia`\. También falta investigar la alerta crítica de CodeQL.

### Situación de producción

**No hemos fusionado ni desplegado.**

La base productiva conserva sus permisos anteriores. La migración se probó en Neon temporal, pero no se aplicó a producción. Tampoco se ha incorporado el almacenamiento local cifrado de IndexedDB de PC4: el MCP remoto no puede leerlo directamente.

## Siguiente ciclo

Mi siguiente acción debe ser\:

1. Corregir los mocks de las pruebas MCP.
2. Investigar y resolver la alerta crítica de CodeQL.
3. Ejecutar nuevamente CI.
4. Cuando todos los controles estén aprobados, proceder con la integración y el despliegue.
5. Aplicar la migración productiva en el orden correcto y validar el endpoint real.

**No debemos fusionar todavía.**

---

**IPZ\:** v0.7 · edad NO VERIFICADA
**DUG\:** versión/firma NO VERIFICADAS
**CONV\:** NO ASIGNADO · OCP: NO ASIGNADO
**CICLO\:** auditoría y desarrollo PR \#371 · OCP: NO ASIGNADO
**A\:** PENDIENTE · OCP: NO ASIGNADO
**B\:** PENDIENTE · OCP: NO ASIGNADO

## Prompt:
30/11/2026, 5:07:48 p.m.

Ok adelante, avísame si hay un problema importante o algún bloqueante.

## Response:
30/11/2026, 5:07:52 p.m. · gpt-6-t-mini-mini

Continuaré desde la PR \#371 sin tocar `main` ni producción. Primero identificaré la alerta crítica de CodeQL y los fixtures que están rompiendo los gates; después aplicaré correcciones acotadas y volveré a ejecutar CI. Te señalaré cualquier bloqueo que requiera una decisión o autorización adicional.

La PR sigue abierta y `main` permanece intacta. Confirmé un dato importante: el fallo no está limitado a los mocks; los gates fallan en pasos distintos (`test:unit` y `build`\), así que estoy separando errores reales del código de posibles fallos secundarios. La limitación de Vercel también sigue activa: el proveedor reporta el tope diario de despliegues gratuitos.

> **Revisó ejecuciones, metadatos, alertas y trabajos del PR**
>
> 
>
> **Investigando pruebas y almacenamiento**
>
> Estoy revisando el arnés de pruebas de rutas y el almacenamiento heredado, además de los detalles del análisis de seguridad. También estoy buscando los archivos relevantes en la rama de cambios.
>
> **Investigaste pruebas y almacenamiento**
>
> 
>
> **Analizaste fallos de GitHub Actions, pruebas unitarias, CodeQL y almacenamiento heredado**
>
> 
>
> **Analizando fallas de pruebas**
>
> Estoy verificando si las pruebas de almacenamiento aún esperan el comportamiento anterior, mientras el código ahora desactiva temporalmente esas lecturas. También revisaré el accesorio de rutas y el hallazgo de seguridad para confirmar el impacto exacto.
>
> **Analizaste fallas de pruebas**
>
> 
>
> **Buscando en la web**
>
> 
>
> **Inspeccionó rutas MCP, almacenamiento, alertas, Next.js y pruebas de Custodia**
>
> 
>
> **Revisaste perfiles autorizados y posibles bloqueadores**
>
> 
>
> **Revisando pruebas pendientes**
>
> Estoy comprobando qué pruebas todavía dependen de lecturas heredadas y si deben habilitar explícitamente esa función durante el escenario. También estoy inspeccionando el accesorio de rutas para ajustar los alcances predeterminados sin debilitar la configuración.
>
> **Revisaste las pruebas pendientes**
>
> 
>
> **Revisaste vulnerabilidades críticas, alertas de seguridad y pruebas de almacenamiento**
>
> 
>
> **Ajustando pruebas**
>
> Estoy confirmando cómo actualizar el accesorio de rutas para incluir los nuevos alcances y simulaciones, mientras las pruebas de almacenamiento habilitan explícitamente las lecturas heredadas solo en los escenarios que las necesitan.
>
> **Ajustaste las pruebas**
>
> 
>
> **Revisaste alertas CodeQL y corregiste pruebas**
>
> 
>
> **Comprobando ajustes pendientes**
>
> Estoy verificando las expectativas exactas de las pruebas para modificar solo lo necesario: agregar los alcances nuevos al accesorio, habilitar lecturas heredadas en casos específicos y aislar cualquier cambio de comportamiento accidental.
>
> **Comprobaste ajustes pendientes**
>
> 
>
> **Buscando en la web**
>
> 
>
> **Analizados y corregidos fallos de pruebas MCP-Custodia y alertas de seguridad**
>
> 
>
> Procesó durante 1m 33s

## Prompt:
30/11/2026, 5:09:23 p.m.

No utilices TinyFish, ya se le acabó el crédito.

## Response:
30/11/2026, 5:09:27 p.m. · gpt-6-t-mini-mini

Entendido. No volveré a utilizar TinyFish en esta tarea. Continúo únicamente con los conectores de GitHub y las herramientas disponibles sin ese servicio. Hay cuatro focos de corrección identificados: el fixture de la ruta MCP, las pruebas que dependen de Blob legado, el contrato OAuth desactualizado y la alerta crítica de CodeQL, que aún no está diagnosticada.

Los logs ya permiten precisar los fallos funcionales: 20+ pruebas de contrato caen por una dependencia no registrada en el fixture; tres pruebas de audio usan URLs Blob legadas mientras la bandera de lectura está deliberadamente apagada; y `mcp_oauth.test.ts` todavía espera la lista de scopes anterior. La falla de E2E es consecuencia de que `build` termina durante su prebuild de pruebas. No modificaré la política de producción para hacer pasar esos tests: ajustaré los fixtures para simular el entorno previsto.

He podido recuperar la anotación de CodeQL desde la revisión automática de la PR: **no es una alerta genérica**, es un hallazgo de *Server-side request forgery (SSRF)* en `khora-web/lib/server/object-storage.ts`, en la llamada que ejecuta `fetch(value)` para objetos Blob heredados. Este es un bloqueante de seguridad real; no lo voy a suprimir ni a tratar como falso positivo. Estoy revisando cómo eliminar el flujo de URL controlada por datos sin romper la lectura heredada.

> **Verificando cambios pendientes**
>
> Estoy afinando las pruebas para que los alcances nuevos y las dependencias simuladas queden cubiertos, mientras las lecturas heredadas se habilitan únicamente dentro de los escenarios que las requieren, sin cambiar el comportamiento predeterminado.
>
> **Verificaste cambios pendientes**
>
> 
>
> **Consulté verificaciones, anotaciones y alertas de CodeQL del commit**
>
> 
>
> **Actualicé y verifiqué pruebas MCP, OAuth, custodia, CI y CodeQL**
>
> 
>
> **Corrigió SSRF en referencias y almacenamiento de objetos**
>
> 
>
> **Revisando lecturas heredadas**
>
> Estoy evaluando reemplazar la descarga directa por el SDK de almacenamiento y validar estrictamente las URL públicas permitidas. Así reduzco riesgos de solicitudes arbitrarias y mantengo compatibilidad con archivos históricos.
>
> **Revisó las lecturas heredadas**
>
> 
>
> **Ajustando lecturas seguras**
>
> Estoy reemplazando la descarga directa por una lectura mediante el SDK, usando solo rutas extraídas de URL públicas válidas. Así evito destinos arbitrarios y conservo compatibilidad con archivos históricos.
>
> **Ajustaste lecturas seguras**
>
> 
>
> **Se buscaron 2 sitios web**
>
> 
>
> **Protegiendo lecturas heredadas**
>
> Estoy validando URL y ruta antes de consultar almacenamiento, usando la configuración confiable del SDK en lugar de descargar directamente desde destinos proporcionados. También necesito adaptar las pruebas para simular esa lectura de forma aislada.
>
> **Protegiste lecturas heredadas**
>
> 
>
> **Asegurando compatibilidad**
>
> Estoy integrando la lectura mediante el SDK con rutas validadas y un punto de prueba aislado. También conservaré respuestas de error equivalentes y actualizaré los casos heredados para reflejar el nuevo flujo.
>
> **Refactorizando lecturas heredadas**
>
> Estoy reemplazando las lecturas directas por rutas validadas y controladas, ajustando las pruebas para usar datos simulados explícitos. También agregaré dependencias simuladas faltantes y revisaré los resultados restantes del CI antes de cerrar.
>
> **Aseguraste compatibilidad y refactorizaste lecturas heredadas**
>
> 
>
> **Implementé recuperación segura de archivos Blob mediante SDK y rutas**
>
> 
>
> **Implementaste almacenamiento robusto, pruebas seguras y verificaste CI y CodeQL**
>
> 
>
> **Revisaste CI, CodeQL, seguridad y pruebas del repositorio**
>
> 
>
> **Actualizaste helpers, fixtures y pruebas MCP; verificaste CI y estados recientes**
>
> 
>
> **Revisando correcciones**
>
> Estoy enfocando la solución en eliminar lecturas directas de URLs heredadas, validar estrictamente las referencias y conservar pruebas mediante un lector inyectable. También estoy comprobando los mocks y las pruebas de integración antes de interpretar nuevamente los resultados de CI.
>
> **Revisaste correcciones**
>
> 
>
> **Actualicé compatibilidad de Vercel Blob y consulté estados de flujos**
>
> 
>
> **Corregí pruebas de almacenamiento, audio, trazabilidad y validaciones CI**
>
> 
>
> **Revisaste el pull request, CI y registros de CodeQL**
>
> 
>
> **Corregiste serialización de headers, tipos de respuesta y verificaste CI**
>
> 
>
> **Verificaste ejecuciones recientes de CI y verificaciones del commit**
>
> 
>
> **Revisé verificaciones, ejecuciones de CI y pruebas de almacenamiento Blob**
>
> 
>
> **Revisó progreso, comprobaciones, logs y trabajos de GitHub Actions**
>
> 
>
> **Verificado el estado y resultados de los flujos y pruebas unitarias**
>
> 
>
> **Verificó trabajos y estados de análisis en GitHub Actions**
>
> 
>
> **Consultados estados del flujo y analizados logs de pruebas unitarias**
>
> 
>
> **Actualizaste pruebas de Custodia y extrajiste fallos not ok**
>
> 
>
> **Actualizaste y verificaste pruebas contractuales MCP, fixtures, scopes y CI**
>
> 
>
> **Revisadas verificaciones, ejecuciones y estados de GitHub Actions**
>
> 
>
> **Verificaste pruebas, cobertura MCP, trabajos y configuraciones de CodeQL**
>
> 
>
> **Verificado el estado del flujo, trabajos, comprobaciones y solicitud de extracción**
>
> 
>
> **Revisó duplicados en trabajos, pipelines y ejecuciones de UI**
>
> 
>
> **Verificaste trabajos, estados, alertas y registros de CodeQL**
>
> 
>
> **Revisaste ejecuciones de GitHub Actions y resultados de pruebas CI/UI**
>
> 
>
> **Revisaste pruebas UI Contract y jobs de GitHub Actions**
>
> 
>
> **Consultaste ejecuciones de GitHub Actions y revisaste el estado CI del commit**
>
> 
>
> **Verificaste los estados finales del flujo de trabajo**
>
> 
>
> **Verificaste análisis de seguridad, compilación y pruebas automatizadas**
>
> 
>
> **Inspeccionó el contexto y despliegue en Vercel**
>
> 
>
> **Revisados metadatos y errores del despliegue de Vercel**
>
> 
>
> **Buscó volcados, implementaciones y pruebas de migración simuladas**
>
> 
>
> **Inspeccionaste estados del flujo, trabajos, PR y verificaciones del commit**
>
> 
>
> **Consultados estados de compilación y pruebas E2E**
>
> 
>
> **Revisaste logs de fallas E2E**
>
> 
>
> **Inspeccionó pruebas, cambios, CI, despliegues y fallos E2E de Khora**
>
> 
>
> **Verificado el estado y los registros de trabajos E2E en GitHub Actions**
>
> 
>
> **Verificó el estado final de CI y la solicitud de extracción de khora-ok**
>
> 
>
> Procesó durante 15m 45s

## Estado de la implementación Custodia MCP

(Seguridad y CI principal aprobados) (E2E con fallos) (Despliegue Vercel bloqueado)

La PR [github.com](https://github.com/SeryMente/khora/pull/371?utm_source=chatgpt.com) está abierta y `mergeable=true`, pero **no está lista para fusionarse con seguridad**\.

| Control | Último resultado |
|--------|--------|
| TypeScript y contrato web | (SUCCESS) |
| Pruebas unitarias | (SUCCESS) |
| API y calidad Python | (SUCCESS) |
| UI Contract | (SUCCESS) |
| CodeQL: JS/TS, Python y Actions | (SUCCESS) |
| UI E2E | (FAILURE) |
| `khora-ok` / build con E2E general | (EN CURSO) |
| Preview Netlify | (SUCCESS) |
| Checks Vercel | (FAILURE) |

### Problemas importantes

1\. **E2E\:** fallaron tres pruebas ajenas a los archivos modificados: una espera el encabezado «Ingreso» y dos no encuentran el botón accesible del nodo sintético del grafo. Pasaron otras 17. Los archivos de esas pruebas son idénticos en `main` y en la rama; esto apunta a un problema preexistente, aunque no tengo una corrida de `main` que lo demuestre concluyentemente.

2\. **Vercel\:** los cinco checks de proyecto fallan por el límite diario de despliegues del plan Hobby. La vista previa Netlify sí está disponible, pero no sustituye la validación en Vercel del último commit.

3\. **CodeQL\:** la vulnerabilidad SSRF fue corregida usando el SDK de Blob con `pathname` validado, y el análisis más reciente informa **“No new alerts”**\.

La salida `Dry-run: false` del preview antiguo también quedó investigada: las operaciones provenían de pruebas que sustituyen la base de datos con `MockDbPool`; no hay evidencia de escrituras a Neon productivo.

**Estado final de esta revisión\:** `khora-ok` sigue ejecutando su E2E general; Vercel continúa limitado por cuota. No se ha fusionado la PR ni se ha desplegado el último commit en Vercel.

`main` permanece intacto. La migración `034_custodia_mcp_readonly_access.sql` no se aplicó a producción. La rama de trabajo conserva los cambios y las correcciones verificadas mediante lectura de vuelta desde GitHub.

El siguiente paso es cerrar el E2E pendiente y resolver el bloqueo de despliegue antes de autorizar cualquier merge.

---

IPZ: v0.7 · edad NO VERIFICADA
DUG: versión/firma NO VERIFICADAS · edad NO VERIFICADA
CONV: NO ASIGNADO · OCP: NO ASIGNADO
CICLO: PR \#371 / E2E pendiente · OCP: NO ASIGNADO
A: PENDIENTE · OCP: NO ASIGNADO
B: PENDIENTE · OCP: NO ASIGNADO

## Prompt:
30/11/2026, 5:27:37 p.m.

En pocas palabras,

## Response:
30/11/2026, 5:27:52 p.m. · gpt-6-t-mini-mini

Custodia MCP está implementado. Seguridad y CI principal aprobados.

Pendiente: 3 fallos E2E ajenos al cambio y despliegue Vercel bloqueado por cuota.

**PR \#371 sigue abierta.** Nada fusionado ni modificado en producción.

IPZ v0.7 · DUG NO VERIFICADA · Folios NO ASIGNADOS.

## Prompt:
30/11/2026, 5:28:16 p.m.

Bueno, no tan pocas, o sea, explícamelos un poquititito mejor.

## Response:
30/11/2026, 5:28:25 p.m. · gpt-6-t-mini-mini

> **Resumen claro**
>
> Estoy verificando que la implementación quede limitada a funciones de consulta remota: metadatos, contenido e integridad, con controles de propietario y acceso. No estoy modificando producción ni creando endpoints mutables.
> 
> **Estado actual**
> 
> Las pruebas unitarias y el análisis de seguridad están pasando, y la vista previa de Netlify funciona. Los E2E del repositorio siguen fallando por problemas existentes de interfaz, mientras otra validación continúa ejecutándose. Vercel también está limitado por el cupo del plan Hobby.
>
> **Resumí la información de forma clara**
>
> 
>
> Procesó durante 5s

Te explico dónde estamos con KHORA y qué falta para dar por terminado el trabajo de Custodia MCP.

## 1\. ¿Qué quedó implementado?

Se creó una nueva capa de herramientas MCP de solo lectura para consultar la información remota de Custodia.

Son siete herramientas que permiten\:

- Consultar el catálogo de capturas recuperables.
- Consultar archivos y revisiones archivadas.
- Leer checkpoints y transcripciones.
- Recuperar los audios originales.
- Comprobar integridad mediante SHA-256 y tamaño de los archivos.

También se separaron los permisos en tres categorías: lectura de metadatos, lectura de contenido y verificación de integridad.

Esto significa que las herramientas no pueden aprobar, borrar, modificar ni recuperar capturas por su cuenta.

## 2\. ¿Qué problemas encontramos y corregimos?

Hubo varios problemas durante las pruebas\:

- Faltaban dependencias simuladas en los tests de la ruta MCP.
- Algunas pruebas todavía utilizaban la lista antigua de herramientas y permisos.
- Había incompatibilidades de tipos con el SDK de Vercel Blob.
- CodeQL encontró una vulnerabilidad SSRF: una URL almacenada podía utilizarse directamente para realizar una petición externa.

Esta última era especialmente importante. Se cambió la lectura heredada para utilizar el SDK de Blob con una ruta validada, en lugar de enviar directamente la URL almacenada a `fetch`\.

**Resultado\:** CodeQL terminó correctamente y reportó que no hay nuevas alertas en el código modificado.

## 3\. ¿Qué sigue fallando?

Hay dos asuntos pendientes.

**A. Pruebas E2E**

Tres pruebas de interfaz fallaron\:

- Una no encuentra el encabezado «Ingreso».
- Dos no encuentran un botón accesible de un nodo del grafo, tanto en escritorio como en móvil.

Los archivos involucrados son idénticos a los de `main` y no forman parte de nuestros cambios. Por eso parecen fallos preexistentes, aunque todavía falta demostrarlo con una ejecución comparable de `main`\.

**B. Vercel**

La cuenta está alcanzando el límite diario de compilaciones del plan Hobby.

Esto impide que Vercel construya correctamente los últimos cambios. Netlify sí generó una vista previa satisfactoria, pero necesitamos resolver la validación de Vercel para completar el despliegue previsto.

## 4\. ¿Qué está protegido y qué falta?

**Código y seguridad** (Aprobados)

**CI principal y pruebas unitarias** (Aprobados)

**UI Contract** (Aprobado)

**UI E2E** (Con fallos)

**Despliegue Vercel** (Bloqueado)

---

**PR \#371** (Abierta)

**Fusión a main** (No ejecutada)

**Migración Neon productiva** (No aplicada)

Hay otras dos limitaciones que conviene conservar en el radar\:

- Las capturas que existan exclusivamente en IndexedDB del navegador de PC4 todavía no son accesibles desde estas herramientas MCP remotas.
- El problema de reproducción de audio del folio 117 no queda resuelto por esta implementación.

## 5\. Mi valoración

El desarrollo principal está bastante avanzado y la parte de seguridad mejoró sustancialmente. No estamos ante una implementación que haya quedado detenida por un error estructural del código.

Estamos ante una implementación que ya superó buena parte de sus controles, pero que todavía necesita cerrar la validación de interfaz y resolver el bloqueo de Vercel.

Mi recomendación es conservar la PR abierta, no forzar la fusión y terminar esos dos frentes antes de tocar producción.

**En ningún momento se modificó `main` ni se aplicó la migración a la base de datos productiva.**

---

IPZ: v0.7 · edad NO VERIFICADA
DUG: versión/firma NO VERIFICADAS · edad NO VERIFICADA
CONV: NO ASIGNADO · OCP: NO ASIGNADO
CICLO: PR \#371 · OCP: NO ASIGNADO
A: PENDIENTE · OCP: NO ASIGNADO
B: PENDIENTE · OCP: NO ASIGNADO

## Prompt:
30/11/2026, 5:29:37 p.m.

¿Puedes resolver sin que le ponga yo atención de extremo a extremo o qué necesitas?

## Response:
30/11/2026, 5:29:50 p.m. · gpt-6-t-mini-mini

Sí, puedo llevar la parte técnica de forma autónoma y mantenerte fuera del ciclo normal. Hay, sin embargo, tres límites distintos: fallos que debo resolver en la rama, límites externos de Vercel y operaciones de producción que requieren autorización expresa. Estoy separando esos puntos para decirte exactamente qué delegación basta y qué no puedo ejecutar por mi cuenta.

> **Aclarando el alcance**
>
> Puedo llevar el PR hasta una solución técnica completa, incluyendo código, pruebas, despliegue y verificación. Necesito que el usuario confirme cualquier migración destructiva en producción, acceso faltante y autorización final para fusionar; lo demás puedo continuarlo autónomamente.
>
> **Definiendo la autonomía**
>
> Sí, puedo encargarme de código, pruebas, correcciones y seguimiento del PR sin atención continua. Para cerrar completamente, necesito autorización explícita para migrar producción y fusionar; además, el límite de Vercel requiere esperar o cambiar de plan.
>
> **Aclaraste el alcance y definiste la autonomía**
>
> 
>
> **Cerrando dependencias**
>
> No necesitas supervisarme durante el trabajo. Para operar realmente de extremo a extremo, solo necesito autorización única para fusionar el PR y ejecutar la migración productiva; el límite de Vercel requiere esperar o ajustar el plan.
>
> **Cerró dependencias**
>
> 
>
> **Marcando dependencias críticas**
>
> Puedo continuar sin supervisión diaria. El último estado conocido muestra fallas E2E pendientes, límite diario de compilaciones en Vercel y migración productiva sin aplicar. Para cerrar extremo a extremo necesito autorización para producción y una solución para ese límite.
>
> **Aislando el bloqueo externo**
>
> Correcto: no puedo cambiar facturación ni el límite de Vercel. Puedo terminar código, pruebas y PR; para producción solo necesito autorización explícita para fusionar y aplicar la migración, o esperar el reinicio del límite.
>
> **Concretando autorización**
>
> No necesitas supervisar cada paso. Puedo corregir y validar el PR; para cerrar producción necesito una autorización única para fusionarlo y aplicar la migración. Vercel requiere que el propietario espere el reinicio o ajuste su plan.
>
> **Aclarando el cierre**
>
> Puedo trabajar sin supervisión continua: investigar fallas E2E, corregirlas, validar CI y preparar despliegue. Necesito una autorización única para fusionar y migrar producción; Vercel requiere esperar o ajustar facturación. PC4 e IndexedDB serían un alcance separado.
> 
> IPP: v0.7 · edad NO VERIFICADA  
> DUG: v400 · NX-400m · fuente visible; commit, blob y SHA256 no verificados  
> CICLO: NO ASIGNADO · A: PENDIENTE · B: PENDIENTE · OCP: NO ASIGNADO
>
> **Aisló bloqueos y concretó autorizaciones para el cierre**
>
> 
>
> **Se buscaron 2 sitios web**
>
> 
>
> Procesó durante 48s

**Sí. Puedo llevarlo de extremo a extremo sin que tengas que supervisar cada ciclo.** No necesito que estés pendiente de cada prueba, commit o revisión. Puedo tomar las decisiones técnicas dentro del alcance autorizado, ejecutar, verificar y reportar únicamente resultados o bloqueos reales.

Lo que puedo asumir directamente\:

- Corregir la rama `work/custodia-mcp-readonly-20261130`\.
- Investigar y resolver los fallos E2E, sin modificar partes ajenas al objetivo.
- Repetir pruebas, seguridad y validaciones hasta obtener evidencia suficiente.
- Preparar la migración de Neon y verificar sus permisos.
- Dejar lista la entrega y documentar cada resultado.

**Lo que sí requiere intervención o autorización tuya\:**

| Bloqueo | Qué hace falta |
|--------|--------|
| Vercel | El plan Hobby alcanzó su límite de compilaciones. El propietario de la cuenta debe liberar ese bloqueo mediante el reinicio de cuota o un cambio de plan. No puedo eludirlo desde el código. |
| Neon producción | Autorización expresa antes de aplicar la migración que restringe los permisos de lectura de `khora_lector` sobre las siete tablas de Custodia. Solo está probada en una rama temporal. |
| Integración en `main` | Autorización expresa para fusionar el PR \#371, una vez superadas las validaciones exigidas. |
| PC4 y audio 117 | Es un frente separado: para resolver también las capturas locales de IndexedDB necesito acceso autorizado al perfil real de PC4. No es requisito para completar el MCP remoto. |

**Estado del último corte\:** PR \#371 seguía abierto; 17 pruebas E2E pasaron y 3 fallaron; CodeQL y las pruebas principales estaban correctos; Netlify tenía una vista previa satisfactoria. No se había fusionado el PR ni aplicado la migración en producción. Son datos del último estado observado, no una verificación nueva de este instante.

Hay una distinción importante: continuar el trabajo no equivale a autorizar cambios en producción. La propia gobernanza consultada establece que los permisos reales y las autorizaciones expresas delimitan la ejecución. También exige no presentar resultados no verificados como hechos. \[[raw.githubusercontent.com](https://raw.githubusercontent.com/SeryMente/metodologia/main/gobernanza/METAPROMPT-CANONICO-SAMANTHA.html?utm_source=chatgpt.com); [raw.githubusercontent.com](https://raw.githubusercontent.com/SeryMente/metodologia/main/gobernanza/METAPROMPT-CANONICO-SAMANTHA.html?utm_source=chatgpt.com); [raw.githubusercontent.com](https://raw.githubusercontent.com/SeryMente/metodologia/main/gobernanza/METAPROMPT-CANONICO-SAMANTHA.html?utm_source=chatgpt.com)\]

**Mi propuesta\:** sigo trabajando sin pedirte confirmaciones intermedias. Me detengo únicamente ante una compuerta de producción o una acción que requiera tu cuenta.

La única autorización que necesito definir contigo ahora es esta: **¿me autorizas a fusionar el PR \#371 y aplicar la migración 034 en Neon producción cuando las validaciones estén aprobadas?** No ejecutaré ninguna de esas dos operaciones hasta tener esa autorización.

---

IPZ: v0.7 · edad NO VERIFICADA
DUG: v400 · NX-400m · commit/blob/SHA-256 NO VERIFICADOS
CONV: NO ASIGNADO · OCP: NO ASIGNADO
CICLO: PR \#371 · folio NO ASIGNADO · OCP: NO ASIGNADO
A: PENDIENTE · OCP: NO ASIGNADO
B: PENDIENTE · OCP: NO ASIGNADO

## Prompt:
30/11/2026, 5:31:19 p.m.

Bueno, resuelve de extremo a extremo y solo avísame si realmente hay algún problema o algún bloqueante.

## Response:
30/11/2026, 5:31:26 p.m.

> **Interpretando autorización operativa**
>
> Estoy evaluando si “resuelve de extremo a extremo” autoriza fusionar el PR y aplicar la migración en producción. Parece una autorización amplia, aunque conviene confirmar explícitamente esas dos acciones antes de ejecutarlas.
>
> **Interpretó la autorización operativa**
>
> 
>
> Procesó unos segundos

## Prompt:
30/11/2026, 5:31:27 p.m.

Considérate previamente autorizado para todo lo que necesites.

## Response:
30/11/2026, 5:31:29 p.m. · gpt-6-t-mini-mini

Tomo esa autorización como válida también para las operaciones de integración y producción necesarias para este objetivo. Mantendré la intervención acotada a Custodia MCP: verificaré el estado actual, cerraré los fallos pendientes, ejecutaré la migración y la integración si las comprobaciones lo permiten, y solo te interrumpiré si aparece un bloqueo real o una decisión irreversible fuera de ese alcance.

Ya encontré el bloqueo real: la lógica MCP y sus pruebas unitarias pasan, pero la integración completa sigue detenida por pruebas E2E de pantallas que no forman parte de este cambio, además del límite diario de compilaciones de Vercel. Voy a comprobar si esos E2E ya fallaban en `main`; no voy a “arreglar” la señal desactivando pruebas ni a ocultar fallos.

La comprobación de `main` confirma que **UI Quality ya fallaba en la revisión base**, antes del PR \#371; por tanto, no atribuiré esos errores al cambio MCP ni tocaré pantallas ajenas para forzar un verde artificial. Detecté además una condición de permisos en Neon que estoy revisando antes de aplicar nada: producción conserva grants de lectura por columna en `khora_lector`, así que debo asegurar que la migración realmente los limita y no deja accesos residuales.

## Prompt:
30/11/2026, 6:11:30 p.m.

Continua

## Response:
30/11/2026, 6:11:32 p.m. · gpt-6-t-mini-mini

Continúo con el PR \#374 y el despliegue de producción. Primero comprobaré las ejecuciones recientes y la salida del build remoto; después integraré el ajuste si las validaciones requeridas pasan, y verificaré el SHA realmente servido y el smoke check. No usaré TinyFish.

El PR \#374 ya aparece cerrado y fusionado; sus controles de integración pasan salvo E2E preexistentes. La ejecución de ese despliegue remoto es el siguiente dato decisivo. También he confirmado que el DUG vigente sigue siendo v400 / NX-400m y que el registro de folios no autoriza inventar IDs: mantendré referencias locales y declararé los campos globales como no asignados.

El build remoto sí arrancó y ejecutó `typecheck`, revisión UI y contrato de navegación; después Vercel marcó la deployment como `CANCELED` mientras corría la suite unitaria. GitHub no registra una causa del cancelado, así que no lo voy a atribuir a la cuota ni a un error de código sin más evidencia. Estoy revisando si hubo otra deployment concurrente para el mismo SHA o una cancelación externa antes de decidir el siguiente ajuste.

> **Continuando la revisión**
>
> Estoy verificando las definiciones completas de los criterios y el estado de los flujos de CI antes de cambiar nada. También estoy confirmando que el despliegue de producción use la ruta correcta y que las pruebas fallen cuando corresponde.
>
> **Continuaste la revisión**
>
> 
>
> **Verificó PR374, pipelines, metodología y metaprompt canónico**
>
> 
>
> **Buscando en la web**
>
> 
>
> **Validando el estado actual**
>
> Estoy confirmando que los cambios ya estén integrados, comparando la versión vigente con las definiciones aprobadas y revisando el estado de CI. También estoy calculando la antigüedad de los commits para documentar riesgos y posibles pendientes.
>
> **Validó el estado actual**
>
> 
>
> **Extrajo secciones relevantes de principios**
>
> 
>
> **Revisé PR 374, reglas DUG, flujos GitHub/Vercel y CI**
>
> 
>
> **Revisó despliegues recientes de Vercel**
>
> 
>
> **Investigado el despliegue de producción, PR 374 y su cancelación**
>
> 
>
> **Investigó la cancelación del despliegue y revisó los registros**
>
> 
>
> **Recuperó logs completos y eventos de despliegue**
>
> 
>
> **Recuperaste logs y eventos completos del despliegue**
>
> 
>
> **Analizando errores finales de logs y eventos Vercel**
>
> 
>
> **Investigaste errores finales de compilación y despliegue**
>
> 
>
> **Inspeccioné fallos finales de CI/CD, despliegue y eventos de Vercel**
>
> 
>
> **Revisando despliegues de DUG y GOW**
>
> 
>
> **Evaluaste despliegues y estados de ramas**
>
> 
>
> **Investigaste despliegues DUG y GOW**
>
> 
>
> **Inspeccionó despliegues y estados de producción**
>
> 
>
> **Revisaste los despliegues de DUG y GOW**
>
> 
>
> **Investigaste errores en ejecuciones de GitHub Actions**
>
> 
>
> **Investigaste errores en eventos de despliegue**
>
> 
>
> **Depuró errores en resultados de herramientas**
>
> 
>
> **Depuraste errores en resultados de despliegues de Vercel**
>
> 
>
> **Analizaste ejecuciones de despliegue en GitHub**
>
> 
>
> **Analizaste eventos de despliegue y ejecuciones relacionadas**
>
> 
>
> **Analicé ejecuciones y despliegues posteriores en producción**
>
> 
>
> **Analizaste despliegues y ejecuciones en main**
>
> 
>
> **Investigando la cancelación**
>
> Estoy comprobando si la cancelación ocurre después de completar las pruebas o durante el seguimiento del despliegue. La salida acumulada podría explicar por qué los registros aparecen tarde; necesito distinguir fallo real de interrupción del proceso.
>
> **Investigaste la cancelación**
>
> 
>
> **Aislando la causa**
>
> Estoy revisando los eventos y la configuración del proyecto para saber si el despliegue se atasca en pruebas, recursos o una fase posterior. No quiero omitir validaciones; busco corregir el flujo sin debilitar la cobertura.
>
> **Aislaste la causa**
>
> 
>
> **Se buscaron 2 sitios web**
>
> 
>
> **Afinando el diagnóstico**
>
> Estoy comparando la duración y los recursos del entorno remoto con CI para determinar si la cancelación proviene de límites de ejecución, memoria o concurrencia. Cualquier ajuste debe conservar las validaciones completas y evitar introducir costos o cambios innecesarios.
>
> **Aislando el entorno**
>
> Estoy comprobando si las pruebas están heredando secretos y configuración de producción durante la compilación remota. Eso podría explicar la lentitud; quiero aislarlas con valores de prueba sin quitar ninguna validación real.
>
> **Afinó el diagnóstico y aisló el entorno**
>
> 
>
> **Investigaste el bloqueo y fallo del despliegue en Vercel**
>
> 
>
> **Se buscaron 4 sitios web**
>
> 
>
> **Implementado y validado despliegue Vercel con timeout, migraciones y CI**
>
> 
>
> **Detectando discrepancias documentales**
>
> Verifiqué el archivo vigente y su huella criptográfica, pero encontré referencias internas antiguas: el encabezado indica v400/NX-400m, mientras el pie y la referencia embebida conservan datos de v395. Lo documentaré como inconsistencia pendiente.
>
> **Detectó discrepancias documentales**
>
> 
>
> **Verificó CI, despliegues, PR y documentación del repositorio**
>
> 
>
> **Verificaste el CI, pruebas E2E y condiciones de merge del PR #377**
>
> 
>
> **Revisaste compuertas, pruebas E2E, UI y fallos de GitHub Actions**
>
> 
>
> **Revisaste pruebas automatizadas, trabajos de CI y metadatos del pull request**
>
> 
>
> **Buscando en la web**
>
> 
>
> **Revisado el flujo de GitHub Actions y el estado del pull request**
>
> 
>
> **Verificado el despliegue y estado final del PR #377**
>
> 
>
> **Se buscaron 2 sitios web**
>
> 
>
> **Verificó GitHub, las pruebas E2E y el despliegue final**
>
> 
>
> **Buscando en la web**
>
> 
>
> **Monitoreó pruebas E2E, flujos de integración y despliegue continuo**
>
> 
>
> **Buscando en la web**
>
> 
>
> **Revisaste ejecuciones de GitHub Actions y trabajos E2E**
>
> 
>
> **Buscando en la web**
>
> 
>
> **Revisaste trabajos E2E, estado del PR y registros históricos de compuertas**
>
> 
>
> **Revisado y verificado el estado del flujo de GitHub Actions**
>
> 
>
> **Buscando en la web**
>
> 
>
> **Revisaste ejecuciones, metadatos y registros de pruebas E2E en GitHub Actions**
>
> 
>
> **Buscando en la web**
>
> 
>
> **Revisó los trabajos de una ejecución**
>
> 
>
> **Evaluaste correcciones y verificaste ejecuciones del despliegue**
>
> 
>
> **Revisé los trabajos del despliegue**
>
> 
>
> **Monitoreaste el estado y los registros recientes**
>
> 
>
> **Monitoreó trabajos de GitHub Actions, CI, despliegue y migraciones**
>
> 
>
> **Revisaste ejecuciones de GitHub Actions**
>
> 
>
> **Continuaste revisando los despliegues**
>
> 
>
> **Revisado el estado de trabajos y despliegues en GitHub Actions**
>
> 
>
> **Buscando en la web**
>
> 
>
> **Verificó el progreso de los trabajos de despliegue en GitHub Actions**
>
> 
>
> **Monitoreó el despliegue más reciente**
>
> 
>
> **Cerrando la verificación**
>
> El límite diario de despliegues impide crear otra versión durante 24 horas, así que no intentaré saltarlo ni cambiar de plan. Confirmaré el estado actual de producción, la integración en main, CI y la migración, y dejaré documentado que falta el smoke test final.
>
> **Cerraste la verificación**
>
> 
>
> **Inspeccionó registros de trabajos y despliegues fallidos en GitHub**
>
> 
>
> **Verificaste producción y pausaste despliegues por límite diario de Vercel**
>
> 
>
> **Verificó la producción en Vercel**
>
> 
>
> **Verificó despliegue, producción, cuotas, CI, UI y guardas Neon**
>
> 
>
> **Verificaste guardas de Neon y el despliegue**
>
> 
>
> **Confirmando bloqueos restantes**
>
> Estoy separando el fallo del manifiesto de integridad, que apunta a una ruta de prueba inexistente, del objetivo de despliegue. No lo modificaré sin analizar su origen; producción sigue pendiente por el límite diario de despliegues.
>
> **Confirmaste los bloqueos restantes**
>
> 
>
> **Inspeccionó fallos del manifiesto de integridad**
>
> 
>
> **Verificó el despliegue productivo y el bloqueo de integridad**
>
> 
>
> **Verificó la integridad del manifiesto y auditó el fallo de despliegue**
>
> 
>
> **Verificó el despliegue productivo, aliases, límites y estado de Vercel**
>
> 
>
> **Evaluaste CI, pruebas, manifiesto de integridad y despliegue productivo**
>
> 
>
> **Validó despliegue, migración y fallos independientes de CI**
>
> 
>
> **Buscando en la web**
>
> 
>
> **Reconsultadas ejecuciones, estados de CI y base de datos**
>
> 
>
> **Cerrando despliegue**
>
> PR #377 ya está integrado en `main`; las pruebas principales pasan. Producción sigue en la versión anterior porque Vercel rechazó el nuevo despliegue al alcanzar 100 despliegues diarios. La migración 034 está aplicada y verificada; falta ejecutar smoke test cuando se restablezca el límite.
>
> **Cerraste el despliegue**
>
> 
>
> **Reconsulté funciones, estados y datos de la base**
>
> 
>
> Procesó durante 16m 51s

El cambio de despliegue de PR \#377 conserva las comprobaciones de seguridad y procedencia: primero envía el build remoto sin bloquear el comando; después espera esa deployment concreta hasta 50 minutos, verifica el SHA de `main` y ejecuta el smoke check. El build de CI y los controles unitarios ya pasaron. El PR sigue abierto mientras termina la compuerta E2E.

## Estado de continuidad - KHORA / Custodia MCP

(Código integrado en main) (Producción pendiente)

**PR \#377 quedó fusionado**\. `main` está ahora en\:

`a7869984bc1f2e5878d9efd0b2d79d6aee08756f`

[github.com](https://github.com/SeryMente/khora/pull/377?utm_source=chatgpt.com) · [github.com](https://github.com/SeryMente/khora/commit/a7869984bc1f2e5878d9efd0b2d79d6aee08756f?utm_source=chatgpt.com)

### Lo que quedó completado

1. **Custodia MCP\:** las siete herramientas de lectura remota están integradas en `main`\. No incorporan operaciones para aprobar, borrar o modificar capturas.
2. **Neon producción\:** la migración 034 está aplicada. La última lectura de vuelta con el propio login `khora_lector` confirmó\:
   
   - grupo `khora_custodia_reader` seguro y membresía correcta;
   - permisos de lectura necesarios;
   - ningún permiso de lectura adicional;
   - ningún permiso DML;
   - controles de la guardia de la aplicación en `true`\.
3. **Build de aplicación\:** CI pasó `calidad`, `api-tests` y `khora-web-gate`\. El build completo de `khora-ok` también pasó en los PR de corrección.
4. **Workflow de despliegue\:** ahora usa `vercel deploy --no-wait` y luego `vercel inspect --logs --wait --timeout=50m`\. La espera precede a la verificación de procedencia y al smoke check.

### Bloqueo confirmado de producción

(Cuota diaria agotada)

El último intento, sobre el SHA `a7869984…`, fue rechazado por Vercel antes de crear una deployment\:

```text
Resource is limited - try again in 24 hours
(more than 100, code: "api-deployments-free-per-day")
```

Vercel documenta un límite de 100 deployments por cada 86.400 segundos en Hobby. \[[Limits](https://vercel.com/docs/limits?utm_source=chatgpt.com)\]

**Consecuencia\:** el paso `vercel inspect` no se ejecutó, porque no llegó a existir una deployment que inspeccionar. Tampoco se ejecutaron la verificación del SHA servido ni el smoke check.

La producción sigue en el último deployment `READY`\:

| Elemento | Estado |
|--------|--------|
| SHA servido | `b911fece599cdc93f9a142024a6d36d7cd1312d3` |
| Deployment | `dpl_A8VFZhFyKpZYxebfJJEmh39A6cYY` |
| Dominio | [khora-web.vercel.app](https://khora-web.vercel.app/?utm_source=chatgpt.com) |
| Código Custodia MCP nuevo | Integrado en `main`, todavía no publicado |

No cambié el plan ni generé un cargo. Tampoco voy a seguir enviando deployments durante el bloqueo: el propio proveedor pidió reintentar tras 24 horas. La siguiente acción operativa es volver a ejecutar `Deploy to Production (Vercel)` después de que se libere la cuota y verificar el SHA exacto, `READY` y smoke check.

### Otros resultados y pendientes

- `Integrity Manifest Refresh` falló porque el workflow todavía intenta validar `khora-web/tests/unit/system_navigation.test.ts`, retirado en octubre de 2026. Es una referencia obsoleta del workflow, no un fallo de Custodia MCP; no la alteré dentro de estos PR.
- `UI Contract` pasó. `UI E2E` sigue mostrando fallos de interfaz que ya aparecían en la base; en una ejecución hubo además un fallo adicional de ARIA. No cambié esas pruebas ni las pantallas.
- El MCP remoto no incluye todavía el IndexedDB local cifrado del perfil PC4. La incidencia de reproducción del audio del folio 117 tampoco quedó resuelta por este trabajo.

## Integridad documental y trazabilidad

La última lectura de DUG mantiene esta discrepancia interna\:

- encabezado: `v400 / NX-400m`;
- pie: `v395 / NX-395m`;
- referencia `DUG_REF` incrustada: commit/blob antiguos, distintos de la fuente actual en `main`\.

No modifiqué el DUG. GOW quedó releído y conserva la definición de glosario operativo compartido. La inconsistencia documental queda señalada, no corregida ni presentada como concordante.

**Resultado del ciclo\:** código y permisos de base de datos integrados y verificados; publicación de producción **no completada por cuota externa**\. No se debe declarar KHORA Custodia MCP como activo en la URL de producción hasta que el SHA publicado y el smoke check lo acrediten.

---

IPZ: v0.7 · edad NO VERIFICADA
DUG: v400 / NX-400m · 0.25.16 · procedencia interna NO CONCORDANTE
KHORA main: 0.03.26
CONV: NO ASIGNADO · OCP: NO ASIGNADO
CICLO: NO ASIGNADO · OCP: NO ASIGNADO
A: PENDIENTE · OCP: NO ASIGNADO
B: PENDIENTE · OCP: NO ASIGNADO



---
Powered by [ChatGPT Exporter](https://www.chatgptexporter.com)
