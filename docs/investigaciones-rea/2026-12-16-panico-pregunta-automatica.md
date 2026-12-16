# Pánico con pregunta automática y caso en el panel (16 dic 2026)

Orden de Richard por Gerencia (16 dic 2026): «la gente toca los botones de pánico y uno no sabe qué
preguntar… debería haber un sistema automático que pregunte si lo tocó por accidente o en verdad tiene
un problema… una ventana desplegable donde uno haga la pregunta y un chat abajo».

Países: todos. Servicios: viajes de Moto y Carro (pasajero, conductor y el enlace de quien viaja para
otra persona).

## Evidencia

Paquete REA: `docs/investigaciones-rea/evidencia-rea-2026-12-16-panico-pregunta.json`
(sha256 `7d956ee2eae545bb762d8b5b8de23b317a0559f26c98be7906c3983d444c46f9`), dos escenarios de
navegador como visitante, sin cuenta y sin tocar nada privado:

1. uber.com/us/en/ride/safety, web.didiglobal.com/mx/seguridad, cabify.com/es/seguridad.
2. web.didiglobal.com/mx/seguridad/pasajeros, cabify.com/es/pasajeros/seguridad, uber.com/us/en/safety/ridecheck.

| Hallazgo                                                                                                                                                           | Fuente                                                     | Etiqueta |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------- | -------- |
| Cabify vigila el viaje y, ante una parada o desvío raro, le escribe a la persona para preguntarle si está bien.                                                    | cabify.com/es/pasajeros/seguridad                          | [REA]    |
| DiDi: un botón de seguridad que junta «contactar con nosotros», «llamar a emergencias» y «compartir el viaje»; el botón de emergencias lleva directo a la policía. | web.didiglobal.com/mx/seguridad/pasajeros                  | [REA]    |
| Uber: botón de emergencia dentro del «Safety Toolkit» que llama a emergencias y muestra la ubicación y los datos del viaje para dictarlos.                         | uber.com/us/en/ride/safety                                 | [REA]    |
| Uber RideCheck: con sensores y GPS detecta un desvío o un posible choque y le pregunta a la persona si todo está bien, con opciones para responder.                | uber.com/us/en/ride/safety                                 | [REA]    |
| Uber: si soporte no logra comunicarse con la persona en un incidente serio, se comunica con su contacto de emergencia.                                             | uber.com/us/en/ride/safety                                 | [REA]    |
| El equipo de seguridad atiende como un caso con chat y llamada, con cierre por categorías.                                                                         | Inferido de las páginas de soporte; no se ve desde afuera. | [INF]    |
| El tiempo exacto que esperan antes de escalar.                                                                                                                     | No publicado.                                              | [NV]     |

## Comparación con Divoox (antes)

- El pánico del viaje ya llamaba primero al número de emergencias del país y avisaba al equipo (correo, SMS y aviso a la persona responsable de la zona).
- Nadie le preguntaba nada a la persona: el equipo no sabía si fue sin querer.
- En el panel, cada emergencia era una casilla vacía «Qué se hizo» y el botón «Marcar atendida». Sin mapa, sin chat, sin preguntas listas.
- Dos toques del mismo viaje salían como dos emergencias, y mandaban dos veces los SMS (Alfredo García, 15 dic).
- El Gerente de Zona no veía los pánicos de su ciudad en su panel.

## Decisión

1. **Pregunta automática al instante**: al tocar pánico, la app (y la página del enlace compartido) muestra «Recibimos tu alerta. ¿Estás bien?» con «Fue sin querer, estoy bien» y «Necesito ayuda». La llamada a emergencias sale igual primero (como Uber y DiDi).
2. **Escalada a los 2 minutos sin respuesta** (o al instante con «Necesito ayuda»): el caso pasa a rojo, SMS al equipo «Llamar ya», y la pregunta le llega a la persona por su canal oficial (WhatsApp, aviso al celular o correo, la vía del equipo de soporte). La escalada la disparan la propia app de la persona (su reloj de 2 minutos) o la lectura que el panel ya hacía de los pánicos sin atender: no se agrega ninguna consulta por minuto.
3. **«Fue sin querer» no cierra solo**: lo marca en verde y el equipo lo cierra con un clic.
4. **Caso en el panel**: respuesta arriba, mapa con el punto del pánico, el conductor en vivo, el origen y el destino; «Llamar»; chat por el canal oficial con preguntas listas; cierre con opciones (nota opcional salvo «Otro»).
5. **Duplicados**: dos toques del mismo viaje en menos de 5 minutos son un caso «tocó 2 veces», sin repetir SMS.
6. **Gerente de Zona**: permiso nuevo «Atender los pánicos de su ciudad» (`panico.zona`), nace apagado, con la misma tarjeta recortada a su ciudad.

## Pruebas de aceptación

- Dos toques en menos de 5 minutos: una sola fila, `toques = 2`, un solo SMS al equipo.
- «Fue sin querer»: verde, sigue abierta; se cierra con «Fue sin querer (confirmado por la persona)».
- «Necesito ayuda» o 2 minutos sin respuesta: `escalada_en` una sola vez, un solo SMS «Llamar ya».
- «Otro» sin nota: rechazado. Las demás opciones cierran sin nota.
- El Gerente sin `panico.zona` no ve nada; con él, solo los de su ciudad.
