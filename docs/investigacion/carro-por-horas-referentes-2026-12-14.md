# Carro con conductor por horas: cómo lo hacen los grandes

Fecha: 14 de diciembre de 2026. Autor: diseñador de producto de Divoox.
Para qué: decidir dónde va la opción «Carro por horas» en la app de clientes y qué reglas lleva.
Lo que no se pudo confirmar en una fuente pública va marcado como **no confirmado**.

## Resumen en cinco líneas

1. Uber, Bolt y Cabify lo tienen. Lyft y DiDi no tienen una opción por horas para pasajeros que aparezca en fuentes públicas (**no confirmado** que no exista en algún país).
2. Todos cobran un **paquete cerrado de horas** elegido antes de pedir. Si terminas antes, pagas las horas pedidas (Cabify lo dice por escrito; Uber y Bolt cobran el paquete).
3. **Mínimo de 1 hora** en Uber (India, Hong Kong) y en Bolt. Cabify Bogotá vende paquetes de 2 y 4 horas.
4. **Paradas ilimitadas** sin costo extra en los tres. El conductor espera dentro del carro.
5. El tiempo extra se resuelve de tres formas: Uber cobra por minuto extra; Cabify cobra por minuto si el conductor acepta; Bolt corta el servicio al acabarse el tiempo y hay que pedir otro.

## Uber

| Tema                     | Qué hace                                                                                                                                                                                                                                          | Fuente                                |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| Dónde está               | En India se elige «Hourly Rentals» al armar el viaje y se confirma con «Confirm Hourly Rentals». En EE. UU. se pide «como cualquier viaje»; la ubicación exacta del botón (tarjeta en Servicios o fila entre los vehículos) es **no confirmado**. | Uber India; Uber EE. UU.              |
| Cómo se eligen las horas | Paquetes por hora entera: de 1 a 12 horas en India, de 1 a 10 en Hong Kong, hasta 7 u 8 en EE. UU. según la fuente.                                                                                                                               | Uber India; Uber Hong Kong; ride.guru |
| Precio                   | Tarifa fija por hora. EE. UU.: 50 USD por hora, el conductor se queda 36.                                                                                                                                                                         | Uber EE. UU.; ride.guru               |
| Kilómetros               | Incluye una cantidad por hora (Hong Kong: 15 km la primera hora, 120 km en 10 horas; EE. UU.: 25 a 40 millas por hora según la ciudad). Lo que pase se cobra por kilómetro o milla.                                                               | Uber Hong Kong; ride.guru             |
| Tiempo extra             | Hong Kong: se cobra cada minuto pasado de la hora reservada, automático al final. No se describe un botón para extender (**no confirmado**).                                                                                                      | Uber Hong Kong                        |
| Paradas                  | Se agregan o quitan durante el viaje; hasta 10 paradas en Hong Kong.                                                                                                                                                                              | Uber India; Uber Hong Kong            |
| Pago por adelantado      | La tarifa del paquete se conoce antes de pedir. Si se retiene el monto en la tarjeta al pedir es **no confirmado**.                                                                                                                               | Uber Hong Kong                        |
| Espera al recoger        | El conductor espera hasta 15 minutos; si el cliente sigue dentro del tiempo pagado, el tiempo corre igual.                                                                                                                                        | Uber Hong Kong                        |
| Restricciones            | EE. UU.: no va a aeropuertos y el área de servicio es limitada. Peajes y recargos aparte. Cancelar cuesta unos 10 USD.                                                                                                                            | ride.guru                             |

## Bolt («Ride by Hour», Kenia)

- Se reserva 1 o 2 horas, a precio fijo por hora. No cobra por kilómetro ni por espera.
- Paradas sin costo dentro del tiempo pagado.
- **Sin tiempo extra:** el viaje termina cuando se acaba el tiempo. Para seguir, se pide otro viaje.
- Solo con tarjeta, y la tarjeta se verifica antes de empezar para confirmar que cubre el total.
- Dónde está en la app: **no confirmado** (se presenta como una «categoría», o sea, junto a los tipos de vehículo).

Fuente: centro de ayuda de Bolt.

