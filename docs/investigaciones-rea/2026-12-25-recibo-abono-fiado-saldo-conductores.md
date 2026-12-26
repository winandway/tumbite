# Recibo de cada carga, «Abono», «Fiado» y cuenta por cobrar en «Saldo de conductores»

**Fecha:** 2026-12-25 · **Rama:** fase-saldo-recibo-fiado · **Quién pidió:** Richard (caso C-6 de Gerencia) · **Países:** todos · **Puesto:** investigador

**Estado del módulo (leer antes de programar):** `docs/autorizaciones/2026-12-25-billetera-recibo-fiado.md` ya tiene respuesta del tesorero: puede esperar a la 1.0 y la billetera no se programa sin la frase exacta «autorizo romper el congelamiento de billetera». Esta ficha no levanta ese freno. Deja listo el diseño y señala dónde coincide o choca con las diez condiciones del tesorero.

## 1. Referencia estudiada

| Qué                                                         | De quién                  | Para qué                                |
| ----------------------------------------------------------- | ------------------------- | --------------------------------------- |
| Deuda del conductor o de la flota y cómo se paga            | Uber, inDrive, DiDi, Bolt | Pago parcial, pago de más, comprobante  |
| Recibo, numeración, enlace público, pago parcial, anulación | Stripe, Square            | Campos y reglas del recibo              |
| Saldo del cliente y estado de cuenta                        | Stripe, QuickBooks, Xero  | Libro, saldo corrido, sobrepago         |
| Fiado de tienda                                             | Treinta, Khatabook        | Vocabulario, abonos, aviso por WhatsApp |

Rappi y DoorDash no se investigaron para este punto: [NV].

## 2. Evidencia y sus limitaciones

### 2.1 Lo nuestro, con REA

- [REA] `ev_344e43a6007534eecd990fa4e637fdf9a8b1c3f4c1e9dd753d673c3c3ffc2072`: `https://staging.tumbite.com/panel` como visitante, sin cuenta, 390 px, idioma `es-US`. Muestra solo el formulario de entrada (correo y contraseña). Las rutas de datos vistas en la red son `/datos/cuentas/yo` y `/datos/publico`. Huella del árbol de accesibilidad: sha256 `066a84f522f61f3e00e1b28baeb7da3a6a21935eaf019a6ad6f48a098da26d5f`. Paquete: `docs/investigaciones-rea/evidencia-rea-2026-12-25-recibo-abono-fiado.json`.
- [NV] La pantalla «Saldo de conductores» no se observó en vivo: pide sesión y no se usaron cuentas. Todo lo de abajo sobre ella sale de leer el código.
- [OBS] Las cabeceras de staging llevan `x-robots-tag: noindex, nofollow`.

### 2.2 Lo nuestro, leyendo el código

**Carga manual de hoy**

- Pantalla: `apps/panel/src/panel/SuperSaldoConductores.tsx`. Motivos fijos como texto en `T.es.motivos` (línea 50) y `T.en.motivos` (línea 111): «Regalo de arranque», «Pagó por pago móvil», «Corrección del equipo». `FormCarga` (línea 428): monto, motivo, comprobante de texto opcional, pantalla de revisión y confirmación, borrador que no se pierde (`useBorrador`).
- El mismo formulario (`CargarSaldoConductor`) se usa en `SaldoCabecera.tsx`, `RegistrarConductor.tsx` y `SuperFichas.tsx`. Cambiarlo cambia las cuatro entradas.
- Ruta: `POST /datos/admin/conductores-ciudad/:id/saldo` (`apps/servidor/src/rutas/saldoConductores.ts:70`), rol `admin`, pasa por `hacerOPedirAprobacion` con tipo `saldo_conductor`. **No lleva clave contra repetidos**; solo el botón deshabilitado.
- Ejecución: `finanzas/controlDual.ts:192` llama a `cargarSaldoConductor` (`saldoConductores.ts:149`), que hace un lote con `sentenciasCarga` (línea 94): fila en `cargas_saldo_conductor` y asiento en el libro, bolsillo `prepago`, referencia `carga-saldo:<id>`. Luego `avisarSaldoRecargado` (`avisoSaldo.ts`) manda aviso y WhatsApp.
- Si pasa el límite, la carga queda pendiente y la respuesta no trae `id`: **el recibo solo puede nacer al ejecutarse**, no al pedirla.
- Tabla (`schema.sql:5682`): `id, conductor_id, zona_id, pais, moneda, monto, tipo ('manual','regalo_nuevo','regalo_a_saldo'), motivo, comprobante, autor_id, creado_en, vence_en`. No hay número de recibo. El `CHECK` de `tipo` impide tipos nuevos sin migración: por eso tablas aparte.
- Historial: `GET /datos/admin/conductores-ciudad/:id/cargas` usa `cargasDeConductor` (`saldoConductores.ts:620`, últimas 30, con autor). No encontré pantalla del panel que lo consuma: **el historial reabrible hay que construirlo**.
- Ojo: el texto «Regalo de arranque» convierte la carga en el bono (`esMotivoRegaloArranque`). Los motivos ya deciden comportamiento por texto; «Fiado» no debe repetir ese patrón.

