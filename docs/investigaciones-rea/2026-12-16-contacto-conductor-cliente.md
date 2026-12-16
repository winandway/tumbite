# Contacto conductor ↔ cliente: chat y llamada (16 dic 2026)

Encargo de Richard por Gerencia: dos conductores reportaron que no pudieron comunicarse con el cliente. «Yo recuerdo que eso tenía chat y tenía llamada… ¿qué pasó?». Etiquetas: [REA]/[OBS]/[DOC]/[INF]/[NV]. Lo propio se comprobó en el código (archivo y línea), en git y con consultas SELECT a producción (solo lectura).

## 1. Qué hay hoy en nuestras apps (código de origin/main b1c9d96d94)

| Servicio                                                                                                                              | Chat                                              | Llamar                                                                   | Qué hace la llamada                                                                                                                                                                                                        |
| ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Moto y Carro (Driver `apps/repartidor/src/viajes/ViajeActivo.tsx:980-993`; Divoox `apps/cliente/src/viajes/ViajeEnCurso.tsx:672-680`) | Sí, en `asignado`, `conductor_llego` y `en_curso` | Solo si `llamada_oculta` (`ViajeActivo.tsx:949`, `ViajeEnCurso.tsx:682`) | Número oculto por Twilio. `llamadaOcultaDisponible` (`apps/servidor/src/rutas/llamadaViaje.ts:21-29`): Twilio configurado + país en `PAISES_LLAMADA_OCULTA = {'US'}` + estado activo. **En Venezuela el botón no existe.** |
| Envíos A→B (`envio_paquete`, misma pantalla de viaje)                                                                                 | Igual que Moto                                    | Igual: solo EE. UU.                                                      | Igual                                                                                                                                                                                                                      |
| Comida (Driver `Inicio.tsx:3886-3905` y `4612-4626`; Divoox `app/order/[id].tsx:1563-1583`)                                           | Sí (`ChatPedido`)                                 | Visible en todos los países en `aceptado/listo/en_camino`                | `POST /datos/pedidos/:id/llamar` (`rutas/operacion.ts:5114`): número oculto por Twilio **sin mirar el país** → en Venezuela intentaba llamada internacional. Arreglado hoy (C-LLAMADA-SOLO-DONDE-HAY-VOZ).                 |
| Flex (`apps/repartidor/src/flex/MiRuta.tsx:2409-2413`)                                                                                | No                                                | Sí, si la parada trae `destinatarioTelefono`                             | Marca directo (`tel:`), número real                                                                                                                                                                                        |

Lo que esconde o limita:

- **País** (lo principal): llamada de viajes solo EE. UU. (`llamadaViaje.ts:21`).
- **El chat tapa teléfonos, enlaces y correos** desde el 14 nov 2026 (commit 7f485049a3, `sinContacto` en `apps/servidor/src/rutas/viajesHistorial.ts:42-53`, usado en `chatViaje.ts:203`). Un mensaje que es solo un número se rechaza con 422 «Escribe un mensaje» (no queda registrado: cuántas veces pasó, [NV]). Con número dentro de una frase, se guarda como «[…]»: 6 mensajes en 15 días.
- **Fin del viaje**: el chat se cierra al terminar (`chatViaje.ts:151`).
- Bloqueo entre usuarios (C-MODERACION): quien bloqueó no ve ni recibe aviso.
- No dependen de versión de Driver, ciudad, bandera, interruptor de Configuración ni del modelo de Gerente de Zona (búsqueda en el código: ninguna condición de esas en las piezas citadas).
- Texto muerto: «Llamar a quien pidió» (`apps/repartidor/src/viajes/tercero.ts:23,43`, commit ae144fd763 del 6 dic) está escrito pero ningún botón lo usa.

## 2. Qué cambió en git

