# Recibo de viaje (no fiscal): investigación y decisión

**Fecha:** 25 dic 2026 · **Rama:** docs-regla-trenes (sin commit) · **Quién pidió:** Richard (los clientes piden un recibo bonito al terminar la carrera: impreso, por correo o por WhatsApp, y que el cliente elija).
**Aplica a:** Venezuela y Estados Unidos (con reglas legales distintas).

## 1. Referencia estudiada

Uber, Lyft, DiDi, inDrive, Cabify, Bolt, Grab, Yummy Rides y Ridery (recibo, historial, reenvío y preferencia). Curb, TaxiCaller, FREENOW y taxis de Nueva York (recibo en el vehículo). Square (cómo se pregunta y se recuerda la preferencia). Meta (WhatsApp), FTC (correo en EE. UU.), SENIAT (Venezuela) y la ley de Michigan para apps de transporte.

## 2. Evidencia y sus limitaciones

### Etiquetas usadas

- **[REA]** captura con REA (identificador en la tabla de abajo).
- **[DOC]** página oficial abierta y leída.
- **[DOC-B]** fuente pública vista solo como extracto del buscador; no se abrió la página. Pesa menos.
- **[DOC-3]** fuente de un tercero (no es la empresa de la que habla).
- **[OBS]** observación directa. **[INF]** inferencia nuestra. **[NV]** no verificado.

### Paquete REA

`docs/investigaciones-rea/evidencia-rea-2026-12-25-recibo-de-viaje.json.gz` (7 capturas de páginas públicas, sin sesión ni cuenta). El SHA-256 del paquete está al final de la sección. Imágenes en `docs/capturas/recibo-de-viaje/`.