**Ya existe otra «deuda»:** C-CREDITO-CONDUCTOR (`creditoConductor.ts` y `CreditoConductores.tsx`, lista «Quién debe»). Es el saldo en negativo por comisiones, se paga solo con ganancias y la lista también la ve el Gerente de Zona. El fiado es otra cosa: saldo positivo entregado y no pagado. Deben llevar nombres distintos y no sumarse sin decirlo.

**Piezas reutilizables**

| Necesidad                         | Pieza                                                                                                   | Qué se copia                                                                                                                                  |
| --------------------------------- | ------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| PDF sin dependencias nuevas       | `apps/servidor/src/contratoPdf.ts` (`pdf-lib`)                                                          | La técnica, colores y saneo de caracteres. **No el diseño**: es horizontal y a dos columnas; el recibo va vertical, una columna y logo arriba |
| Enlace público secreto            | `rutas/pedidoCompartido.ts` (`nuevoToken` y `sha256`, `noindex`, validación de forma del código)        | Patrón de ruta `GET /publico/...`                                                                                                             |
| Página pública                    | `apps/panel/src/sitio/TicketPublico.tsx`, `FirmaContrato.tsx`; rutas en `App.tsx` (`/t/`, `/contract/`) | Ruta nueva tipo `/receipt/<llave>`                                                                                                            |
| Regenerar enlace                  | `rutas/contratos.ts`, `POST /admin/contratos/:id/enlace`                                                | Ver riesgo de reapertura en la sección 5                                                                                                      |
| Captura privada obligatoria       | `rutas/agentes.ts:2453` (`POST /admin/agentes/:id/captura`) y su `GET`                                  | `tipoReal`, `MAX_FOTO_BYTES` (3 MB), `guardarFoto` en R2, `private, no-store`                                                                 |
| Subir foto en el panel            | `apps/panel/src/panel/SubirFoto.tsx`; ejemplo completo en `CargarSaldoGerente.tsx`                      | Componente y compresión                                                                                                                       |
| Imagen del recibo en el navegador | `toBlob` como en `camara.tsx` y `SubirFoto.tsx`                                                         | Lienzo a PNG                                                                                                                                  |
| WhatsApp por texto                | `Flota.tsx` (`wa.me/?text=`), `agente/Equipo.tsx` (`navigator.share`)                                   | Mensaje prellenado                                                                                                                            |
| Logo                              | `apps/panel/public/marca/` (`divoox-logo-oscuro.svg`, `divoox-logo-correo.png`)                         | El PDF necesita PNG                                                                                                                           |

`recibosAvisos.ts` **no sirve**: son los acuses de las notificaciones push, no recibos de dinero. Los recibos de viaje (`rutas/viajesHistorial.ts`, `/viajes/:id/recibo`) son pantallas con sesión, sin enlace público.

`saldoVenderSinCaptura.test.ts` es del saldo para vender del Gerente (recarga sin captura). `quienVeLaCaptura.test.ts` es del chat de ayuda: enseña que el texto de «quién ve esta captura» tiene que ser verdad.

**Permisos del Gerente de Zona:** `packages/compartido/src/permisosGerente.ts` (`PERMISOS_GERENTE`) y `apps/servidor/src/permisosGerente.ts` (`exigirPermisoGerente`). `saldos.ver` existe con `construido: false` y es solo lectura. No hay permiso de cargar saldo de conductores. Esta función es del equipo interno: **no se agrega permiso de Gerente**. `docs/MODELO-GERENTE-DE-ZONA.md` no menciona fiado.

