# Bolívar Connect: cobrar y pagar en bolívares por API (Venezuela)

Ficha de investigación · 17 de diciembre de 2026 · Venezuela · pedido de Gerencia por orden de Richard.

## 0. Alcance, método y límites

- **Qué es.** Bolívar Connect (bolivarconnect.com, operado por «Coco») es una API B2B. **Cobrar:** el cliente paga por pago móvil a nuestra cuenta del Banco de Venezuela (BDV) y nuestro servidor verifica el pago por API. **Dispersar:** pagos masivos en bolívares a cualquier banco, por pago móvil o transferencia, con aviso por webhook. Ellos no custodian fondos: la plataforma «recibe instrucciones de pago y las transmite a la entidad financiera regulada que custodia los fondos y ejecuta la dispersión» [DOC, /docs/seguridad].
- **Método.** Solo documentación pública leída como visitante, el 17 dic 2026: `bolivarconnect.com/docs` (todas las páginas de cobros, empezar, guías y referencia), `bolivarconnect.com/llms.txt` y el contrato `bolivarconnect.com/docs/openapi.yaml` (164 KB). **No se usó REA**: no hay artefacto propio ni nada que analizar; es documentación escrita. No se escribió a Bolívar Connect, no se creó ninguna cuenta, no se usó ninguna llave y no se llamó a ninguna ruta de su API.
- **Etiquetas:** [DOC] documentación publicada · [INF] inferencia nuestra · [NV] no verificable todavía (hace falta el sandbox).
- **Estado de lo que ofrecen (según ellos):** dispersión = producto principal; cobros = «Beta», probado contra una cuenta real del BDV pero «todavía puede cambiar la forma de algunas respuestas; avísanos antes de llevarla a producción» [DOC, /docs/cobros/api]; contra el ambiente «Calidad» del BDV «que solo conoce sus datos de prueba» [DOC, /docs/cobros].

## 1. Lo que dijo Víctor (14 dic) frente a lo que dice la documentación

| Punto               | Víctor (correo del 14 dic)                        | Documentación pública (17 dic)                                                                                                                  |
| ------------------- | ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Tope pago móvil     | 100.000 Bs                                        | 100.000 Bs [DOC, /referencia/limites]. Coincide                                                                                                 |
| Tope transferencia  | 500.000 Bs                                        | 500.000 Bs en la página de límites, **10.000.000 Bs en `llms.txt`**. Se contradicen entre ellos                                                 |
| Tope diario         | 2.000.000 Bs, ajustable                           | 2.000.000 Bs [DOC]. Coincide                                                                                                                    |
| Mínimo por pago     | 925 Bs                                            | ~925 Bs, «1 token»: se mueve con la tasa [DOC]. Hoy equivale a 1 USDT                                                                           |
| Tarifas             | Fija + porcentaje; **mínimo mensual de 100 USD**  | `llms.txt`: plan Standard con **mínimo de 199 USD al mes y 1.799 USD de activación única**; la comisión «va en la tasa» y cuenta para el mínimo |
| Fondeo              | Bs o USDT/USDC, tasa Binance P2P + margen, 30 min | Tasa «Binance P2P −0,8 %», cotizada y bloqueada **por pago** (TTL ~60 s); además existe «prefondeo» y «cuenta propia»                           |
| Cobrar con webhook  | (no lo dijo)                                      | **No existe todavía**: el aviso `payment.received` del cobro «está en desarrollo» [DOC, /cobros/widget]. Hoy se pregunta por API                |
| Treinta y un bancos | Sí                                                | 31 bancos por pago móvil y 24 por transferencia [DOC, /guias/dispersar]                                                                         |

**Preguntas para Víctor (las manda Gerencia, no esta sesión)**, en la sección 8.

## 2. COBRAR: rutas

Base de pruebas: `https://qa.bolivarconnect.com/v1` [DOC]. Autenticación: ver sección 4. Todo cobro cae en una cuenta nuestra del BDV; **ellos solo leen la cuenta** (llave de conciliación del BDV, cifrada con AWS KMS, atada al RIF) [DOC, /cobros/api].