| Página                                                                                                                                        | Qué muestra                                                                                                                          | Evidence ID        |
| --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ | ------------------ |
| [Ayuda Uber: recibo del viaje](https://help.uber.com/en/riders/article/how-to-get-a-trip-receipt?nodeId=846f6cad-6f27-492a-9e0b-d2f056e1298e) | Correo automático, ver en la app, reenviar, PDF                                                                                      | `ev_34a41cf8…11e8` |
| [Ayuda DiDi Australia](https://web.didiglobal.com/au/help-center/getting-a-trip-receipt/)                                                     | Correo automático y «My Trips»                                                                                                       | `ev_a906b7fd…df4a` |
| [Ayuda Lyft](https://help.lyft.com/hc/en-us/articles/115013078828-Ride-receipt-overview)                                                      | Correo y exportar desde el historial                                                                                                 | `ev_dd5d9259…81f9` |
| [Ayuda Bolt](https://bolt.eu/en/support/articles/360017382159/)                                                                               | Correo, descargar y reenviar                                                                                                         | `ev_57082038…539b` |
| [Ayuda Grab Filipinas](https://help.grab.com/passenger/en-ph/360038782911)                                                                    | Historial de 6 meses y recibos (preguntas plegadas, sin abrir)                                                                       | `ev_f435d5f7…ac73` |
| [Uber India, WhatsApp](https://www.uber.com/in/en/newsroom/booking-an-uber-ride-just-got-as-easy-as-sending-a-whatsapp-message/)              | Recibo dentro del chat                                                                                                               | `ev_f1735547…e984` |
| [Ayuda inDrive](https://indrive.com/es-mx/help/passengers/how-to-get-receipts)                                                                | El sitio respondió 403 al navegador automático; no se insistió. El texto citado abajo salió de una lectura aparte de la misma página | `ev_41fb3aa7…5c73` |

SHA-256 del paquete: ver la línea «Huella» al final de este documento.

**Límite:** son páginas de ayuda. No muestran el recibo real ni la pantalla de la app, porque eso exige cuenta.

### 2.1 Tabla comparativa por empresa

| Empresa          | ¿Correo automático?                                      | ¿Se puede apagar? | Dentro de la app                                            | PDF, reenviar, compartir                                              | WhatsApp o SMS                                                                      | ¿Lo da el conductor? |
| ---------------- | -------------------------------------------------------- | ----------------- | ----------------------------------------------------------- | --------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | -------------------- |
| Uber             | Sí, al terminar [REA][DOC]                               | **No** [DOC]      | «Your Trips» → viaje → «Receipt» [REA]                      | Reenviar; PDF desde la web y desde el correo [REA]                    | India: recibo en WhatsApp (piloto en Lucknow, dic 2021) [REA]; si sigue activo [NV] | [NV]                 |
| Lyft             | Sí, al cobrarse o en 24 h [REA][DOC]                     | **No** [DOC]      | «Ride history» con mapa [DOC]                               | Exportar varios viajes por correo [REA]; PDF y CSV [DOC-B]            | [NV]                                                                                | [NV]                 |
| DiDi (Australia) | Sí [REA][DOC]                                            | [NV]              | «My Trips» → recibo y factura de impuestos [REA]            | [NV]                                                                  | [NV]                                                                                | [NV]                 |
| inDrive          | Si hay correo en la cuenta [DOC-B]                       | [NV]              | Historial → botón «Recibo», según el país [DOC]             | «Compartir» desde el detalle [DOC-B]. Historial de solo 14 días [DOC] | No se encontró [NV]                                                                 | [NV]                 |
| Cabify           | Sí [DOC-B]                                               | [NV]              | «Viajes» e historial de facturas en AR, CL, ES y UY [DOC-B] | Descargar facturas en esos países [DOC-B]                             | [NV]                                                                                | No se encontró [NV]  |
| Bolt             | Sí [REA][DOC]                                            | [NV]              | «Activity» → viaje → «Get receipt» [DOC]                    | Botón «Download Receipt» en el correo [REA]                           | [NV]                                                                                | [NV]                 |
| Grab             | Sí, con correo verificado [DOC-B]                        | [NV]              | «Activity» → «Export Receipt» [DOC-B]                       | Correo o PDF [DOC-B]; historial de 6 meses [REA]                      | [NV]                                                                                | [NV]                 |
| Yummy Rides (VE) | Sus términos hablan de enviar recibos o facturas [DOC-B] | [NV]              | [NV]                                                        | [NV]                                                                  | [NV]                                                                                | [NV]                 |
| Ridery (VE)      | «Recibo» por correo u otro medio que elija Ridery [DOC]  | [NV]              | [NV]                                                        | [NV]                                                                  | [NV]                                                                                | [NV]                 |

Fuentes:

- Uber: [ayuda del recibo](https://help.uber.com/h/846f6cad-6f27-492a-9e0b-d2f056e1298e); [preferencias](https://help.uber.com/en/riders/article/how-to-update-my-communication-preferences?nodeId=80916783-0a44-498a-b9ef-acac5be70452), que dice que no se puede salir de los mensajes transaccionales, recibos incluidos.
- Lyft: [correos y recibos](https://help.lyft.com/hc/en-us/all/articles/115012925627-Lyft-emails-and-receipts) (la baja solo aplica a promociones).
- inDrive: [recibos pasajero](https://indrive.com/es-mx/help/passengers/how-to-get-receipts) y [conductor](https://indrive.com/es-mx/help/drivers/how-to-get-invoices).
- Cabify: [no recibo facturas](https://help.cabify.com/hc/en-us/articles/115005406429-I-m-not-receiving-invoices-or-receipts) y [pedir factura](https://help.cabify.com/hc/en-us/articles/115005406389-How-can-I-ask-for-an-invoice).
- Grab: [recibos por correo](https://help.grab.com/passenger/en-vn/360021981271).
- Ridery: [términos](https://ridery.app/terms&condition). Yummy: [términos](https://admin.yummyrides.com/m/terms&condition) (la página no cargó al leerla directo).

Notas:

- **Venezuela:** en buscadores aparecen documentos subidos por terceros que se presentan como facturas de Yummy Rides y de Ridery. Traen datos personales, así que no se abrieron ni se usan como prueba. [NV] cómo se entregan.
- **Recibo del conductor:** en las apps grandes no se encontró una función para que el conductor entregue el recibo desde su app; el recibo sale de la cuenta del pasajero. [INF] a partir de ausencia de documentación, no es prueba de que no exista.

### 2.2 Datos que lleva el recibo

**No se pudo ver un recibo oficial completo de ninguna empresa sin cuenta.** Lo verificable:

| Dato                                                                                              | Fuente                                                                                                                 |
| ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Origen y destino con dirección, coordenadas y hora de cada punto                                  | API de recibos de Uber for Business [DOC]                                                                              |
| Distancia y duración                                                                              | API de Uber [DOC]; ley de Michigan [DOC-B]                                                                             |
| Total cobrado, total adeudado, promoción, impuestos, moneda, movimientos del cobro                | API de Uber [DOC]                                                                                                      |
| Nombre del pasajero y número único del viaje                                                      | API de Uber [DOC]                                                                                                      |
| Desglose de lo pagado                                                                             | Ley de Michigan [DOC-B]                                                                                                |
| Mapa del recorrido                                                                                | Historial de Lyft [DOC] (no consta que vaya en el correo [NV])                                                         |
| Número del vehículo (medallón), licencia del conductor, número de viaje, fecha y hora de recogida | Reglas de taxi de Nueva York (TLC) [DOC-B]                                                                             |
| Últimos 4 dígitos de la tarjeta                                                                   | [TLC, preguntas de pasajeros](https://www.nyc.gov/site/tlc/passengers/passenger-frequently-asked-questions.page) [DOC] |
| Nombre del conductor, placa y modelo en el recibo de las apps                                     | Práctica que se da por común; **[NV] en fuente oficial**                                                               |
| Texto «esto no es una factura»                                                                    | Cabify advierte que el recibo del correo no vale como factura de empresa [DOC-B]; la frase exacta en otras apps [NV]   |

Referencia de API: [Uber, recibo de viaje](https://developer.uber.com/docs/businesses/receipts/references/api/v1/business-trips-trip_id-receipt-get). Es la interfaz para empresas, no el diseño que ve el pasajero.

### 2.3 Recibo impreso en el vehículo

**Cómo lo hacen**

- **Curb (taxis en EE. UU.):** la app del conductor se conecta por Bluetooth a taxímetro, impresora y lector de tarjetas ([Curb](https://www.gocurb.com/fleet/driver-app)) [DOC]. El manual de su tableta permite imprimir al terminar y también desde el historial [DOC-B].
- **TaxiCaller (software de flotas):** imprime en el auto con impresora Bluetooth emparejada; admite una portátil Star y genéricas ESC de 58 mm [DOC-B].
- **Nueva York:** el taxi entrega recibo; en vehículos con conductor se envía impreso o electrónico si el pasajero lo pide [DOC][DOC-B].
- **FREENOW:** recibo por correo cuando se paga en la app ([ficha de la tienda](https://apps.apple.com/gb/app/freenow/id357852748)) [DOC-B]; no se encontró impresión [NV].
- **Cabify taxi:** no se encontró documentación de impresión ni de envío por el conductor [NV].
- [INF] La impresión es cosa de taxis y flotas con equipo a bordo. No apareció en ninguna de las apps de viajes estudiadas.

**Impresoras térmicas y el iPhone**

- En iOS, el Bluetooth clásico (el perfil de puerto serie que usan muchas térmicas baratas) exige que el equipo sea **MFi**. Con **BLE** no hace falta ([External Accessory de Apple](https://developer.apple.com/documentation/externalaccessory), [preguntas y respuestas QA1657](https://developer.apple.com/library/content/qa/qa1657/_index.html)) [DOC-B].
- La Star SM-S230i declara certificación MFi [DOC-B]. Las genéricas dicen «iOS» sin aclarar MFi ni BLE; hay que probar la unidad física [NV].
- Precios de impresoras en Venezuela y EE. UU.: no investigados [NV].

**Bibliotecas para React Native / Expo** (versión, licencia y fecha según npm, consultados el 25 dic 2026)

| Biblioteca                                                                                                              | Licencia                                    | Último cambio en npm                    | Sirve para                                                                                              | ¿Nativa?            |
| ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | --------------------------------------- | ------------------------------------------------------------------------------------------------------- | ------------------- |
| [expo-print](https://docs.expo.dev/versions/latest/sdk/print/) 58.0.9                                                   | MIT                                         | dic 2026                                | Diálogo de impresión del sistema (AirPrint, Android) y **crear PDF desde HTML**. No habla ESC/POS [INF] | Módulo de Expo      |
| expo-sharing 58.0.25                                                                                                    | MIT                                         | dic 2026                                | Compartir el PDF con WhatsApp u otra app                                                                | Módulo de Expo      |
| [react-native-esc-pos-printer](https://github.com/tr3v3r/react-native-esc-pos-printer) 4.7.0                            | MIT (usa el SDK de Epson; su licencia [NV]) | dic 2026                                | **Solo Epson**                                                                                          | Sí, `expo prebuild` |
| [react-native-thermal-receipt-printer](https://github.com/HeligPfleigh/react-native-thermal-receipt-printer) 1.2.0-rc.2 | ISC                                         | dic 2023 en npm; 84 asuntos abiertos    | ESC/POS genérico                                                                                        | Sí                  |
| [react-native-bluetooth-escpos-printer](https://github.com/januslo/react-native-bluetooth-escpos-printer) 0.0.5         | MIT                                         | may 2022; 191 asuntos abiertos          | ESC/POS, sobre todo Android                                                                             | Sí                  |
| react-native-thermal-printer 2.3.6                                                                                      | MIT                                         | may 2023                                | ESC/POS genérico                                                                                        | Sí                  |
| @finan-me/react-native-thermal-printer 1.0.9                                                                            | MIT                                         | nov 2025                                | ESC/POS; pide React Native 0.76.9 o más                                                                 | Sí                  |
| react-native-ble-plx 3.5.1                                                                                              | MIT                                         | feb 2026                                | Base BLE; los comandos ESC/POS los escribiríamos nosotros                                               | Sí                  |
| [expo-sunmi-printer](https://github.com/maistechtecnologia/expo-sunmi-printer)                                          | MIT                                         | dic 2026; proyecto nuevo, sin estrellas | BLE/SUNMI, solo Android [DOC-B]                                                                         | Sí                  |

- Toda biblioteca nativa de terceros exige **compilación propia** (no corre en Expo Go) [INF]. Ninguna se probó con un teléfono ni una impresora [NV].
- Para imprimir en Android existe además el SDK abierto [ESCPOS-ThermalPrinter-Android](https://github.com/DantSu/ESCPOS-ThermalPrinter-Android) (MIT), que pediría un módulo propio.

### 2.4 Parte legal (sin opinión definitiva; lo confirma un contador o abogado)

**Venezuela**

- La norma de facturación vigente es la [Providencia SNAT/2011/00071](https://tugacetaoficial.com/leyes/providencia-snat-2011-00071-mediante-la-cual-se-establece-las-normas-generales-de-emision-de-facturas-y-otros-documentos-gaceta-39795-2011-texto/). Su artículo 3 excluye «los servicios de transporte público nacional de personas por vía terrestre» [DOC, copia en sitio de terceros].
- Existe una norma nueva, **SNAT/2026/00093** (Gaceta 43.484, 21 oct 2026), que entra en vigor a los 180 días (cerca del 19 abr 2027) y deroga las anteriores. Según una [transcripción de terceros](https://idynsoft.com/docs/fiscal/venezuela/snat-2026-00093-facturas-y-documentos-fiscales), mantiene excluido el transporte público terrestre de pasajeros y permite factura digital o máquina fiscal [DOC-3].
- **[NV] y es la pregunta clave:** si un viaje privado pedido por una app cuenta como «transporte público» para esa exclusión.
- **[NV]:** si la comisión que Divoox cobra al conductor requiere factura (es un servicio distinto del viaje) [INF: merece consulta].
- No se encontró una norma que regule el «recibo» no fiscal ni el texto que debe llevar [NV].

**Estados Unidos**

- **Michigan exige el recibo electrónico.** La ley de apps de transporte (Act 345 de 2016, [MCL 257.2135](https://www.legislature.mi.gov/documents/mcl/pdf/mcl-Act-345-of-2016.pdf)) obliga a la empresa a enviar al pasajero, en un plazo razonable tras el viaje, un recibo electrónico con origen y destino, tiempo y distancia totales y desglose de lo pagado [DOC-B]. Los registros de viaje se guardan al menos un año [DOC-B]. **Hay que leer el texto oficial antes de construir.**
- Arkansas y Oklahoma tienen reglas casi iguales ([Oklahoma 47-1017](https://law.justia.com/codes/oklahoma/2022/title-47/section-47-1017/), [Arkansas 23-13-708](https://law.justia.com/codes/arkansas/2020/title-23/subtitle-1/chapter-13/subchapter-7/section-23-13-708/)) [DOC-B]. Los demás estados [NV].
- [INF] En esos estados, «no quiero recibo» no puede significar «no se envía»; como mucho, elegir el medio. Lo decide un abogado.
- El IRS no exige un formato de registro; recibos y facturas sirven como respaldo de gastos ([IRS](https://www.irs.gov/businesses/small-businesses-self-employed/what-kind-of-records-should-i-keep)) [DOC-B]. No se encontró una factura fiscal federal [NV].

### 2.5 Correo y WhatsApp

**Correo (CAN-SPAM, EE. UU.)** ([guía de la FTC](https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business)) [DOC]

- Un mensaje que confirma o completa una operación ya aceptada es **transaccional**. No puede llevar datos de envío falsos; el resto de las obligaciones comerciales en general no le aplica.
- Si se mezcla con publicidad, mandan el asunto y el orden: si parece comercial o lo transaccional no va al principio, se vuelve **comercial** y necesita baja.
- [INF] El recibo entra en «confirmar una operación»; la guía no usa la palabra «receipt».

**WhatsApp Business**

- Categoría: **utility** (utilidad). Meta la define para mensajes que responden a una acción del usuario; si lleva publicidad, la reclasifica como marketing ([plantillas de utilidad](https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/utility-templates/utility-templates)) [DOC].
- Encabezado: admite **imagen o documento** [DOC]. El documento de plantilla solo acepta PDF ([biblioteca de plantillas](https://developers.facebook.com/documentation/business-messaging/whatsapp/templates/template-library/)) [DOC-B].
- Límites: PDF hasta 100 MB; imagen JPG o PNG hasta 5 MB ([medios](https://developers.facebook.com/docs/whatsapp/cloud-api/reference/media)) [DOC].
- **Consentimiento obligatorio:** permiso previo de la persona para recibir mensajes y respetar su baja; Meta aconseja permiso aparte por categoría ([política](https://whatsappbusiness.com/policy/)) [DOC].
- Cobro por mensaje entregado, según categoría y país del número. Venezuela cae en la región «Rest of Latin America»; EE. UU. en «North America» ([precios](https://developers.facebook.com/docs/whatsapp/pricing)) [DOC].
- Desde el **1 oct 2026** la plantilla de utilidad se cobra aunque la persona haya escrito en las últimas 24 horas [DOC].

| Destino   | Tarifa de utilidad por mensaje | Cada 1.000 recibos | Fuente                                                                                          |
| --------- | ------------------------------ | ------------------ | ----------------------------------------------------------------------------------------------- |
| Venezuela | ≈ US$ 0,0113                   | ≈ US$ 11,30        | [DOC-3] [Voltade](https://voltade.com/learn/whatsapp/whatsapp-api-pricing-changes-october-2026) |
| EE. UU.   | ≈ US$ 0,0034                   | ≈ US$ 3,40         | [DOC-3] igual                                                                                   |

**Aviso:** la cifra **no se confirmó en la tabla oficial de Meta**. Otras fuentes de terceros dan para Latinoamérica 0,0119, 0,0125 y 0,0130. Antes de fijar presupuesto, abrir la tabla oficial enlazada en la página de precios. El recargo de un proveedor intermediario no está incluido.

- [INF] Compartir el PDF desde el teléfono del cliente o del conductor (hoja de compartir) no pasa por la plataforma de empresa y no tiene ese costo. Desde el teléfono del conductor expondría el número del cliente, así que conviene que lo comparta el propio cliente.
- SMS: el costo ya lo manejamos aparte; no se investigó quién manda recibos por SMS [NV].

### 2.6 Cómo preguntan la preferencia

- **Apps de viajes (Uber, Lyft):** no preguntan. El correo sale solo y no se apaga; solo se apaga la publicidad [DOC].
- **DiDi, Bolt, Grab, Cabify:** envío automático; no se encontró interruptor [NV].
- **Square (cobro en comercios):** la primera vez pide correo o teléfono para el recibo digital y lo recuerda con la tarjeta. El correo sale solo en las siguientes compras; por teléfono hay que confirmar cada vez. Cada correo trae el enlace para apagarlo ([recibos automáticos](https://squareup.com/help/us/en/article/5212-automatic-receipts)) [DOC].

**Huella (SHA-256 del paquete REA):** `4cf107d824c7538e383749eec448d0e5dffd1781e3cec3c63442eaacd421f387`

## 3. Diagrama técnico

Flujo común del mercado, no de una empresa concreta.

```mermaid
flowchart TD
  A[Viaje terminado y cobrado] -->|DOC| B[Se arma el recibo con los datos del viaje]
  B -->|REA| C[Queda en el historial de la app]
  B -->|REA| D[Correo automático]
  C -->|REA| E[Reenviar o descargar PDF]
  C -->|DOC-B| F[Compartir]
  B -->|REA solo Uber India| G[WhatsApp]
  H[Taxi o flota con equipo] -->|DOC| I[Impresión Bluetooth a bordo]
```

## Estándar del mercado

1. **El recibo vive en el historial del viaje.** Siempre se puede volver a ver, sin depender del correo.
2. **El correo sale solo al terminar el viaje.** Uber y Lyft no dejan apagarlo; solo la publicidad se apaga.
3. **Desde el recibo se reenvía y se descarga en PDF.**
4. **Contenido mínimo:** fecha y hora, origen y destino, distancia, duración, desglose, total, forma de pago y número de viaje. En Michigan, origen y destino, tiempo, distancia y desglose son obligatorios.
5. **El recibo no es la factura fiscal.** La factura o el comprobante de impuestos se pide aparte, con los datos fiscales puestos antes del viaje (Bolt, Cabify, DiDi).
6. **WhatsApp es la excepción, no la norma** (Uber India). Si se usa: plantilla de utilidad, sin publicidad, con permiso previo.
7. **Imprimir es de taxis con equipo a bordo,** como opción del conductor y también desde su historial.
8. **La preferencia se pide una vez, se recuerda y se puede cambiar** (modelo Square; las apps de viajes ni preguntan).

## 4. Comparación con Divoox

| Punto del estándar                            | Divoox hoy                                                                                                                                                                                           | Brecha                                                                   |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Recibo en el historial del viaje              | Sí: cliente (`/datos/viajes/:id/recibo`, «Mis viajes») y conductor (`/datos/conductor/viajes/:id/recibo`), con desglose, forma de pago, distancia, tiempo, conductor y vehículo (C-VIAJES-HISTORIAL) | Ninguna en datos. Falta la presentación «bonita» con logo                |
| Correo al terminar                            | No se envía                                                                                                                                                                                          | Falta. La pieza de correo existe (`correo.ts`, cupo y reintento)         |
| Reenviar y descargar en PDF                   | No                                                                                                                                                                                                   | Falta. `pdf-lib` ya está en el servidor                                  |
| Contenido mínimo                              | Completo, salvo número de viaje visible y la leyenda «no es factura»                                                                                                                                 | Menor                                                                    |
| WhatsApp                                      | No se envía el recibo. Hay plantillas de utilidad y envío de archivos (`whatsappPlantillasAvisos.ts`, `whatsappMedia.ts`)                                                                            | Falta la plantilla del recibo, aprobada por Meta                         |
| Imprimir a bordo                              | No. La app de restaurantes ya usa `expo-print` y `expo-sharing`; Driver no                                                                                                                           | Falta en Driver                                                          |
| Preferencia que se pide una vez y se recuerda | No existe                                                                                                                                                                                            | Falta: columna de preferencia y pregunta al cierre                       |
| El conductor entrega el recibo                | No                                                                                                                                                                                                   | Falta. En el mercado solo lo hacen los taxis; aquí lo piden los clientes |

Lo que se reutiliza sin reconstruir: la función `recibo()` del historial (única fuente de los números), el correo, las plantillas de WhatsApp, `pdf-lib` y la identidad de `identidad-divoox/`.

## 5. Decisión de implementación

**Una sola pieza arma el recibo** (`reciboViaje` en el servidor) a partir de la misma función del historial. De ahí salen tres presentaciones con los mismos números: la pantalla, el PDF vertical con logo y el texto angosto para impresora térmica. Título: «Recibo de viaje». Leyenda al pie: «Este recibo no es una factura fiscal» (texto exacto por país, en el perfil del país).

**Por país (perfil del país, una sola pieza):**

- **Estados Unidos:** el correo sale solo al terminar, sin interruptor (ley de Michigan, texto oficial leído el 25 dic 2026). WhatsApp entra con el paso 2.
- **Venezuela y demás:** nada sale solo. Se pregunta.

**La pregunta al cliente**, en la pantalla de cierre del viaje, debajo de la calificación: «¿Quieres tu recibo?» con «Por correo», «Por WhatsApp» y «No, gracias», y la casilla «Recordar mi elección». La elección se guarda en su cuenta y se cambia en Cuenta. Con la elección recordada, el recibo sale solo por ese canal y la pregunta no vuelve a aparecer. El recibo siempre queda en «Mis viajes», con «Descargar PDF» y «Compartir» (hoja de compartir del teléfono: gratis para Divoox).

**Canales:**

1. Correo: transaccional, con el recibo en el cuerpo y el PDF adjunto. Respeta el cupo de correo.
2. WhatsApp desde Divoox: plantilla de utilidad con el PDF en el encabezado, solo cuando el cliente lo pidió. Con tope diario por país en Configuración.
3. Compartir desde el teléfono (cliente o conductor): sin costo.

**El conductor (Driver)**, al cerrar el viaje y desde su historial, botón «Entregar recibo»:

- **Código QR en pantalla:** el pasajero lo escanea y ve su recibo en una página pública de Divoox con enlace firmado que vence. Sin costo y sin aparato.
- **Enviar al cliente:** el servidor lo manda por el canal que el cliente tenga; el conductor nunca ve el correo ni el celular del cliente.
- **Imprimir:** interruptor «Tengo impresora» en la cuenta del conductor (apagado para todos, se enciende el que la tenga). Primero Android con impresora térmica Bluetooth de 58 mm; iPhone solo con impresoras BLE, después de probar el aparato concreto. Exige biblioteca nativa: va en una compilación de Driver.

**Orden de construcción (una función, tres pasos internos):**

1. Pieza única, PDF, pantalla nueva, descargar y compartir, pregunta con preferencia, correo, QR del conductor. Cliente, Driver, servidor, Docs y web.
2. Plantilla de WhatsApp (depende de la aprobación de Meta) con su tope.
3. Impresora térmica en Driver (depende de tener un aparato para probar).

**Lo que se descarta:** mandar correo o WhatsApp a quien no lo pidió (fuera de EE. UU.); llamar «factura», «nota de entrega» o «ticket fiscal» al documento; que el conductor escriba a mano el contacto del cliente.

**Candado previsto:** C-RECIBO-UNA-SOLA-PIEZA (los tres formatos y el historial dan el mismo total) y C-RECIBO-SOLO-SI-LO-PIDE (fuera de EE. UU. nada sale sin elección guardada).

## 6. Pruebas de aceptación sugeridas por el estándar

Cada una primero en rojo. Se ajustan cuando esté la decisión.

1. Un viaje terminado y cobrado muestra su recibo en el historial del cliente, con el mismo total que se cobró.
2. El recibo de un viaje de otra persona no se puede abrir ni descargar.
3. Reintentar el cierre del viaje no envía el recibo dos veces.
4. El PDF tiene logo, una sola columna vertical y la leyenda de que no es factura fiscal, en el idioma y la moneda del país.
5. Con WhatsApp sin permiso dado, no sale ningún mensaje.
6. La preferencia elegida se recuerda en el siguiente viaje y se puede cambiar desde el perfil.
7. En un estado que exige recibo electrónico, ninguna preferencia lo deja sin enviar.
8. Si la impresora no está o falla, el viaje se cierra igual y se ofrece reintentar.

## Pendiente de verificar antes de construir

- [ ] Abogado o contador (👤): si el viaje por app cuenta como «transporte público» en Venezuela, y si la comisión al conductor lleva factura.
- [x] Leer el texto oficial de MCL 257.2135 (Michigan). Leído el 25 dic 2026 en legislature.mi.gov [DOC]: la empresa debe transmitir un recibo electrónico en un tiempo razonable, con origen y destino, tiempo total y distancia, y el desglose del total. No fija el medio ni habla de renuncia del pasajero. Por eso el perfil de Estados Unidos lleva `reciboPorCorreoSiempre`. Falta revisar cada estado nuevo antes de abrirlo.
- [ ] Confirmar las tarifas de WhatsApp en la tabla oficial de Meta.
- [ ] Probar una impresora de 58 mm concreta con un iPhone y un Android.

## 7. Lo construido en el paso 1 (25 dic 2026, rama `fase-recibo-viaje-25dic`)

Candado: `docs/candados/C-RECIBO-VIAJE.md`. Pieza única del recibo, PDF vertical con logo, página pública con enlace secreto, pregunta al terminar con preferencia recordada, correo solo si lo pide (siempre en Estados Unidos), «Descargar PDF», «Compartir» y «Enviar a mi correo» en Mis viajes, y «Entregar recibo» con código QR en Driver. Decisiones tomadas al construir:

- El correo no lleva adjunto: lleva el detalle en tabla y un botón al enlace, donde está el PDF. Es lo que hacen Uber y Lyft [OBS] y evita correos pesados.
- En el paso 1 la pregunta ofrece «Por correo» y «No, gracias». WhatsApp aparece cuando la plantilla esté aprobada (paso 2); mientras tanto «Compartir» abre la hoja del teléfono, que incluye WhatsApp, sin costo.
- El conductor solo obtiene el enlace del recibo (QR o compartir). El «enviar desde Divoox» del conductor se dejó fuera: el pasajero ya lo tiene en su app y en su correo.
