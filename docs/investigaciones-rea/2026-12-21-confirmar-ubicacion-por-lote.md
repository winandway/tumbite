# Ficha: confirmar o precisar dónde se recibe un paquete, con miles de envíos por lote (Divoox Flex)

Fecha: 21 dic 2026 · Puesto: investigador · Países: todos (decisión separada para Venezuela y EE. UU.)
Caso: una importadora carga miles de envíos desde China; el destinatario debe confirmar o precisar su ubicación.

## 1. Referencia y método

REA corrido de verdad (captura de navegador, como visitante, sin sesión, sin cuentas, sin saltar nada) sobre páginas públicas. Paquete: `docs/investigaciones-rea/evidencia-rea-2026-12-21-confirmar-ubicacion.json` (5 registros, 647.629 bytes).

SHA-256 del paquete: `1f2c170dfe6c6a1b36dc76893ef1a02aae91d5f7fdb89383322f61a9aeff2baf`

| Referencia                                                            | Página pública                                                                                                              | Evidence ID REA                                                       |
| --------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| DHL, On Demand Delivery (ODD)                                         | dhl.com/discover/en-sg/ship-with-dhl/services/on-demand-delivery (redirige a .../start-shipping/on-demand-delivery-options) | `ev_587bf8fba509d74c62f73dcfdf105e18637bda4aea7d16549c52dbdacb9a32de` |
| DHL, «Missed your delivery» (tarjeta con QR)                          | dhl.com/discover/en-sg/ship-with-dhl/start-shipping/missed-dhl-delivery                                                     | `ev_72f5773abfca188cf88cf5497fdacb1e6e560685a5449af9235b7de70e52b67a` |
| Amazon Shipping, experiencia del cliente                              | shipping.amazon.com/resources/getting-started-guide/customer-experience-tools-and-support                                   | `ev_39f044f5fec6c63a00ea71b03e9e8ab9c74526907ab3b651cc959a33c9c116df` |
| Mercado Libre, estados del envío (docs para vendedores)               | developers.mercadolibre.com.ar/estados-de-ordenes-me1                                                                       | `ev_907ce228218ad8b86b41f74654f6c93fbb4a81b546752086f856d7e51faf4904` |
| Urbano Envíos (Perú, Ecuador, El Salvador), caso en WhatsApp Business | whatsappbusiness.com/es-la/resources/success-stories/urbano-envios/                                                         | `ev_34221297c212305b19a4fa049adfc5bf44fa14b59d9889134a362e0b79e6c195` |

Límites: texto de accesibilidad de la página, sin capturar tráfico. El caso de Urbano es una página de Meta con cifras que da la propia empresa: pesan como dato de marketing, no como medición independiente. DHL se leyó en su sitio de Singapur; otros países pueden variar. El primer intento con navegador sin ventana fue rechazado por DHL y Amazon (fallo de navegación); con ventana normal cargó. No se usó ningún truco anti-robot.

## 2. Respuestas, con etiqueta

### 1. ¿Cuándo sale el aviso?

- DHL: sale «cuando el servicio queda disponible en el proceso de envío», no al crear la guía ni el día de entrega. [REA ev_587b…]
- DHL: si no estuvo, el mensajero deja una tarjeta «Not Home» con un código QR que lleva al mismo sitio para reprogramar o elegir retiro. [REA ev_72f5…]
- Amazon Shipping: avisos de despacho y de entrega, no de confirmación de ubicación. Las instrucciones de entrega las escribe el cliente en la página de seguimiento. [REA ev_39f0…]
- Urbano: un mensaje de WhatsApp pide confirmar o actualizar la dirección «en un plazo de dos días antes de la entrega». [REA ev_3422…]
- Mercado Libre: lo publicado son avisos de la transportadora al vendedor (en la puerta, comprador ausente, domicilio incorrecto). No se encontró aviso previo al comprador para confirmar. [REA ev_907c…] / [NV] el flujo del comprador.
- Momento exacto de DHL dentro de la cadena (¿al llegar al país, al centro?): [NV] la página no lo dice.
- [INF] El patrón del mercado: el aviso sale cuando la entrega ya es cercana y la dirección importa (centro de destino o 1 a 3 días antes), no al crear la guía, porque para entonces el paquete lleva semanas de camino.