| Método y ruta                              | Permiso (scope)             | Para qué                                                                                          |
| ------------------------------------------ | --------------------------- | ------------------------------------------------------------------------------------------------- |
| `PUT /v1/bancos/bdv/credencial`            | `tenant:write`              | Registrar la llave del BDV (`apiKey`, `cuenta`, `rif`, `telefono`). Solo con llave `sk_live_`     |
| `GET /v1/bancos/bdv/credencial`            | `bdv:read` o `tenant:write` | Estado de la conexión (llave enmascarada)                                                         |
| `PATCH /v1/bancos/bdv/credencial`          | `tenant:write`              | Activar «mover dinero» (vuelto) con tope diario                                                   |
| `DELETE /v1/bancos/bdv/credencial`         | `tenant:write`              | Revocar y borrar la llave                                                                         |
| `GET /v1/bancos/bdv/credencial/usos`       | `bdv:read`                  | Cada uso que se hizo de la llave (auditoría)                                                      |
| `GET /v1/bancos/bdv/saldo`                 | `bdv:read`                  | Saldo disponible y retenido de la cuenta                                                          |
| `GET /v1/bancos/bdv/pagos`                 | `bdv:read`                  | Pagos recibidos HOY (cualquier banco) y si ya se verificaron; `id` = monto + 8 últimos dígitos    |
| **`POST /v1/bancos/bdv/verificaciones`**   | `bdv:verify`                | **Verificar un pago** por los últimos dígitos de la referencia + monto + pedido; lo marca «usado» |
| `POST /v1/bancos/bdv/vueltos`              | `bdv:move`                  | Vuelto por pago móvil desde nuestra cuenta (mueve dinero; exige 3 llaves y `Idempotency-Key`)     |
| `GET /v1/bancos/bdv/comisiones?periodo=hoy | 30d`                        | `bdv:read`                                                                                        | Comisiones que cobró el banco por operación y cargos de la cuenta |
| `GET /v1/bancos/bdv/metricas?periodo=…`    | `bdv:read`                  | Cantidad, monto, ticket medio, por banco y verificados/sin verificar                              |

Además: widget web (`/demo/widget.js`), links de pago por WhatsApp y una «caja» para tienda física; **no los usamos**: Divoox ya tiene sus pantallas (la persona escribe la referencia en la app).

**Verificar un pago (la pieza que nos interesa).**

- Petición: `{"referencia":"2135","monto":"500.00","pedido":"A-102"}` (monto en bolívares con punto decimal; al menos 4 dígitos de referencia) [DOC, /cobros/api].
- Resultado en `estado`: `aprobado` (en nuestra cuenta, por el monto exacto, y ya marcado como usado), `ya_usado` (otro pedido lo usó; `pedido` dice cuál), `monto_distinto` (`pago.monto`), `ambiguo` (varios terminan en esos dígitos: pedir más), `no_encontrado` (no hay crédito con esa referencia hoy), `referencia_corta` (menos de 4).
- «El mismo comprobante no puede pagar dos pedidos»: lo garantiza su base de datos, aunque llegue a la vez por la web, la caja o la API [DOC].
- **[NV] Dos huecos de la documentación:** (1) `verificaciones` **no está en su contrato OpenAPI** (solo en la página de texto), así que la forma exacta de la respuesta no está escrita; el adaptador lee `estado` y `pago.monto` con tolerancia y trata cualquier estado desconocido como NO aprobado. (2) No dicen si repetir la misma verificación para el mismo `pedido` devuelve `aprobado` otra vez o `ya_usado`: hay que probarlo en el sandbox antes de decidir cómo reintentar.
- **Solo pagos de HOY.** Un cliente que paga a las 23:50 y escribe la referencia al día siguiente no aparece [INF, de «pagos recibidos hoy»]. Pregunta para Víctor.

**Cobro con clave (C2P).** El cliente da cédula, teléfono, banco y la clave que le manda su banco; el cargo es inmediato y anulable [DOC, /cobros]. No tiene ruta en el contrato público. Queda fuera de esta etapa.

## 3. DISPERSAR: rutas y flujo

Flujo canónico: **cotizar → dispersar → webhook** [DOC, llms.txt].