### 2.3 Los grandes: deuda del conductor y de la flota

- [DOC] Uber Kenia: se paga desde la app; admite desde un mínimo hasta el saldo negativo completo y **no deja pagar más de lo que se debe**; 2 días de plazo tras el aviso; puede tardar 48 horas. La página no menciona comprobante. (F1)
- [DOC] Uber México, socios de flota: la deuda se ve como «Saldo» negativo en wallet.uber.com; pago mínimo o total, las veces que quiera; hasta 72 horas en reflejarse; el detalle por conductor sale del portal de proveedores. No menciona comprobante ni pago de más. (F2)
- [DOC] Uber Supplier: pestaña de pagos con saldo por conductor y reportes; en algunas regiones las facturas siguen en la herramienta anterior. Solo leído como extracto de búsqueda. (F3)
- [DOC] Bolt: botón para pagar la deuda en la app (donde hay tarjeta) o transferencia; el saldo se actualiza al momento o en 24 horas. El historial de movimientos está en la app. No menciona facturas. (F4, F5)
- [DOC] inDrive: recarga desde la billetera; si no aparece en 24 horas se escribe a soporte. No describe comprobante. (F6) Sobre el negativo y su plazo, ver nuestra ficha `2026-12-08-credito-conductor.md`.
- [NV] DiDi: no encontré documentación pública de comprobante de recarga. Lo del saldo negativo está en la ficha del 8 de diciembre.
- [NV] Ninguna de las cuatro publica un recibo compartible de una carga hecha a mano por su equipo.
- [INF] «Fiar saldo a mano con recibo» no es función de las plataformas de transporte: su estándar es el saldo negativo automático. La referencia válida para el fiado es la contabilidad y las apps de tienda.

### 2.4 Recibos y cuentas por cobrar

- [DOC] Stripe: todo pago tiene recibo con número único y enlace para verlo en el navegador; el enlace del recibo vence a los 30 días y se puede renovar confirmando el correo. Exige nombre legal, correo y dirección de soporte y enlace de privacidad. (F7)
- [DOC] Stripe, factura en línea: enlace con identificador largo al azar; muestra detalle, montos y estado, y permite bajar PDF; vence 30 días después del vencimiento, máximo 120. (F8)
- [DOC] Stripe, numeración: prefijo más consecutivo (ejemplo `MYSHOP-1203`), por cuenta o por cliente. Fuera de la UE y Reino Unido usa por cliente por defecto porque **la numeración global deja ver cuántas facturas hay**. (F9)
- [DOC] Stripe, anulación: lo finalizado no se borra; se anula y queda el rastro; el enlace público sigue abriendo y dice que está anulada. (F10)
- [DOC] Stripe, pago parcial: se cobra cualquier monto hasta lo que falta; queda «monto pagado» y «monto pendiente», estado parcialmente pagada. Con pagos aplicados ya no se edita ni se anula la factura. Un sobrepago se guarda como saldo a favor. (F11)
- [DOC] Stripe, nota de crédito: baja lo que se debe **sin registrar un pago**. Es la forma correcta de corregir una deuda mal puesta. (F12)
- [DOC] Stripe, saldo del cliente: libro inmutable de cargos y abonos, por moneda; para deshacer se crea el movimiento contrario. (F13)
- [DOC] Square: el recibo digital lleva número de recibo único, fecha y hora y tipo (venta, devolución); oculta el contacto del comprador (solo últimos cuatro dígitos del celular). Los campos salen de un extracto de búsqueda de la ayuda del Reino Unido; al abrir la página no se listaban. (F14, F15)
- [OBS] QuickBooks (foros de usuarios, no documentación): el sobrepago queda «sin aplicar»; convertirlo además en nota de crédito duplica el saldo a favor; hay quejas de saldo corrido que no cuadra con el total. (F16)
- [NV] Xero: no encontré documentación oficial; solo pedidos de usuarios.

### 2.5 Fiado de tienda