### 2. ¿Por qué canal y cuántas veces?

- DHL: SMS y correo, ambos con un enlace; al elegir, confirman la solicitud por SMS y/o correo. También la app DHL Express Mobile y el sitio web. [REA ev_587b…]
- Amazon: SMS y correo, configurados por el vendedor en su cuenta (Shipper Central). [REA ev_39f0…]
- Urbano: empezó con SMS de una sola vía; los clientes no podían responder y el límite de caracteres estorbaba. Pasó a WhatsApp, solo a quien aceptó recibirlo. Cifras de la empresa: 60 % de mensajes leídos, 100 % de éxito al primer intento entre quienes confirman. [REA ev_3422…] (cifras: [OBS] de marketing propio)
- Cuántos recordatorios: [NV] ninguna fuente lo publica.
- DHL advierte que no usa mensajes de voz automáticos: aviso antifraude. [REA ev_587b…]

### 3. ¿Qué puede hacer el destinatario?

DHL, la oferta más completa [REA ev_587b…]:

- Retiro en punto de servicio, centro o casillero, con mapa para elegir.
- Dejar en lugar seguro dentro de su dirección (sin firma); requiere llamar al servicio al cliente.
- Cambiar la fecha, dentro de 7 días tras la fecha más temprana.
- Dirección alterna, dentro del mismo país.
- Dejar con vecino, conserje o guardia: hasta 2 vecinos con nombre y dirección; requiere llamada.
- Retener hasta 30 días sin cargo de almacenaje.
- Máximo 3 solicitudes por envío; si manda dos, vale la última. Si el mensaje no es claro, operaciones lo contacta.
- Algunas opciones pueden no estar según el remitente o por operación.

Amazon: texto libre, códigos de acceso y lugar preferido (puerta trasera, porche, portón lateral), foto como prueba al entregar. [REA ev_39f0…]
Urbano: confirmar o responder con la dirección nueva; recordatorio de documentos a tener a mano. Cerca del 40 % de quienes respondieron tuvo que corregir la dirección (dato de la empresa). [REA ev_3422…]
Marcar un punto en el mapa para dar la ubicación: ninguna de las páginas lo muestra. DHL usa el mapa solo para elegir un punto de retiro. [REA, ausencia observada]; [NV] si lo hay dentro de las apps.

### 4. ¿Lo enciende el remitente? ¿Hay ajuste por empresa?

- DHL: es por cuenta. El remitente pide a su gerente de cuenta que sus destinatarios tengan ODD y «ellos incorporan su cuenta». Para el destinatario es gratis. Además hay un registro de «Registered Receiver» para fijar preferencias para todos sus envíos futuros. [REA ev_587b…]
- Amazon: el remitente activa las notificaciones en su cuenta. [REA ev_39f0…]
- Urbano: por cliente corporativo (bancos); el destinatario debe aceptar el canal. [REA ev_3422…]
- [INF] Conclusión: en los tres es un ajuste por empresa remitente, no siempre automático, y el destinatario puede dar permiso por canal.

### 5. ¿Qué pasa si no confirma?

- DHL: se entrega en la fecha por defecto y dirección original; la firma es obligatoria salvo que haya elegido «sin firma». Si no estuvo, tarjeta con QR. Si no recibió el mensaje, puede entrar a ondemand.dhl.com con el país y el número de guía de 10 dígitos, o escribir al chat. [REA ev_587b…, ev_72f5…]
- Amazon: si no hay lugar seguro, el centro reintenta; la búsqueda pública habla de tres días seguidos. [DOC, resultado de búsqueda, no verificado con REA]
- Mercado Libre: si la transportadora no encuentra el domicilio y se agotan los intentos, se reembolsa al comprador y el vendedor gestiona la devolución. Estados publicados: domicilio incorrecto, comprador ausente, zona peligrosa, máximo de intentos. [REA ev_907c…]
- Urbano: sin confirmación se va a la dirección registrada; antes, la mitad de las entregas fallidas eran por direcciones inexactas. [REA ev_3422…]
- [INF] Ninguno retiene el paquete por falta de confirmación: se entrega con la dirección escrita y la falta de respuesta solo cuesta intentos fallidos.

### Latinoamérica: MRW y Zoom (Venezuela)