| Método y ruta                                                                      | Scope                 | Para qué                                                                                                                     |
| ---------------------------------------------------------------------------------- | --------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `POST /v1/quotes`                                                                  | `quotes:write`        | Cotizar: fija `deliver` (lo que recibe la persona; recomendado) o `spend`. Gratis, **un solo uso, ~60 s**                    |
| `GET /v1/quotes/{id}`                                                              | `payments:read`       | Leer una cotización                                                                                                          |
| `GET /v1/payouts/banks?method=…`                                                   | `payments:read`       | Catálogo de bancos por instrumento (pago móvil 31, transferencia 24; **las listas no coinciden**)                            |
| `POST /v1/beneficiaries`                                                           | `beneficiaries:write` | Alta opcional e idempotente de beneficiarios (también pueden ir en línea)                                                    |
| **`POST /v1/payouts`**                                                             | `payments:write`      | **Dispersar** contra una cotización; exige `sender` (quien ordena). Acepta `Idempotency-Key` (24 h)                          |
| `GET /v1/payments` · `GET /v1/payments/{id}`                                       | `payments:read`       | Extracto para conciliación (cada fila trae `bank_reference`, desde/hasta por `settled_at`) y estado completo con su historia |
| `GET /v1/limits/usage`                                                             | `payments:read`       | Cuánto llevamos hoy y este mes frente al tope                                                                                |
| `GET /v1/treasury/position` · `/inventory`                                         | `treasury:read`       | Saldo prefondeado o inventario (según el modelo de fondeo)                                                                   |
| `GET /v1/events` · `…/{id}` · `POST …/retry` · `POST /v1/events/retry-dead`        | `events:*`            | Cola de avisos: ver los muertos y reentregarlos                                                                              |
| `PUT /v1/tenant/webhook` · `POST …/test` · `POST /v1/tenant/webhook-secret/rotate` | `tenant:write`        | Registrar la dirección del webhook, probarla y rotar el secreto                                                              |
| `GET /v1/tenant/me` · `/capabilities`                                              | —                     | Quién soy (modo, permisos) y qué modelo de fondeo tengo                                                                      |

**Qué se manda al dispersar.** `quoteId`, `method` (`pago_movil` o `transferencia`), beneficiario (`fullName`, `nationalId` con letra V/E/J, `bankCode` de 4 dígitos, `phone` **obligatorio en los dos instrumentos**, `accountNumber` de 20 dígitos que empieza por el banco, solo transferencia), `sender` (cédula, nombre, apellido, celular, correo; obligatorio de hecho), `reference` (concepto de 3 a 30 letras, opcional), `methodPolicy` (`preferred` por defecto: cambia de canal si hace falta y lo dice con `methodChanged`; `strict`: falla si ese instrumento no puede). **No hay campo de monto: el importe lo fija la cotización** [DOC, /guias/dispersar].

**Importes.** Enteros en unidades menores con dos decimales (`5000000` = 50.000,00 Bs). Se mandan como número entero y vuelven como texto [DOC, /referencia/importes].

**Estados de un pago** [DOC, /referencia/estados]:

| Estado      | Significa                                                                  | Qué se hace                                                |
| ----------- | -------------------------------------------------------------------------- | ---------------------------------------------------------- |
| `submitted` | La red lo aceptó y está liquidando. **Es el desenlace normal**             | No reintentar. Esperar el aviso                            |
| `settled`   | Liquidado, con `bank_reference`                                            | Nada. (En el sandbox sale en el acto: es un artefacto)     |
| `failed`    | Ninguna red lo aceptó; el asiento se revierte, comisión 0; `reason`        | Corregir y reintentar con **otra cotización y otra clave** |
| `unknown`   | No hay confirmación: pudo haber pagado                                     | **NUNCA reintentar.** Se resuelve solo (reconsultan)       |
| `reversed`  | El banco devolvió un pago ya liquidado; los fondos vuelven a nuestro saldo | Avisar a la persona                                        |

La respuesta de `POST /payouts` es **201 incluso cuando falla**: el desenlace va en `status` y el motivo en `reason` (`beneficiary_missing_phone`, `beneficiary_mismatch`, `sender_required`, `amount_below_minimum`, `amount_above_limit`, `bank_unreachable`, `payout_insufficient_balance`, `payout_timeout`, `no_route`…). `reason` y `error.code` son **dos taxonomías distintas**.

**Fondeo.** Según Víctor, en bolívares o en USDT/USDC. La documentación habla de tres modelos (`GET /tenant/capabilities`): prefondeo (saldo propio), cierre diario con línea de crédito y «cuenta propia» (`own_account`, un inventario que baja con cada pago más la comisión de la red). **[NV] Cuál nos tocaría no está dicho**; cambia cómo se vigila el saldo [DOC, /empezar/entorno-de-pruebas].

## 4. Autenticación