- [DOC] Treinta (web oficial): cada deuda va a un cliente con su historial; cada abono, incluso parcial, se registra aparte y el saldo pendiente se recalcula solo. (F17) Su ficha de tienda dice que los comprobantes se envían por WhatsApp o correo (extracto de búsqueda, F18).
- [DOC] Khatabook: desde la ficha del cliente se abre una transacción y se comparte (F19). Recordatorio por SMS un día antes de la fecha y enlace para compartir por WhatsApp; artículo de 2020, puede haber cambiado (F20).
- [NV] Que Treinta o Khatabook pongan el saldo total dentro del recordatorio o del comprobante compartido.

### 2.6 Compartir desde la web

- [DOC] `navigator.share` puede enviar archivos (PNG, PDF), solo en HTTPS y tras un toque; no está en todos los navegadores, hay que preguntar con `canShare`. (F21)
- [DOC] `wa.me/<número>?text=` solo prellena texto; la página no ofrece adjuntar archivos. (F22)
- [INF] En computadora: botón «Descargar» y «Copiar enlace»; en celular: «Compartir» con el archivo; siempre «Enviar por WhatsApp» con texto y enlace.

## 3. Diagrama

```
Equipo (con permiso de dinero)
   |
   v
[Cargar saldo] -- motivo en lista fija (código, no texto) --+
   |                                                        |
   | bajo el límite                        sobre el límite  |
   v                                                        v
 LOTE: carga + libro(prepago) + recibo(N)        [Para aprobar] -- firma --> LOTE
   |          \
   |           \-- si motivo = fiado: fila en fiados_conductor (deuda +)
   v
 [Recibo visible] --> imagen / PDF vertical / enlace público / WhatsApp

[Registrar pago del fiado] -- captura obligatoria -- monto <= deuda
   v
 LOTE: pagos_fiado + recibo(N+1)          (NO mueve saldo ni libro)
   v
 deuda - ; recibo propio

[Anular fiado] -- motivo + autor --> fiado «anulado» + recibo marcado ANULADO
                                     (nada se borra; no es un pago)

Deuda por persona y moneda = fiados vigentes - pagos vigentes
```

## 4. Comparación con Divoox

| Hallazgo                                        | Divoox hoy                                                                                          | Veredicto                  |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------- | -------------------------- |
| Toda operación de dinero deja recibo con número | Solo fila y asiento; sin número ni pantalla                                                         | Falta                      |
| Historial por persona con quién la hizo         | Ruta `/cargas` existe, sin pantalla encontrada                                                      | A medias                   |
| Enlace público con llave, sin datos privados    | Patrón en pedido compartido y contrato                                                              | A medias (reutilizable)    |
| Pago parcial con pendiente a la vista           | Nada                                                                                                | Falta                      |
| No pagar de más                                 | Nada (el papel de autorización ya lo pide)                                                          | Falta                      |
| Anular sin borrar ni fingir un pago             | El papel original decía corregir «con un pago registrado»; el tesorero pide anulación (condición 7) | Falta; vale la condición 7 |
| Libro inmutable por moneda                      | `libro` y `escribirEnLibro`                                                                         | Lo tenemos                 |
| Captura privada del comprobante                 | `/admin/agentes/:id/captura`                                                                        | Lo tenemos (reutilizar)    |
| Clave contra repetidos                          | El `POST` de saldo no la lleva                                                                      | Falta                      |

## 5. Decisión propuesta

### 5.1 Nombres

«Abono» **sí confunde**. En las apps de fiado, abono es el pago parcial de una deuda (Treinta, F17), y aquí se pide para lo contrario: saldo que entra. Además hay dos definiciones internas distintas: el encargo dice «dinero que Divoox le entrega» y la condición 1 del tesorero dice «dinero ya recibido que entra como saldo». **Hay que fijar una antes de programar**, con las palabras originales de Richard.

| Uso          | Español                   | Inglés                 | Texto de ayuda                                                         |
| ------------ | ------------------------- | ---------------------- | ---------------------------------------------------------------------- |
| Motivo       | Abono (no queda debiendo) | Deposit (nothing owed) | «Saldo que entra sin deuda. Para pagar un fiado usa "Registrar pago".» |
| Motivo       | Fiado (queda debiendo)    | On credit (to be paid) | «Se le entrega saldo hoy y lo paga después. Suma a su deuda.»          |
| Botón aparte | Registrar pago del fiado  | Record a payment       | «Baja la deuda. No le suma saldo.»                                     |
| Lista        | Fiado por cobrar          | Amount due (credit)    | Distinto de «Quién debe» (comisiones)                                  |