- **Nada se quitó ni se escondió.** `git log -S'tel:'` y `-S'llamar'` sobre las pantallas de viaje: la llamada a pasajero en Moto/Carro **nunca existió en Venezuela**. Apareció el 9 dic 2026 (007ff3457e, C-MOVER-RECOGIDA) y solo para EE. UU. La «llamada» que se recuerda es probablemente la de comida (F9, 18 oct 2026) o la de Flex, o llamadas por fuera de la app [INF].
- El WhatsApp a «Cuenta» (14d5ab482b, 181fe3bba7; Driver 0.1.116) no tocó chat ni llamadas (sus diffs no tocan `ChatPedido`, `TarjetaChatViaje`, `tel:` ni `llamar`).
- La pregunta corta (C-PREGUNTA-CORTA, 0899e0d00a y siguientes, 16 dic) incluye el último id de `mensajes_viaje` en su huella (`apps/servidor/src/preguntaCorta.ts:149,188`): un mensaje nuevo sí cuenta como «algo nuevo». Además la flota (0.1.96 a 0.1.103) no la usa.

## 3. Producción (SELECT, 16 dic 2026)

- Chat de viajes **funciona**: mensajes por día del 7 al 16 dic: 36, 76, 92, 91, 107, 85, 11, 67, 65, 42 (hoy hasta las 15:50). En 7 días escribieron conductores de 0.1.96 (12), 0.1.100 (2), 0.1.101 (1), 0.1.103 (16), 0.1.115 (14) y 0.1.116 (1): **funciona en todas las versiones de la flota**.
- Comida: 0 pedidos en 15 días; `mensajes_pedido` vacío. Todo el movimiento es Moto/Carro en Venezuela (210 operaciones con conductor en 30 días; 4 en EE. UU.; 2 envíos).
- Llamadas: `llamadas` y `llamadas_viaje` **vacías desde siempre**: nadie ha llamado por la app nunca.
- Clientes sin celular: **0** en los viajes de Venezuela de 15 días.
- **El hueco real — el cliente no se entera:** de 90 clientes con viaje en 7 días, **36 (40 %) no tienen ningún canal de aviso** (ni token de la app Divoox ni aviso web; `dispositivos` y `suscripciones_web`). El servidor no tiene respaldo por SMS para el chat (`notificar` en `apps/servidor/src/notificaciones.ts:425-451` solo manda al celular, al navegador y a la campana).
- En 7 días hubo 78 viajes donde el conductor escribió; en 29 el cliente **nunca respondió**: 15 terminaron cancelados, 8 en «no se presentó» y 6 terminados. En 13 de esos 23 cancelados o no presentados el cliente no tenía cómo recibir el aviso.

Conclusión: no hubo avería. El conductor solo tiene el chat, el chat no deja pasar el número y a 4 de cada 10 clientes el mensaje no les suena en el teléfono.

## 4. Cómo lo hacen los grandes (fuentes públicas, consultadas el 16 dic 2026)

- **Uber**: puente con número anónimo local que cambia [DOC] (help.uber.com, artículo «anonymous number»). Llamada gratis por internet de app a app («Free call»), con permiso de micrófono, no para todos [DOC]; lanzada en 2018 [OBS] (Engadget, 19 oct 2018) y en Bangladesh 2019 donde se elige entre llamada normal y gratis [OBS] (uber.com/bd newsroom). Kenia: puente con números fijos locales [DOC] (uber.com/en-KE/blog/phone-anonymisation). Proveedor: Infobip en Emiratos (2019) [DOC]; resto [NV]. Si no hay datos, ¿cae a llamada normal sola? [NV]; la elección es manual [OBS]. Chat desde 2017 [OBS] (Fortune).
- **DoorDash**: números enmascarados de Twilio para clientes y Dashers [DOC] (customers.twilio.com/doordash). Vigencia del número: desde que la tienda acepta hasta 30 min después [DOC] (developer.doordash.com). Cliente que no contesta: llamar y escribir, temporizador en la app, al vencer «dejar el pedido» con foto [DOC] (help.doordash.com, «customer is unavailable»). VoIP: [NV].
- **inDrive**: llamada y mensajes dentro de la app con el número oculto, por internet (VoIP) y por línea (GSM) [DOC] (indrive.com/en-br/safety/passengers). Proveedor [NV].
- **DiDi**: números anonimizados en Australia [DOC] (web.didiglobal.com/au/safety). VoIP y otros países [NV].
- **Rappi**: el canal es el chat; no se da el número [OBS] (guía de terceros). Llamada enmascarada o VoIP oficial: [NV].
- **Venezuela (Ridery, Yummy, Rappi)**: cómo contactan [NV]; no se halló documentación pública.
- Patrón: los grandes usan **las tres cosas** — chat, puente con número oculto y, donde la llamada normal es cara o mala, llamada por internet de app a app.