- Cabecera `x-api-key` en toda llamada, solo por HTTPS [DOC, /referencia/autenticacion].
- Prefijo `sk_test_…` = modo de pruebas (redes de pago simuladas, no mueve dinero); `sk_live_…` = producción. «El contrato es idéntico en los dos».
- Permisos por clave: `quotes:write`, `payments:read|write`, `beneficiaries:read|write`, `treasury:read`, `events:read|write`, `tenant:write`, y los del BDV `bdv:read`, `bdv:verify`, `bdv:move`. Una clave de dispersar y otra distinta de solo lectura es lo que recomiendan [DOC, /guias/produccion].
- Varias claves activas a la vez; **las emiten y revocan ellos** (rotación sin corte).
- Límite: 300 peticiones por minuto por programa; sobre eso, 429 con `Retry-After`. Cada respuesta trae `X-RateLimit-*` y `x-request-id`.
- Versión del contrato: cabecera `BC-Version`. `2026-11-03` = nombres en inglés (el contrato publicado); `2026-10-22` = nombres en español, que dejan de existir en producción. **El adaptador fija `BC-Version: 2026-11-03` en cada llamada.**
- Errores de autenticación: `api_key_missing`/`invalid`/`revoked`/`expired` (401), `tenant_suspended` e `insufficient_scope` (403, con `meta.required`). Un recurso de otro programa devuelve 404, no 403.

## 5. Webhooks y su firma

- **Eventos** (solo de dispersión): `payment.settled`, `payment.failed`, `payment.reversed`. Salen una vez por pago. «**El webhook es la fuente de verdad del desenlace**, no la respuesta de POST /payouts» [DOC, /referencia/webhooks]. Para cobros **no hay webhook todavía**.
- **Registro:** `PUT /v1/tenant/webhook {"url": "https://…"}` con nuestra propia llave; solo `https` y público (se rechaza cualquier destino que resuelva a una dirección interna, también en cada entrega). `POST /v1/tenant/webhook/test` entrega un evento de prueba y dice qué contestó el servidor. Una sola dirección y un solo secreto por cuenta; **en una cuenta real, registrar o cambiar la dirección y rotar el secreto exige una llave `sk_live_`** (con `sk_test_`, 403).
- **Cuerpo:** `{"id":"40545","eventType":"payment.settled","attempt":1,"payload":{"paymentId":"…","asset":"BS","amount":"5000000","bankReference":"012345678901","method":"pago_movil","reference":"…"}}`. Lo único garantizado en los tres tipos es `payload.paymentId`; `failed` y `reversed` traen también `reason`. **Antes de cerrar nada se lee el pago completo con `GET /v1/payments/{id}`.**
- **Cabeceras:** `x-signature: sha256=<hex>`, `x-timestamp` (milisegundos), `x-event-type`, `x-event-id`, `x-delivery-attempt`.
- **Firma:** `HMAC-SHA256(secreto, "<x-timestamp>.<cuerpo crudo>")` en hexadecimal, **sobre los bytes crudos** (si se lee el JSON y se vuelve a escribir, no coincide). Comparación en tiempo constante. Ventana antirrepetición de ±5 minutos que **aplica el receptor** (nosotros).
- **Reglas del receptor:** verificar firma y frescura primero; **deduplicar por `id`** (la entrega es «al menos una vez»); responder 2xx en menos de 5 segundos y procesar aparte.
- **Reintentos:** hasta 12, con espera creciente (5 s, 15 s, 45 s, 2 min 15 s, 6 min 45 s, 20 min, ~1 h, ~3 h, 6 h). Agotados, el evento queda «muerto»: se ve con `GET /v1/events?status=dead` y se reentrega con `POST /v1/events/{id}/retry` o `retry-dead`. Hay que vigilar esa cola.
- **Qué hace nuestro adaptador hoy** (`apps/servidor/src/bolivarConnect.ts`, `rutas/bolivarConnectAviso.ts`): comprueba la firma, la ventana y el cuerpo y responde 200 **sin escribir nada**. La deduplicación durable y el cierre del asiento son la etapa 2.

## 6. Ambiente de pruebas