No usar «Credit» solo en inglés: en Stripe una nota de crédito significa que se debe menos (F12). Si la persona tiene fiado abierto y se elige «Abono», avisar antes de confirmar.

El motivo viaja como código (`abono`, `fiado`, `regalo_arranque`, `pago_movil`, `correccion`) y la etiqueta se traduce al mostrar.

### 5.2 Recibo

- **Número:** corto, consecutivo único, con prefijo fijo (ejemplo `R-000124`), asignado en el mismo lote que la carga. Un anulado conserva su número. Costo conocido: la numeración global deja estimar el volumen (F9); se acepta porque el número no sirve para buscar nada en público.
- **Vista interna y campos del recibo:** número, tipo (carga, pago de fiado, anulación), fecha y hora con zona, nombre completo, monto, moneda, motivo, quién lo hizo, comprobante, estado, y para fiado: antes debía, pagó, queda debiendo.
- **Enlace público (condición 9):** Divoox con logo y contacto de soporte, número, fecha, nombre de pila, monto y moneda, motivo de la lista fija y estado (vigente o anulado). Nada más: ni apellido, celular, placa, ciudad, saldo, deuda, autor, comprobante ni texto libre. `noindex`, sin caché compartida, sin búsqueda por número, llave de 128 bits o más.
- **Imagen y PDF para compartir:** los mismos campos que el enlace (un archivo se reenvía igual que un enlace). Vertical, una columna, logo arriba. Dinero recibido en verde; deuda en rojo.
- **«Quién la hizo» y «cuánto debe»:** Richard quiere verlos y el enlace público no puede llevarlos. Se resuelve así: el autor se ve en la vista interna; la deuda pendiente va en el **texto** del WhatsApp que se manda al celular de la persona («Te queda por pagar 5,00 USD») y en su app.
- **Reapertura:** si solo se guarda la huella de la llave (como el pedido compartido), no se puede volver a mostrar el mismo enlace; regenerarlo rompe el ya enviado (como los contratos). Para reabrir sin romper: guardar la llave en la fila del recibo, que solo lee el equipo. Lo que expone es mínimo.
- **Vencimiento:** Stripe vence sus enlaces (F7, F8). Aquí no se propone vencer: la persona lo usa como comprobante y el contenido es mínimo. [INF]

### 5.3 Fiado y pagos

- Deuda **por persona y moneda**, nunca mezclada. Saldo corrido en el estado de cuenta (cada línea: fecha, número, fiado o pago, queda). Los pagos se aplican al fiado más antiguo.
- Pago parcial permitido; cada uno con su recibo y su captura.
- Pago de más: **se rechaza con un mensaje que dice cuánto debe**, como Uber (F1). No se recorta en silencio ni se crea saldo a favor.
- Pago en otra moneda (deuda en USD, paga en bolívares): el monto que baja es en la moneda de la deuda; se anotan aparte lo recibido y la referencia. El tesorero exige no convertir solo (condición 3): la tasa no la calcula el sistema.
- Anular: solo permiso de dinero, con motivo y autor (condición 7). Anular la deuda no retira el saldo ya entregado. Un fiado con pagos aplicados no se anula sin anular antes sus pagos (mismo criterio que Stripe, F11).
- Tope de deuda abierta 50 USD por persona, en la misma sentencia (condición 3). No cobrar solo del saldo ni de ganancias (condición 8). `retirable.ts` no se toca.
- Quién: equipo con permiso de dinero, nunca conductor ni Gerente (condición 6). Hoy la carga solo pide rol `admin`: hay que sumar el permiso en las rutas de fiado.
- Aviso a la persona en cada fiado, pago y anulación; y el conductor ve su deuda en Driver (condición 10). Lo de Driver exige su novedad para conductores y versión de tienda.
- Historial: en la ficha del conductor, con «Ver recibo» en cada línea. Si va como lista con decisiones, usa `TarjetaCaso` (C-TARJETA-POR-CASO).
- **Fleet Partner:** la carga exige una cuenta con rol `repartidor` (`cuentaDeConductor`), y `socios_flota` enlaza una cuenta que puede no serlo. Comprobar la cuenta real de la etiqueta antes de prometer que el fiado cubre a todo Fleet Partner. [NV]
- `dineroDeLaCuenta.ts`: incluir las tablas nuevas (condición 10).

