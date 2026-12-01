<!-- LIST_VERSION=0.36; LIST_STATUS=PROVISIONAL; NOT_A_CANONICAL_OBJECT=true -->
# Tareas vigentes · Frente Custodia

> **Estado:** PROVISIONAL. El único objeto canónico es [OBJETO-CANONICO.md](OBJETO-CANONICO.md); este archivo es el índice ejecutivo de trabajo. Se eliminan de la ejecución activa los planes ya supersedidos. Los registros históricos e instrucciones originales se conservan en sus rutas de evidencia.

- **Actualización:** 2026-12-01 · continuidad de conversación MCP y estado de tareas.
- **Decisión vigente:** persistencia híbrida por generación de objeto.
- **Instrucción actual:** los objetos históricos que ya residen en Vercel Blob permanecen allí. Cuando Blob no permita leerlos, se muestran individualmente como temporalmente no disponibles y con recuperación/migración pendiente. Toda nueva escritura va exclusivamente a Backblaze B2. La indisponibilidad del legado no bloquea la creación, guardado de texto, checkpoints, edición ni persistencia de contenido nuevo.
- **Migración histórica:** DIFERIDA. No copiar objetos Blob, no reescribir referencias SQL/JSONB, no ejecutar backfill ni borrar originales hasta que el operador reactive/pague Vercel Blob, se compruebe lectura física y autorice expresamente esa fase.

## 1. Trabajo activo

| Orden | ID existente | Prioridad | Estado | Trabajo que sí se ejecutará |
|---:|---|---|---|---|
| 1 | CUSTODIA-B2-006 | P0 | EN CURSO · ACEPTACIÓN BLOQUEADA | Cerrar E2E autenticado de contenido nuevo (texto-only, audio+texto, audio-only y sesión mixta) con GET/read-back B2, longitud y SHA-256. Neon Production muestra 35 checkpoints en 3 sesiones frente al baseline histórico de 11,413 (diferencia 11,378 sin reconciliar). El objeto B2 histórico y su read-back no están verificados. El warning Vercel de las 19:00:38Z y las 35 filas nuevas entre 20:19Z–20:50Z son compatibles con respaldo + TRUNCATE + nuevas capturas: ejecución probable, no acreditada. No repetir POST ni TRUNCATE. Tres ramas archivadas (9,141/7,749/6,839) y snapshot manual se preservan. Neon actual 56 MB/1 GB. Production READY dpl_5hthEnp6SdfHdsK6XYN1d1pyCRrj (SHA 5cddfdcb; código de app a7869984). Falta read-back auténtico B2 y sesión KHORA autenticada de propietario. |

## 2. Trabajo diferido y condiciones de reanudación

| ID existente | Estado | Se reanuda únicamente cuando | Alcance al reanudar |
|---|---|---|---|
| CUSTODIA-B2-005 | DIFERIDA | Vercel Blob vuelva a estar activo y el operador pida comprobar el acceso | Verificar lectura/exportación física del legado y documentar su disponibilidad real. |
| CUSTODIA-B2-002 | DIFERIDA | Blob permita GET, el inventario fuente pueda leerse y el operador autorice expresamente la migración | Diseñar/ejecutar la copia histórica no destructiva a B2, verificar cada objeto y reconciliar referencias en una fase separada. |
| CUSTODIA-B2-007 | DIFERIDA | Surja deuda técnica concreta después de aceptar el flujo híbrido | Pulido acotado sin reducir controles de integridad. |
| CUSTODIA-RES-001/002 | DIFERIDAS | Se solicite volver a evaluar resiliencia multiproveedor | Evaluar o implementar un proveedor adicional; no forman parte de esta entrega. |

## 3. Otros expedientes existentes

- **CUSTODIA-01, CUSTODIA-03 y CUSTODIA-04:** permanecen con sus estados, identificadores y evidencia existentes. No forman parte del alcance de esta entrega y no se cierran por esta actualización.
- **CUSTODIA-02:** retirada. Su identificador no se reutiliza.
- No se crean identificadores nuevos ni se duplican expedientes.

## 4. Criterios de aceptación de CUSTODIA-B2-006

1. Toda nueva escritura de contenido de audio usa B2; si B2 falla, falla cerrada y nunca escribe el objeto nuevo en Blob.
2. Ninguna escritura se registra como verificada hasta completar GET/read-back de B2 y comparar longitud y SHA-256 de los bytes almacenados.
3. Los objetos Blob antiguos se clasifican por objeto como vercel_blob_legacy, legacy y migration_status=pending; con lecturas suspendidas, muestran temporarily_unavailable y un mensaje que no los declara perdidos ni corruptos.
4. Una parte B2 nueva sigue siendo utilizable aunque otras partes históricas Blob estén temporalmente no disponibles. La reproducción/descarga que requiera un conjunto incompleto no se presenta como completa.
5. La indisponibilidad Blob no bloquea texto, checkpoints, nuevas capturas ni edición de texto.
6. La prueba negativa confirma que un fallo de B2 no produce fallback de escritura a Blob.
7. Una captura autenticada se archiva en B2, se recarga y se recupera desde B2 con sus referencias, partes, bytes y SHA-256 cotejados. **Estado: PENDIENTE — falta una sesión de navegador KHORA autenticada autorizada.**
8. **Publicación y build:** PASS. Production `dpl_6M6ebaAvNPpAtRspfX5QhffEJvVJ`, `READY`, `main` SHA `f0224c1368fb15a3452335a44305c6efa85eef79`; preflight B2 de solo lectura PASS; Next build y TypeScript PASS; 78/78 páginas. Preview del mismo código de aplicación SHA `9c171f798c03a24246b6fcff55c3f68a5d073cec`: cuatro suites focales 40 PASS/0 FAIL según el registro de validación, UI Contract y build PASS. **El E2E autenticado no se da por aprobado.**