- Dirección: `https://qa.bolivarconnect.com/v1`; llave `sk_test_…` de «tu cuenta de pruebas» (`environment: "sandbox"`). Para pasar a producción se cambian dirección y llave; «el contrato no cambia» [DOC, /empezar/entorno-de-pruebas].
- `POST /v1/test-helpers/seed` da de alta beneficiarios ficticios (pago móvil `V10000001`, banco `0102`, `04140000001`; transferencias `V10000002` y `V10000003`) y, según el modelo, saldo simulado.
- **Escenarios provocados con el concepto (`reference`) de cada pago:** `TEST:SETTLED` (o ninguno) → `settled`; `TEST:SUBMITTED` → `submitted` y se queda; `TEST:UNKNOWN` → `unknown`; `TEST:TIMEOUT_AFTER_SUBMIT` → `unknown` y se resuelve solo a `settled` en menos de un minuto (el caso peligroso). Rechazos inmediatos: banco `9999` (`bank_unreachable`) o un nombre que empiece por `NO TITULAR` (`beneficiary_mismatch`).
- `POST /v1/test-helpers/payments/{id}/resolve {"outcome":"settled|failed|returned"}` cierra un pago en curso o devuelve uno liquidado y dispara el aviso que toca. Solo con `sk_test_` de una cuenta de pruebas.
- Con modelo «cuenta propia» el sandbox se parece a producción: el pago NO liquida en el acto (sale `submitted` y se liquida solo en ~20 s), tope de 500 USD por operación y comisión simulada de la red de 0,3 %. `POST /v1/test-helpers/fundings` anota un cambio de USD a Bs para tener saldo.
- Probar el aviso: `POST /v1/tenant/webhook/test` contra nuestra dirección. Lo de `/sandbox/*` (caos, banco simulado) solo existe si se corre su plataforma en local.
- **Cobros:** corren contra el «Calidad» del BDV, que solo conoce dos pagos: referencia terminada en `3958` (1,00 Bs, «FULANITO DETAL») y en `1140` (2,00 Bs, «PEPITO PÉREZ»); cada uno se puede usar una sola vez. Con `sk_test_`, las lecturas, la verificación y el vuelto salen de un banco simulado [DOC, /cobros/widget y /cobros/api].
- **Importante:** `settled` inmediato en el sandbox es un artefacto; construir sobre el aviso, no sobre la respuesta.

## 7. Errores y límites

**Forma de todo error:** `{"error":{"type","code","message","request_id","meta"}}`. Se programa contra `code` (nunca contra `message`), con un caso por defecto para códigos nuevos [DOC, /referencia/errores].

| Familia (`type`)        | HTTP               | ¿Reintentar?                           |
| ----------------------- | ------------------ | -------------------------------------- |
| `invalid_request_error` | 400, 404, 409, 422 | No sin corregir                        |
| `authentication_error`  | 401, 403           | No                                     |
| `rate_limit_error`      | 429                | Sí, más despacio (`Retry-After`)       |
| `upstream_error`        | 502, 503           | Sí, con la **misma** `Idempotency-Key` |
| `api_error`             | 5xx                | Sí                                     |

Códigos que importan: `validation_failed`, `quote_expired` (422), `quote_already_consumed` (409), `limit_exceeded` (422, con `meta.limit` = `per_tx_max`, `daily_max`, `monthly_max`, `daily_count_max`), `insufficient_tenant_funds`, `idempotency_key_reused` (409), `idempotency_request_in_flight` (409), `beneficiary_blocked`, `beneficiary_instrument_missing`, `no_route_available` (503), `invalid_state_transition` (409). Los de la cuenta BDV: `bank_credential_missing`, `bank_credential_invalid`, `bank_credential_mismatch`, `money_movement_disabled`, `daily_limit_exceeded`, `idempotency_key_required`, `bank_rejected`, `bank_unavailable`.

**Límites** [DOC, /referencia/limites]: mínimo ~925 Bs (1 token, se mueve con la tasa, «no los dejes al borde»); pago móvil ≤ 100.000 Bs; transferencia ≤ 500.000 Bs; diario 2.000.000 Bs; 300 peticiones por minuto; cotización de un solo uso y ~60 s; `Idempotency-Key` vale 24 h; el aviso corta a los 5 s. Los topes tienen precedencia (beneficiario > cliente > cuenta > plataforma), el más específico gana entero. Del lado del BDV (vuelto y C2P): vuelto simple ≤ 150.000 Bs, cuentas múltiples ≤ 50.000 Bs; celulares 0412, 0414, 0416, 0422, 0424, 0426; concepto de 3 a 30 letras.