## 6. Pruebas de aceptación

Cada una primero en rojo.

1. Cada carga manual ejecutada deja exactamente un recibo con número consecutivo; una carga pendiente de firma no tiene recibo hasta firmarse.
2. Si falla el recibo o el fiado, no quedan ni carga ni asiento (un solo lote).
3. Dos toques o reintento con la misma clave: una sola carga, un solo fiado, un solo recibo.
4. «Fiado» y «Abono» se deciden por código, en español y en inglés; un texto libre que diga «fiado» no crea deuda.
5. «Fiado» nunca se combina con el regalo de arranque.
6. La deuda abierta no pasa de 50 USD, ni con dos pedidos a la vez.
7. Pago sin captura: rechazado. Captura de tipo falso o de más de 3 MB: rechazada. La captura no se ve sin sesión del equipo.
8. Pago parcial: la deuda baja ese monto, el saldo y el libro no cambian, nace recibo propio.
9. Pago mayor que la deuda: rechazado diciendo cuánto debe; con dos toques simultáneos tampoco pasa.
10. Referencia de comprobante ya usada: aviso antes de guardar.
11. Anular exige motivo; la deuda baja, queda el registro, el enlace dice «anulado» y no nace ningún pago.
12. Pasar a fiado una carga vieja: solo tipo `manual`, una vez, con autor y motivo; no vuelve a sumar saldo (caso de la carga del 25 de diciembre).
13. El enlace público devuelve solo los campos permitidos (la prueba enumera las claves de la respuesta); llave corta o inventada da 404; lleva `noindex`.
14. El enlace reabierto desde el historial es el mismo que se envió.
15. El Gerente de Zona, el conductor y un admin sin permiso de dinero reciben 403 en fiado, pago y anulación.
16. El fiado no aumenta lo retirable.
17. PDF vertical con logo, en español e inglés, con nombres acentuados y con `ñ`.
18. En un navegador sin compartir archivos quedan «Descargar», «Copiar enlace» y WhatsApp con texto.
19. En staging, con cuentas de prueba: cargar fiado, compartir desde un celular real, pagar en dos partes y abrir el enlace en ventana privada.
20. Guía interna «?» con capturas (es panel de operaciones: no va en Docs públicos); la guía pública de Driver si se muestra la deuda.

## Fuentes (consultadas el 25 de diciembre de 2026)

- F1 https://www.uber.com/ke/en/blog/how-to-pay-your-service-fee-to-uber-using-uber-drivers-app/
- F2 https://www.uber.com/es-MX/blog/gestion-de-adeudos-socios-flotilleros
- F3 https://www.uber.com/nz/en/drive/vehicle-solutions/supplier-portal/payments
- F4 https://bolt.eu/en-ke/support/articles/360017662899/
- F5 https://bolt.eu/en/support/articles/360020429260/
- F6 https://indrive.com/help/drivers/how-to-top-up-your-indrive-account
- F7 https://docs.stripe.com/receipts
- F8 https://docs.stripe.com/invoicing/hosted-invoice-page
- F9 https://docs.stripe.com/invoicing/customize
- F10 https://docs.stripe.com/invoicing/overview
- F11 https://docs.stripe.com/invoicing/partial-payments
- F12 https://docs.stripe.com/invoicing/dashboard/credit-notes
- F13 https://docs.stripe.com/invoicing/customer/balance
- F14 https://squareup.com/help/gb/en/article/7702-information-included-on-square-receipts
- F15 https://squareup.com/help/us/en/article/5212
- F16 https://quickbooks.intuit.com/community/payments-3/qbo-customer-overpayments-19105
- F17 https://treinta.co/control-de-deudas
- F18 https://apps.apple.com/us/app/treinta/id1644703591
- F19 https://khatabook.com/help/en-us/category/X1icnhAAACQAa-d2/
- F20 https://khatabook.com/blog/use-khatabook-for-faster-returns
- F21 https://developer.mozilla.org/en-US/docs/Web/API/Navigator/share
- F22 https://faq.whatsapp.com/5913398998672934
