# CUSTODIA — registro de continuidad y adquisición del frente

> **Fecha del registro:** 2026-11-30 20:05 CST (America/Mexico_City)  
> **Tipo:** registro de continuidad construido a partir de los mensajes visibles de esta conversación y de las fuentes canónicas consultadas en GitHub. **No es una exportación nativa exhaustiva de ChatGPT.**  
> **Fuente propietaria:** \`SeryMente/khora\`, rama \`main\`.  
> **Objeto vivo:** [OBJETO-CANONICO.md](../OBJETO-CANONICO.md).  
> **Control de responsabilidad:** [CONTROL-RESPONSABILIDAD.json](../CONTROL-RESPONSABILIDAD.json).

## 1. Instrucciones visibles que originan esta retoma

Se conservan las expresiones del operador sin corregir su literalidad:

1. «Documenta covnerascion en frented e trabajo custodia.»
2. «Y con el minimo radical de burocracia, adquiere frente de trabajo.»
3. «Repite salida del ultimo ciclo.»
4. «Con sumo cuidado del contexto.»
5. «¿Puedes resolver sin que le ponga yo atención de extremo a extremo o qué necesitas?»
6. «Bueno, resuelve de extremo a extremo y solo avísame si realmente hay algún problema o algún bloqueante.»
7. «Considérate previamente autorizado para todo lo que necesites.»
8. «Continua»

La instrucción se interpreta como transferencia de responsabilidad del frente CUSTODIA a esta conversación y autorización para realizar las acciones necesarias dentro del alcance heredado. No se interpreta como permiso para saltar compuertas de integridad, privacidad, seguridad, operación destructiva ni restricciones expresas del frente.

## 2. Adquisición de responsabilidad

**Transferencia registrada:** generación 15 → 16.

| Campo | Valor |
|---|---|
| Titular anterior | \`chatgpt-custodia-01a22d34-b4e4-7411-b326-495f0946d0d5\` |
| Instancia anterior | \`chatgpt-custodia-INSTANCE-20261130-01A22D34\` |
| Generación previa | 15 |
| Control anterior | Git blob \`869bc53a26ec18a0dc37fe9d6c6ac828f5cfe2c6\` |
| Titular nuevo (alias operativo) | \`chatgpt-custodia-01a22f5d-b491-7be1-b028-748a56abe0d5\` |
| Instancia nueva | \`chatgpt-custodia-INSTANCE-20261130-01A22F5D\` |
| UUIDv7 local de conversación | \`01a22f5d-b491-7dab-b311-8d5cd4dd4d59\` |
| UUIDv7 local del evento | \`01a22f5d-b491-7be1-b028-748a56abe0d5\` |
| Generación nueva | 16 |
| ID nativo del hilo | NO EXPUESTO por la plataforma |
| Folio de sesión | PENDIENTE / NO ASIGNADO |
| FOL1 | No activo / no verificado |

Los UUIDv7 se generaron localmente para este registro. Se buscaron en \`SeryMente/khora\` el UUID de conversación, el UUID del evento, el alias y la instancia: cero coincidencias previas en ese repositorio. **La unicidad global no está verificada.** El alias no es un ID nativo de ChatGPT.

La actualización del control se condicionó al blob y a la generación 15 leídos inmediatamente antes de escribir. La confirmación se completa únicamente si la nueva generación, titularidad, contenido y blob se leen de vuelta sin divergencia.

**Gobernanza consultada:** Samantha v400 · NX-400m; Metacanon 1.29; GOW 2.25; DUG blob \`eae4e4d80e4d198b3417235c1e9f218a9ab9dd8e\`. Se aplican, entre otros, §42 (transferencia con lectura de vuelta), §24 (RDC solo cuando sea estrictamente necesario), P039 y P006. MCP normativo permanece desactivado.

## 3. Alcance heredado y prioridades

La responsabilidad documental y operativa cubre el frente CUSTODIA completo y conserva un único objeto canónico. La **tarea operativa activa inmediata sigue siendo CUSTODIA-B2-006**. La adquisición del frente no crea tareas duplicadas, no renumera identificadores y no cierra expedientes por inferencia.

- **CUSTODIA-B2-006 — P0, EN CURSO:** aceptar en E2E autenticado la persistencia de nuevas capturas en B2, incluidas sesiones mixtas; demostrar captura, lectura de vuelta física, recarga y cotejo de bytes, longitud y SHA-256.
- **CUSTODIA-03 — ABIERTA:** investigar y resolver los dictados esperados que no aparecen o parecen irrecuperables. No declarar pérdida sin reconciliar identidades y fuentes.
- **CUSTODIA-01 — EN CURSO:** recuperar y verificar las unidades que realmente aparecen en Ingresos → Dictado → Recuperación.
- **CUSTODIA-04 — EN CURSO:** cerrar defectos sistémicos del contrato de archivado/recuperación y probar el recorrido completo. No se considera aceptada por la mera integración de código.
- **CUSTODIA-B2-002 y B2-005 — DIFERIDAS:** histórico Vercel Blob; no copiar ni actualizar referencias hasta que exista lectura física del origen y autorización específica de la fase de migración.
- **CUSTODIA-B2-007 y RES-001/002 — DIFERIDAS.**
- **CUSTODIA-02 — RETIRADA:** no reutilizar su identificador.

La prioridad de recuperación no se confunde con la única tarea técnica activa del corte. Se conservan los estados distintos y la intención de resolver CUSTODIA-03/01/04; no se afirma que sus resultados estén completos.

### Unidad de custodia y evidencia

Una unidad es una transcripción y el MP3 asociado, si existe. Fragmentos, partes, filas, referencias y localizadores no incrementan el número de unidades. Los resultados se clasifican por evidencia real:

- RECUPERADA.
- RECUPERADA CON TEXTO, MP3 BLOQUEADO.
- RECUPERADA SIN MP3 ASOCIADO.
- BLOQUEADA TEMPORALMENTE.
- NO DETERMINADA.

Un estado de metadatos, un indicador de interfaz, un manifiesto o un deployment READY no sustituye lectura de vuelta. No se declara «perdida» una unidad por ausencia de checkpoint, manifiesto o tarjeta sin reconciliar identidad y fuentes.

## 4. Último ciclo repetido y actualizado con comprobaciones

### Código y base de datos

**PR #371 — fusionado.** Integra siete herramientas MCP de Custodia de solo lectura: catálogo, inventario archivado, revisiones, lectura de recuperaciones, lectura de archivos, lectura de audio y verificación de integridad física B2. Scopes: \`custodia:metadata:read\`, \`custodia:content:read\` y \`custodia:integrity:verify\`. Las herramientas no aprueban, ingieren, recuperan, escriben ni borran capturas.

La descripción del PR documenta que la migración \`034_custodia_mcp_readonly_access.sql\` se aplicó en Neon producción y se leyó de vuelta con \`khora_lector\`: grupo \`khora_custodia_reader\` NOLOGIN, membresía correcta, 72 de 105 columnas necesarias, cero columnas adicionales, cero SELECT de tabla completa y cero permisos DML; guardia SQL en \`true\`. Esta evidencia procede del PR y de la lectura de vuelta registrada en ese ciclo; no se volvió a consultar Neon durante esta retoma.

Límite: MCP cubre datos remotos Neon/B2. No puede leer el IndexedDB cifrado ni la clave no exportable que existan exclusivamente en el perfil local PC4.

**PR #368 — fusionado.** Integra el código para respaldar checkpoints a B2 con verificación física y lógica antes de cualquier limpieza. Su descripción de ejecución confirma que, al momento de fusionarse, **no se había creado el respaldo B2, no se había ejecutado TRUNCATE, no se había realizado la prueba reversible de escritura en Neon ni T-05 en producción**. La fusión del código no equivale a ejecutar esas operaciones. La última cifra de referencia es 11,413 checkpoints, observada originalmente el 2026-11-15; no se revalidó en esta retoma.

**PR #377 — fusionado.** Commit integrado en \`main\`:

\`a7869984bc1f2e5878d9efd0b2d79d6aee08756f\`

Ajusta el workflow para enviar \`vercel deploy --prod --archive=tgz --no-wait\` y después esperar la deployment exacta con \`vercel inspect --logs --wait --timeout=50m\`, antes de comprobar procedencia y ejecutar smoke check. La nueva espera no se pudo validar en el intento más reciente porque Vercel rechazó la creación de deployment.

### Despliegue: bloqueo confirmado

La ejecución \`deploy-and-notify\` del commit integrado \`a7869984...\` completó preparación, instalación, \`vercel pull\` y carga de 17 MB; Vercel rechazó el despliegue con:

\`Resource is limited - try again in 24 hours (more than 100, code: "api-deployments-free-per-day")\`

No se creó una deployment nueva para ese SHA. Los pasos de espera, verificación de procedencia y smoke check quedaron omitidos.

La última deployment Production observada en estado READY es:

- ID: \`dpl_A8VFZhFyKpZYxebfJJEmh39A6cYY\`
- SHA servido por esa deployment: \`b911fece599cdc93f9a142024a6d36d7cd1312d3\`
- Alias asignados: \`khora-web.vercel.app\` y \`khora-web-git-main-victorhugotorresmendez-8991s-projects.vercel.app\`

Por tanto, el HEAD actual \`a7869984...\` está integrado en \`main\`, pero **no tiene deployment Production READY verificada**. No se declara publicado el MCP nuevo ni el workflow corregido.

Existe además una deployment anterior \`dpl_GBxbwaPKNCzdsnCpRBegoeVH6Cdj\` para el SHA \`f8a02a740a53a53b99ed72505aa1cc57a0bc3f96\` que terminó CANCELED. Sus logs alcanzaron \`typecheck\`, \`ui-review:check\`, \`ui:contract\` y el inicio de \`test:unit\`; no contienen la causa del cancelado. No se atribuye a timeout, cuota ni código. Es un hecho separado del rechazo diario documentado arriba.

### CI del commit integrado

- \`calidad\`: PASS.
- \`api-tests\`: PASS.
- \`khora-web-gate\`: PASS.
- \`UI Contract\`: PASS, incluido typecheck, ui-review, contrato UI y unitarias.
- CodeQL JavaScript/TypeScript, Python y Actions: PASS.
- \`UI E2E\`: FAIL; 17 pasaron y 3 fallaron:
  1. Shell: no encuentra el encabezado «Ingreso».
  2. Grafo, escritorio: no aparece el botón accesible «Inspeccionar nodo: Nodo sintético accesible».
  3. Grafo, móvil: el mismo botón no aparece.
- \`refresh\` del manifiesto de integridad: FAIL porque intenta encontrar \`khora-web/tests/unit/system_navigation.test.ts\`, que no existe en el HEAD.
- \`deploy-and-notify\`: FAIL por el límite Vercel diario señalado arriba.

Durante \`npm ci\` se reportaron 22 vulnerabilidades de dependencias (12 moderadas, 9 altas y 1 crítica). El log no identifica aquí el detalle por paquete; queda pendiente una auditoría específica, sin aplicar una actualización automática ni un cambio de dependencias en esta retoma.

## 5. Límites operativos preservados

1. **Vercel Blob histórico:** el objeto canónico conserva el antecedente de suspensión del almacén \`khora-audio\` por cuota. Es un estado histórico, no una nueva lectura del store. Los originales permanecen intactos; no se marcan como perdidos o corruptos.
2. **IndexedDB PC4:** la lectura remota MCP no incluye datos locales cifrados que solo existan en ese perfil. No se accedió a PC4 ni se abrió RDC.
3. **Audio folio 117:** la incidencia de reproducción sigue registrada como pendiente en el contexto anterior; no se reprodujo ni revalidó durante esta retoma.
4. **Checkpoint B2:** PR #368 está fusionado, pero respaldo físico/lógico, prueba reversible y eventual limpieza no están demostrados. No ejecutar TRUNCATE antes de respaldo cifrado, read-back físico y lógico, y cotejo de SHA-256, longitud y conteo exacto.
5. **T-05:** no se ejecutaron C1–C4. No usar TinyFish: el operador retiró expresamente esa vía por falta de crédito. No reemplazarlo por una simulación ni declarar pruebas productivas ejecutadas.
6. **Producción:** mantener las compuertas de preflight, integridad, build, pruebas y lectura de vuelta. La autorización general para continuar no sustituye la evidencia necesaria ni permite borrar/sobrescribir originales, cambiar credenciales, alterar seguridad del bucket o saltar la secuencia de respaldo.

**RDC:** no utilizado; las fuentes documentales necesarias ya estaban disponibles en GitHub, por lo que el acceso remoto no era necesario.

## 6. Estado y siguiente acción operativa

**Estado de la retoma:** transferencia documental/operativa solicitada; continuidad conservada; código integrado; publicación de la revisión actual bloqueada por el límite de deployments de Vercel. La ejecución física de respaldo de checkpoints y la aceptación E2E autenticada siguen pendientes.

Siguiente secuencia, sin abrir frentes duplicados:

1. Cuando Vercel permita un deployment nuevo, lanzar el workflow de producción una sola vez y exigir READY para el SHA exacto \`a7869984...\`, verificación de procedencia y smoke check. No inferir éxito por una compilación previa.
2. Con el despliegue validado, cerrar CUSTODIA-B2-006 mediante sesión KHORA autenticada y pruebas reales B2/sesiones mixtas con lectura de vuelta.
3. Ejecutar la ruta de respaldo de checkpoints de PR #368 solo con lectura de línea base actual, objeto cifrado, read-back físico y lógico, SHA-256, tamaño y conteo coincidentes; detenerse ante cualquier divergencia. TRUNCATE sigue condicionado y nunca precede al respaldo aceptado.
4. Retomar la recuperación de CUSTODIA-03 y CUSTODIA-01 por unidades identificadas, después consolidar CUSTODIA-04. Mantener el legado Blob sin mutaciones mientras continúe inaccesible.

## 7. Referencias de evidencia

- [PR #368 — respaldo y limpieza condicionada de checkpoints](https://github.com/SeryMente/khora/pull/368)
- [PR #371 — herramientas MCP Custodia de solo lectura](https://github.com/SeryMente/khora/pull/371)
- [PR #377 — espera explícita de build remoto Vercel](https://github.com/SeryMente/khora/pull/377)
- [Commit actual de main](https://github.com/SeryMente/khora/commit/a7869984bc1f2e5878d9efd0b2d79d6aee08756f)
- [DUG canónico](https://github.com/SeryMente/metodologia/blob/main/gobernanza/METAPROMPT-CANONICO-SAMANTHA.html)
- [Contrato de dictados y custodia](../../khora-web/docs/CUSTODIA-DICTADOS.md)

**Integridad del registro:** se guarda en la ruta indicada y se coteja por lectura de vuelta contra el blob de GitHub. Este registro conserva contexto y decisiones visibles, no afirma que la plataforma haya exportado automáticamente el hilo completo.