**Idempotencia:** misma clave y mismo cuerpo devuelve la respuesta original (con `Idempotent-Replayed: true`); mismo clave y cuerpo distinto, 409. El servidor **no la exige**: «un reintento de red sin ella es exactamente cómo se paga dos veces». Nuestro adaptador la **exige** (8 a 64 caracteres) y se niega a dispersar sin ella.

## 8. Qué dice Divoox hoy y qué se reemplaza o se conecta

Lo de Divoox sale del código y de `CANDADOS.md` (leído hoy), no de la documentación de ellos.

| Lo de hoy en Venezuela                                                                                                                                                                                                                                                                       | Con Bolívar Connect                                                                                                                                                                                                                                                                                                                                                     | Decisión                                                                                                    |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| **Recarga de saldo del conductor por pago móvil** (`recargasPagoMovil.ts`, C-RECARGA-PAGO-MOVIL): el conductor paga al pago móvil del responsable de su ciudad, manda referencia y captura, y el responsable toca «Sí llegó» mirando su banco; a los 30 y 60 minutos se recuerda y se escala | **SE REEMPLAZA el «Sí llegó» manual** cuando el pago va a la cuenta BDV de Divoox: `verificaciones` lo aprueba al instante, una sola vez por comprobante. **SE CONECTA** a lo que ya existe: `venderSaldo`, el libro, el aviso al celular, la tasa fijada y el índice único de referencia. Desaparecen la captura y los recordatorios de ese camino                     | Richard: ¿el pago pasa a la cuenta de Divoox? (cambia el papel del Gerente: hoy vende saldo y gana el 10 %) |
| **Retiros por pago móvil** (`retirosPagoMovil.ts`, C-RETIRO-PAGO-MOVIL): saldo apartado al pedir, el Gerente transfiere desde su banco en 24 a 72 horas y sube la captura; mínimo 1 USD, máximo 500 USD                                                                                      | **SE REEMPLAZA el pago manual y la captura** por una dispersión: Divoox cotiza y paga; el aviso `payment.settled` marca «pagado» y guarda `bankReference` como prueba. **SE CONECTA** a los estados, los disparadores (apartar al crear, devolver al anular), la bandeja y el canario. `failed` = anular y devolver; `unknown` = quedar «en revisión», jamás reintentar | Richard: ¿Divoox pone el fondo en Bolívar Connect? (ver riesgo legal)                                       |
| **Cargar saldo a Gerentes** (billetera, fondo en bolívares, «cargar saldo» a un toque, el servidor convierte bolívares) y **saldo prepago del restaurante** (recarga declarada con referencia y comprobante; la acredita el equipo con doble firma)                                          | **SE REEMPLAZA** la acreditación manual por la verificación automática del pago a la cuenta de Divoox. **SE CONECTA** el libro `restaurante:<id>` y el fondo en Bs del Gerente. La doble firma queda para lo que no se pueda verificar                                                                                                                                  | Después de la recarga del conductor                                                                         |
| **Saldo Divoox del cliente** (carga hoy solo del equipo)                                                                                                                                                                                                                                     | **SE CONECTA** como carga propia del cliente por pago móvil verificado (lotes `saldo_clientes`). Nuevo; no es reemplazo                                                                                                                                                                                                                                                 | Después                                                                                                     |
| **Pago móvil de los viajes** (C-PAGO-MOVIL-VIAJE) y **pago directo al restaurante** (C-COMIDA-PAGO-RESTAURANTE): el dinero va del pasajero al conductor, o del cliente al restaurante, y quien cobra confirma «sí me llegó»                                                                  | **NO SE TOCA.** Ese dinero nunca pasa por una cuenta nuestra; Bolívar Connect solo lee la cuenta BDV de quien lo registra (una llave por cuenta). Verificar el pago de otra persona exigiría su propia llave del BDV. Se queda como está: confirmación manual, nunca «del banco»                                                                                        | Ninguna                                                                                                     |
| **Conciliación** (`conciliacion.ts`, `conciliacionViajes.ts`): cuadra pedidos, Stripe, abonos y retiros; no tiene tramo en bolívares contra un banco                                                                                                                                         | **SE CONECTA un tramo nuevo en bolívares:** cada día, lo recibido por `verificaciones` contra `GET /bancos/bdv/pagos` y `…/comisiones`, y lo dispersado contra `GET /v1/payments` (por `settled_at`, con `bank_reference`). Pagos recibidos sin verificar, avisos muertos y pagos `unknown` van al canario                                                              | Etapa 2                                                                                                     |