## 5. Exclusiones vigentes

No realizar ahora migración histórica, backfill, actualización de punteros Neon, escrituras SQL de custodia, borrado/sobrescritura de Blob, doble escritura, fallback de escritura a Blob, incorporación de claves nuevas ni cambio de CORS/políticas del bucket. Reactivar lecturas Blob será un cambio operativo separado y explícito; la bandera de lectura legacy permanece desactivada hasta confirmar acceso.

El estado de una tarea solo avanza con evidencia de la versión exacta probada. Un build READY no equivale a persistencia física ni a aceptación E2E.


## 6. Corte de continuidad · diagnóstico de producción · 2026-11-30

- Main documental al corte: `60db1821a1975fd925aee4acc1f0ab498ec6afea`; commit de aplicación: `a7869984bc1f2e5878d9efd0b2d79d6aee08756f`.
- Production READY más reciente: `dpl_5hthEnp6SdfHdsK6XYN1d1pyCRrj`, SHA `5cddfdcb8b83827ad29aa9f84b1cf5000f47e321`; cambios documentales respecto del código de aplicación, no nuevo E2E.
- No se declara pérdida ni backup exitoso/verificado o fallido: la cronología sugiere que pudo ejecutarse, pero falta read-back B2.
- Tres ramas archivadas contienen cortes de 9,141, 7,749 y 6,839 filas. Snapshot manual de 2026-11-09. Todo preservado.
- El warning de runtime sobre la ruta no permite inferir método ni resultado HTTP; la cronología posterior es compatible con ejecución, sin probarla.
- Capacidad de la rama productiva actual: 56 MB frente a 1 GB.
- CUSTODIA-B2-006 permanece EN CURSO con aceptación bloqueada por read-back B2 y sesión KHORA autenticada. No se ejecutaron escrituras, TRUNCATE, backfill, limpieza ni despliegue.
- Registro de diagnóstico: [originales/ChatGPT-CUSTODIA-20261130-DIAGNOSTICO-PRODUCCION.md](originales/ChatGPT-CUSTODIA-20261130-DIAGNOSTICO-PRODUCCION.md).



- PR #371 (MCP Custodia de solo lectura), PR #368 (código de respaldo de checkpoints) y PR #377 (espera explícita de deployment) están fusionadas.
- La migración 034 figura aplicada y verificada en el cuerpo/evidencia de PR #371; en esta retoma no se volvió a consultar Neon.
- PR #368 confirma expresamente que el respaldo B2, read-back físico/lógico, TRUNCATE, prueba reversible y T-05 no se habían ejecutado al cierre del PR. La línea base 11,413 checkpoints es de 2026-11-15, no revalidada.
- El último deployment READY observado es dpl_A8VFZhFyKpZYxebfJJEmh39A6cYY en SHA b911fece599cdc93f9a142024a6d36d7cd1312d3. El main actual a7869984bc1f2e5878d9efd0b2d79d6aee08756f no está acreditado como publicado.
- CI de main: calidad, api-tests, khora-web-gate, UI Contract y CodeQL PASS; UI E2E 17/20 PASS; refresh del manifiesto falla por ruta de test inexistente; despliegue falla por límite diario de Vercel.
- La tarea activa CUSTODIA-B2-006 sigue EN CURSO. CUSTODIA-01/03/04 conservan estado abierto; tareas B2-002/005/007 y RES-001/002 siguen diferidas; CUSTODIA-02 retirada.
- El registro de mensajes visibles de esta retoma está en [originales/ChatGPT-CUSTODIA-20261130-2005.md](originales/ChatGPT-CUSTODIA-20261130-2005.md). El objeto canónico es el único estado vivo.



## 7. Continuidad documental · export 2026-12-01 13:42 CST

- **Fuente preservada:** [ChatGPT-CUSTODIA-20261201-1342-SANITIZADO.md](originales/ChatGPT-CUSTODIA-20261201-1342-SANITIZADO.md). Copia sanitizada del archivo leído desde Downloads vía RDC; se omitió el enlace privado del hilo.
- **Contexto incorporado:** las siete herramientas MCP de Custodia son de solo lectura; PR #371 y PR #377 constan fusionadas en `main`; la migración 034 consta aplicada y verificada en la evidencia previa. El workflow de despliegue de PR #377 espera la deployment concreta antes de comprobar SHA y smoke check.
- **Discrepancia temporal de despliegue:** el export informa que un intento para `a7869984...` fue rechazado por el límite diario Vercel y cita como servida la deployment `dpl_A8VFZhFyKpZYxebfJJEmh39A6cYY`. Ese corte es histórico. La referencia más reciente del objeto canónico registra `dpl_5hthEnp6SdfHdsK6XYN1d1pyCRrj` READY, SHA `5cddfdcb...`, con el código de aplicación `a7869984...`. No usar el dato anterior como estado actual.
- **Trabajo activo sin cambios:** CUSTODIA-B2-006 sigue siendo la única tarea operativa activa. Falta localizar y leer físicamente el objeto B2 histórico y completar su validación lógica (descifrado KHC2/GCM, gzip, manifiesto, 11,413 registros, límites y SHA lógico), además de la aceptación E2E autenticada C1–C4.
- **Preservación:** mantener intactos los 35 checkpoints actuales, las tres ramas archivadas y el snapshot histórico. No repetir el POST de backup ni TRUNCATE. No ejecutar backfill ni cambiar referencias como parte de esta retoma documental.
- **Separados del cierre MCP:** IndexedDB cifrado local de PC4 y reproducción del audio del folio 117 siguen sin resolver; no forman parte del cierre remoto MCP ni se consideran cerrados por este registro.