No se halló página pública de MRW ni de Zoom que describa un aviso para confirmar ubicación. Lo publicado de MRW Venezuela es solo «notificaciones en tiempo real» en su app. [NV] Se sustituye con el caso de Urbano (Ecuador y Perú), del mismo tipo de mercado. Mercado Libre: [NV] ninguna página pública del comprador sobre confirmar ubicación.

## 3. Diagrama (patrón observado)

```
Guía creada ──(sin aviso)──▶ en tránsito ──▶ llega al país/centro destino
      │                                              │
      │                                  AVISO 1 (enlace, SMS/correo/WhatsApp)
      │                                              ▼
      │                         Destinatario abre enlace, sin entrar a cuenta
      │                    ┌─ confirma ─ precisa dirección ─ cambia fecha ─ retiro ─┐
      │                    └──────────────── Confirmación al destinatario ──────────┘
      ▼
Día de entrega ──▶ entrega con lo último que haya (o dirección escrita)
      └─ no estuvo ──▶ tarjeta con QR al mismo enlace / reintento / devolución
```

## 4. Comparación con lo nuestro

Divoox Flex ya tiene la entrega con ruta, prueba de entrega, y los avisos por la app, WhatsApp con permiso, SMS con tope diario por país y correo (según el encargo). Por revisar en código por quien construya: si ya existe un enlace público por envío, qué guarda hoy del destinatario y si el ajuste por empresa existe. No se leyó código en esta ficha.
Brechas frente al mercado: (a) enlace sin cuenta para confirmar y precisar; (b) ajuste por empresa remitente; (c) mensaje al destinatario con respuesta, como Urbano, no de una sola vía; (d) segundo punto de contacto (tarjeta con QR) cuando no estuvo.

## 5. Decisión para Divoox Flex

Copiar:

1. Cuándo: un solo aviso principal cuando el paquete llega al centro del país destino (o 2 días antes de la entrega, lo que ocurra después); nunca al crear la guía de un lote de China. Un recordatorio si no abrió el enlace a las 24 h, y uno final el día antes. Máximo 3 mensajes por envío ([INF], fuentes no dan número).
2. Canal: primero notificación de la app si el destinatario la tiene; si no, WhatsApp solo con permiso (el que mejor leyó en LatAm según Urbano); SMS como respaldo con el tope diario por país; correo siempre en paralelo como constancia con el mismo enlace. Nunca pasar el tope de SMS: lo que sobre queda en cola para el día siguiente.
3. Enlace sin cuenta, por envío, con: confirmar dirección escrita, marcar el punto en el mapa, referencias y portón, horario, quién recibe (vecino o guardia con nombre), y retiro en punto si existe. Responder desde el mismo enlace; mostrar confirmación al terminar. Límite de 3 cambios por envío; vale el último.
4. Ajuste por empresa en Flex, con las tres opciones: apagado, solo avisar, o exigir confirmar. Venezuela: encendido por defecto y «exigir» (la ubicación confirmada es obligatoria), el envío no sale a ruta sin punto confirmado, y se llama al destinatario si no responde. EE. UU.: apagado por defecto; la empresa lo enciende si quiere, y sin respuesta se entrega con la dirección escrita.
5. Si no confirma: Venezuela, retener en el centro y reintentar el contacto; EE. UU., entregar con la dirección escrita. Dejar la tarjeta con QR al mismo enlace cuando no se encuentre a nadie.

Antes de construir queda una pregunta: la cifra de recordatorios y la regla de retener en Venezuela son [INF]; no salen de una fuente.

## 6. Pruebas de aceptación

1. Un lote de 5.000 envíos de una empresa con el ajuste apagado: cero avisos; encendido: un aviso por destinatario, con el momento elegido.
2. El enlace abre sin cuenta, muestra el mapa, guarda punto y referencias, y la ruta usa el punto confirmado.
3. Sin respuesta en 24 h, sale el recordatorio; nunca más de 3 en total por envío.
4. El SMS jamás supera el tope diario por país; el sobrante queda en cola y no se pierde.
5. Venezuela con «exigir»: el envío sin punto confirmado no entra a ruta y queda visible en el panel con el motivo. EE. UU.: el envío sin respuesta sale con la dirección escrita.
6. Cada cambio se registra con fecha y canal; el último gana.