**Riesgos y huecos que esta comparación destapó (todos [INF] hasta probarlos en el sandbox):**

1. **El mínimo de 1 USD de retiro está al borde del mínimo de la red** (~925 Bs = 1 token). «Un movimiento de tasa lo pasa al otro lado»: la dispersión se rechazaría con `amount_below_minimum`. El retiro por Bolívar Connect necesita un mínimo propio con margen (por ejemplo 2 USD) o redondear hacia arriba. El adaptador ya frena todo lo que esté por debajo de 925 Bs.
2. **El nombre debe coincidir con el titular de la cuenta** («el rechazo bancario más frecuente es de titularidad»). El retiro de Driver pide banco, cédula y celular, **no el nombre del titular**: hay que decidir de dónde sale (perfil del conductor, que puede no coincidir) o agregar un campo.
3. **El celular del beneficiario es obligatorio** y se valida con los prefijos 0412, 0414, 0416, 0422, 0424, 0426; un fijo se rechaza. El adaptador normaliza `+58`, `58` y `0`.
4. **El remitente (`sender`) es obligatorio:** cédula o RIF, nombre, apellido, celular y correo de quien ordena. Para Divoox debe ser la persona jurídica titular de la cuenta (ver 9). Se puede dejar un remitente por defecto en su plataforma.
5. **El pago móvil entra a la cuenta del BDV con límites del banco y comisiones por operación** (`/comisiones`): el costo del cobro no es cero aunque Bolívar Connect no cobre por verificar (por confirmar con su tarifa).
6. **Pagos de otros bancos:** «uno de los puntos que estamos confirmando con el banco» es que aparezcan en la consulta del BDV [DOC, /cobros/cuenta-bdv]. Si no aparecen, solo se verificaría a quien paga desde el BDV. **Es el punto que decide si el cobro sirve en Venezuela.**
7. **Solo pagos del día** en la lista y, a falta de prueba, en la verificación.
8. **Dinero ajeno, riesgo legal (pregunta al abogado venezolano, no se decide aquí):** Bolívar Connect dice que no custodia fondos, pero el saldo prepago de conductores y restaurantes es dinero de ellos en nuestra contabilidad (`C-SALDO-PREPAGO-GERENTE`, y la consulta ya anotada del abogado sobre el saldo prepago del restaurante). Que el cobro entre a una cuenta de Divoox, y que Divoox prefondee dispersiones, mueve esa pregunta de sitio; no la resuelve.

## 9. Lo que construimos hoy (etapa 1: solo pruebas, apagado)

- `apps/servidor/src/bolivarConnect.ts`: cliente de tres piezas.
  - `verificarPagoMovil({referencia, montoCentimos, pedido})` → `aprobado` solo si el estado es `aprobado` **y** el monto de la respuesta, si viene, es exactamente el del pedido. Cualquier estado desconocido = no aprobado. Menos de 4 dígitos no llama.
  - `cotizar(céntimos)` y `dispersar({claveIdempotencia, cotizacion, metodo, beneficiario, remitente, concepto})`: valida antes de salir (tope por instrumento, mínimo, cotización vencida, cédula, celular, banco, cuenta de 20 dígitos, concepto) y **se niega sin clave de idempotencia**. Canal estricto de fábrica. Traduce el estado: `submitted` → en curso, `settled` → liquidado (**no cierra nada**), `failed` → fallido (único que permite reintentar, con otra cotización y otra clave), `unknown` → en duda (nunca reintentar), `reversed` → devuelto.
  - `leerPago(id)`: el estado completo antes de cerrar nada.
  - `leerAviso(...)`: firma HMAC sobre los bytes crudos, ventana de 5 minutos, comparación en tiempo constante, cuerpo entendido. No escribe en ninguna base.