## 5. Precios [DOC] (páginas de precios, 16 dic 2026) y cuentas [INF]

- Twilio voz: minuto a celular de Venezuela 0,1739 USD; a EE. UU. 0,0140 USD; número de EE. UU. 1,15 USD/mes. Un puente cobra **las dos piernas**. Número local +58: exige identidad y dirección local (guía regulatoria de Twilio para Venezuela) [DOC]; precio y existencias [NV]. Twilio Proxy: cerrado a clientes nuevos; el patrón recomendado es armar el puente con Programmable Voice (como ya lo tenemos) [DOC].
- App a app: Twilio Voice SDK 0,004 USD/min por cada lado; LiveKit Cloud 5.000 min gratis al mes; Daily 0,00099 USD/min de audio con 10.000 min gratis; Agora 0,59 USD por 1.000 min con 10.000 gratis; Cloudflare Realtime 0,05 USD/GB con 1.000 GB gratis al mes.
- Datos de una llamada por internet: Opus de voz 16–24 kbps [DOC] (RFC 7587) ≈ 0,2–0,3 MB por minuto con cabeceras [INF]. Una llamada de 2 minutos gasta menos que una foto.
- Ya tenemos: Twilio con número gratuito de EE. UU. (claves en producción, nombres `TWILIO_*` en `apps/servidor/src/env.ts:132-155`) y SMS Masivo para +58 (`SMSMASIVO_*`, tope 150 al día). Ningún proveedor de voz para Venezuela ni de llamada por internet.

Costo al mes con el volumen de hoy (≈ 210 viajes al mes en Venezuela), suponiendo una llamada de 1,5 min por viaje [INF]:

- Puente telefónico en Venezuela con Twilio: 210 × 1,5 × 2 piernas × 0,1739 ≈ **110 USD/mes**, más el número local (requisitos [NV]). Escala lineal: con 3.000 viajes, ≈ 1.565 USD/mes.
- Llamada por internet: con LiveKit o Daily, **0 USD** mientras se esté bajo sus minutos gratis (5.000 a 10.000 min/mes, unos 3.300 a 6.600 viajes con llamada); con Twilio Voice SDK ≈ 2,5 USD/mes.
- EE. UU.: el puente ya hecho cuesta centavos (4 viajes al mes).

## 6. Recomendación (para que decida Richard; nada de esto se construyó)

1. **Primero, sin proveedor nuevo y lo que más ayuda hoy:** cuando el conductor escribe y el cliente no tiene canal de aviso, mandar un SMS corto por SMS Masivo («Tu conductor de Divoox te escribió, abre la app»), con tope por viaje. Y al tocar «Llegué», si el cliente no tiene aviso, el mismo SMS. Ataca el 40 % que hoy no se entera. Costo: el SMS de SMS Masivo (precio por SMS [NV]) dentro del tope de 150 al día.
2. **Venezuela: llamada por internet de app a app** (como «Free call» de Uber e inDrive), con el número oculto por diseño y sin costo de minuto internacional. Proveedor recomendado por costo: LiveKit Cloud o Daily (gratis al volumen de hoy). Necesita app nueva en Driver y en Divoox (micrófono, sonar aunque la app esté cerrada) y pasa por las tiendas. No conviene el puente telefónico en Venezuela: ≈ 0,35 USD por minuto de conversación y número local con requisitos.
3. **Estados Unidos:** seguir con el puente de Twilio que ya existe (C-MOVER-RECOGIDA) y sumar la llamada por internet cuando esté la de Venezuela (misma pieza).
4. **Chat:** mensajes rápidos («Ya llegué», «Estoy en la entrada», «Voy en 2 minutos») y que el conductor vea «el cliente no tiene avisos activos» para saber que debe esperar o llamar a soporte.
5. **Limpiar:** el texto «Llamar a quien pidió» sin botón (`tercero.ts`), y en la próxima compilación esconder «Llamar» de comida donde el servidor no la permite.

Lo que es de Richard: elegir proveedor (cuenta a su nombre o de Windoce/Divoox), poner la tarjeta y aceptar sus términos; el sí para gastar SMS en el respaldo del chat.