## Cabify («Cabify por horas», Bogotá y España)

- Bogotá: se reserva con al menos 12 horas de anticipación, de lunes a viernes, dentro del perímetro urbano.
- Paquetes de 2 y 4 horas con tarifa mínima, y luego cobro por minuto.
- Paradas ilimitadas sin costo; el conductor espera dentro del carro.
- Si usas menos tiempo, pagas igual lo reservado.
- Tiempo extra: hay que confirmarlo con el conductor; si acepta, se cobra cada minuto adicional.
- El conductor espera 5 minutos desde la hora de inicio; después puede cerrar el servicio y se cobra completo.
- Solo transporte de pasajeros: el conductor no hace diligencias fuera del carro.
- Estacionamiento a cargo del cliente; salir de la ciudad suma recargo y peajes.
- España: aparece como «Reserva por horas», solo con reserva, sin pedido inmediato.

Fuentes: tarifas de Cabify Bogotá, Zaragoza y Alicante.

## Lyft y DiDi

- Lyft: no se encontró una opción por horas para pasajeros. **No confirmado.**
- DiDi: no se encontró una opción por horas para pasajeros en México ni en otros países. **No confirmado.**

## Lo que copiamos para Divoox

1. **Paquete de horas enteras con precio cerrado antes de pedir** (los tres).
2. **Mínimo 1 hora** (Uber y Bolt). Máximo 8 horas por pedido.
3. **Paradas libres** y el conductor espera dentro del carro (los tres).
4. **Agregar 1 hora desde el viaje**, con precio visible antes de tocar. Es más claro que el cobro sorpresa por minuto de Uber y más útil que el corte seco de Bolt.
5. **Tiempo extra sin agregar hora**: 5 minutos de cortesía y luego cobro por minuto proporcional a la hora (13,80 entre 60 da 0,23 USD por minuto de día; 16,10 entre 60 da 0,27 de noche).
6. **Si terminas antes, se cobran las horas pedidas** (Cabify, Uber).
7. **Kilómetros sin límite dentro de la ciudad** (como Bolt). Salir de la ciudad no entra en el servicio por horas. Uber incluye kilómetros por hora porque cubre ciudades grandes; en El Vigía el recorrido urbano es corto y un tope solo complica la pantalla.
8. **El reloj arranca cuando el cliente sube**, o al minuto 11 de la llegada del conductor si no ha salido (alineado con la regla de cobro por espera de Divoox).
9. **Solo transporte**: el conductor no hace diligencias por el cliente fuera del carro (Cabify).

## Precios de El Vigía (decididos por Richard)

| Franja               | Conductor recibe   | Cliente paga (15 % incluido) |
| -------------------- | ------------------ | ---------------------------- |
| Día (6 am a 10 pm)   | 12,00 USD por hora | 13,80 USD por hora           |
| Noche (10 pm a 6 am) | 14,00 USD por hora | 16,10 USD por hora           |

Ejemplos: 2 horas de día = 27,60 USD. 3 horas de noche = 48,30 USD.
Si un servicio cruza las 10 pm, cada hora se cobra con la tarifa de la franja en que empieza (recomendación; decisión final de Richard).

## Fuentes

- Uber EE. UU., anuncio de reserva por horas: https://www.uber.com/us/en/newsroom/hourly-booking/
- Uber India, lanzamiento de Hourly Rentals: https://www.uber.com/en-IN/newsroom/uber-launches-hourly-rentals-for-multi-hour-multi-stop-needs
- Uber Hong Kong, guía del conductor por horas: https://www.uber.com/hk/en/blog/hk-driver-hourly-launch/
- Ride.guru, cómo pedir un Uber por horas: https://ride.guru/content/newsroom/how-to-request-an-uber-by-the-hour
- Bolt, centro de ayuda «Ride by hour»: https://bolt.eu/support/articles/90666/
- Cabify, tarifas de Bogotá: https://cabify.com/co/tarifas/bogota
- Cabify, tarifas de Zaragoza: https://cabify.com/es/tarifas/zaragoza
- Cabify, tarifas de Alicante: https://cabify.com/es/tarifas/alicante