- `apps/servidor/src/rutas/bolivarConnectAviso.ts`: `POST /datos/bolivar-connect/aviso`; 404 si está apagado, sin secreto o en producción; 401 firma mala o vieja; 400 cuerpo; 200 y nada más con firma buena.
- **Candado C-BOLIVAR-CONNECT-SOLO-PRUEBAS** y su prueba `bolivarConnect.test.ts` (34 pruebas): nace apagado; **una llave `sk_live_` se rechaza siempre**; en producción no corre ni por dominio ni por `SITIO_URL`; la dirección es la de pruebas y solo cambia a localhost; ninguna llave en el repositorio; solo la ruta del aviso importa el adaptador (nada más puede mover dinero por él). Comprobadas en ROJO metiendo seis fallos a propósito (aceptar llave real, permitir producción, quitar la ventana de tiempo, quitar la exigencia de clave de idempotencia, no comprobar la firma, tratar `unknown` como liquidado): cada uno rompió sus pruebas.
- **Variables** (en el ambiente del servidor, nunca en el repositorio): `BOLIVAR_CONNECT_ENCENDIDO=si`, `BOLIVAR_CONNECT_API_KEY` (`sk_test_…`), `BOLIVAR_CONNECT_WEBHOOK_SECRET`. Nada de esto está puesto en ninguna parte.
- **No hace:** acreditar ni descontar saldo, tocar `retiros_pago_movil` o `recargas`, escribir en la base, ni nada en producción. No hay botón ni pantalla nueva.

## 10. Lo que falta y solo Richard puede dar

1. **La cuenta del BDV: confirmar de quién es.** La conexión exige una **cuenta jurídica** con RIF, afiliada a «BDVenLínea Empresas» y a sus servicios de conciliación [DOC, /cobros/cuenta-bdv]. Una cuenta de persona natural no sirve. Hay que decir a nombre de quién está (Divoox C.A. aún se está constituyendo; Windoce LLC no tiene RIF venezolano) y mandar el RIF.
2. **La afiliación con el BDV a los servicios de conciliación** (Consulta de Movimientos, Consulta de Saldo) y la **llave de conciliación** que da el BDV desde BDVenLínea Empresas. La saca el titular de la cuenta; ninguna IA debe tocarla. Si el banco ofrece una llave de **solo lectura**, esa es la que se pide (para verificar cobros). El vuelto y la clave C2P necesitan otra, que NO se pide ahora.
3. **Credenciales del sandbox de Bolívar Connect:** una llave `sk_test_…` (idealmente con `quotes:write`, `payments:read`, `payments:write`, `events:read`, `bdv:read`, `bdv:verify`) y el secreto del aviso (`whsec_…`, sale de `POST /v1/tenant/webhook-secret/rotate`). Las pide Gerencia a Víctor; se guardan en `~/.config/tumbite/bolivar-connect/` y en las variables de la vista previa; nunca en el repositorio.
4. **El sí por escrito para pasar a producción**, cuando el sandbox y los puntos de arriba estén probados. Hoy el adaptador **no puede** correr en producción aunque alguien ponga variables: hace falta editar su guarda y su candado.
5. **Decisiones de negocio:** (a) si la recarga del conductor pasa a la cuenta de Divoox y qué pasa con la comisión del 10 % del Gerente; (b) con qué dinero Divoox prefondea los retiros (bolívares o USDT/USDC) y cuánto; (c) el mínimo de retiro por Bolívar Connect con margen sobre ~925 Bs; (d) el plan y su precio, que ya no coinciden con lo que dijo Víctor (punto 11).
6. **Revisión del abogado venezolano** sobre el saldo prepago de conductores y restaurantes cuando el dinero entra a una cuenta de Divoox y Divoox dispersa (punto 8 de los riesgos).
7. **El correo del 14 dic (Víctor) y las preguntas de abajo:** las envía Gerencia.

## 11. Preguntas para Víctor (las envía Gerencia)

1. Precio: su `llms.txt` dice plan Standard con mínimo de **199 USD al mes y 1.799 USD de activación**; en el correo fue **100 USD al mes**. ¿Cuál vale, y hay activación?
2. Tope de transferencia: ¿500.000 Bs o 10.000.000 Bs?
3. ¿Qué modelo de fondeo nos tocaría (prefondeo, línea de cierre diario o cuenta propia)? ¿Se puede fondear en bolívares?
4. Cobros: ¿los pagos hechos desde **otros bancos** aparecen en la consulta del BDV? ¿Cuándo sale el aviso `payment.received`?
5. `POST /bancos/bdv/verificaciones` no está en el contrato OpenAPI: ¿cuál es la forma exacta de la respuesta y qué pasa si se repite la verificación del mismo pedido?
6. ¿Se pueden verificar pagos de días anteriores o solo los de hoy?
7. ¿Aceptan una cuenta jurídica de Divoox C.A. en constitución, o hay que esperar al RIF?
8. ¿Hay un remitente por defecto y cuál es el mínimo exacto de hoy en bolívares?
