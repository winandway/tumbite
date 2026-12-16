# Ficha REA: cuánto dura la oferta al conductor (16 dic 2026)

Pedido de Gerencia, por orden de Richard, después de revertir los 15 segundos (C-OFERTA-30-SEGUNDOS). Aplica a todos los países y solo al servidor (`apps/servidor/src/tiempoOferta.ts`).

Regla que sale de esta ficha: el tiempo de la oferta **no se cambia** sin este estudio y sin el visto bueno de Gerencia.

## Pregunta

¿Cuánto dura la oferta de un viaje o pedido en la pantalla del conductor antes de pasar al siguiente?

Para cada app también se mira:

- si la oferta es exclusiva o va a varios conductores;
- qué pasa si el conductor no responde.

Las apps estudiadas son Uber, DiDi, DoorDash, Lyft, Rappi, inDrive y Cabify. Además se mide nuestro dato real.

## Método y límites

- **[REA]** Se capturaron como visitante, con Chromium sin sesión, las páginas oficiales de Lyft y de DoorDash.
  - Paquete: `evidencia-rea-2026-12-16-duracion-oferta.json`.
  - SHA-256: `69bea8c9c19742db02de34841d0c9c4fa75f6b9c1231dac0d1f130947126d200`.
  - Escenario: `7be234b0510e9e567ef6ee359515235fa524b1c9281764f1ab387be1b457eb11`.
- **[DOC] y [OBS]** Se usaron centros de ayuda, blogs oficiales y la prensa del sector.
- **Lo que no se hizo:** no se instaló ni se descompiló ninguna app de terceros, y no se usaron cuentas. Reddit no fue accesible, así que no se cita ninguna cifra de ahí.
- **Límite de las cifras:** cada cifra oficial es de un país o de un servicio. Los tiempos pueden cambiar por país, por servicio y por versión de la app.

## Tabla por app

| App                | Segundos                                                                                | Exclusiva o a varios                                                       | Si no responde                                                                                     |
| ------------------ | --------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| Lyft (viajes)      | **15** [REA][DOC]                                                                       | [NV]                                                                       | [NV]                                                                                               |
| DiDi (viajes)      | **15** [DOC] (página en voseo, país incierto)                                           | [NV]                                                                       | [NV]                                                                                               |
| Uber (viajes)      | Unos 10 antes; 15 en un piloto en pocas ciudades [OBS]. Cifra oficial: [NV]             | Exclusiva, a un conductor [DOC]; el emparejamiento se hace por lotes [DOC] | Vencer cuenta contra la tasa de aceptación (últimos 100 pedidos); no se habla de desconexión [DOC] |
| DoorDash (pedidos) | **50**, «salvo que la app diga otra cosa»; también 50 con un pedido en curso [REA][DOC] | Puede mandar varias ofertas juntas [REA]                                   | Vencer cuenta como rechazo; no hay mínimo exigido ni desactivación [DOC]                           |
| inDrive            | [NV]                                                                                    | Subasta: la oferta llega a varios conductores a la vez [OBS]               | Ignorarla no tiene costo [OBS]                                                                     |
| Rappi (repartidor) | [NV]                                                                                    | [NV]                                                                       | [NV]                                                                                               |
| Cabify             | [NV]                                                                                    | [NV]                                                                       | [NV]                                                                                               |

## Detalle

- **Lyft [REA]**
  - Texto capturado: «you have 15 seconds to tap the screen and accept the request».
  - La misma página pide subir el volumen al máximo y no perder de vista la pantalla.
  - [INF] Eso supone el teléfono en un soporte y a la vista.
- **DoorDash [REA]**
  - Texto capturado: «You have 50 seconds to choose to accept the offer (unless otherwise stated in the app)».
  - Con un pedido en curso, también son 50 segundos.
- **Uber [OBS]**
  - Fuente: The Rideshare Guy, nota actualizada el 17 nov 2025.
  - Según reportes de conductores, la ventana era de unos 10 segundos. En un piloto en Los Ángeles midieron 15.
  - Uber no lo anunció oficialmente. Es una fuente débil.
  - [OBS] Uber está **alargando** la ventana, no acortándola.
- **DiDi [DOC]**
  - Su centro de ayuda dice «tenés 15 segundos para aceptar».
  - No dice qué pasa si vence.
- **inDrive [OBS]**
  - Funciona como subasta: la oferta llega a varios conductores, y cada uno acepta, ignora o contraoferta.
  - [INF] No se compara directamente con una oferta exclusiva.
- **Rappi y Cabify [NV]**
  - No hay una cifra pública de aceptación.
  - Las cifras de Rappi Turbo (20 y 90 segundos) son de otras tareas, así que se descartan.

## Nuestro dato (producción, solo lectura, 16 dic 2026)

Muestra: ofertas **aceptadas** en los 14 días anteriores al 16 dic a las 03:22 UTC, con 30 segundos de ventana. Son 188 en total. El tiempo se mide desde que se creó la oferta hasta que el conductor respondió.

| Servicio · ciudad            | Aceptadas | Promedio (s) | ≤10 s | ≤15 s     | ≤20 s | ≤25 s | >25 s |
| ---------------------------- | --------- | ------------ | ----- | --------- | ----- | ----- | ----- |
| Moto · Ciudad Guayana        | 76        | 13,0         | 28    | 53 (70 %) | 66    | 71    | 5     |
| Carro · Ciudad Guayana       | 45        | 14,6         | 16    | 27 (60 %) | 34    | 39    | 6     |
| Moto · El Vigía              | 29        | 14,0         | 10    | 18 (62 %) | 24    | 28    | 1     |
| Carro · El Vigía             | 15        | 10,9         | 6     | 13 (87 %) | 14    | 15    | 0     |
| Moto · Tucaní                | 11        | 15,4         | 2     | 6 (55 %)  | 8     | 10    | 1     |
| Moto · Valencia              | 9         | 12,1         | 3     | 8         | 8     | 9     | 0     |
| Carro · Novi (pruebas)       | 2         | 1,0          | 2     | 2         | 2     | 2     | 0     |
| Carro · San Carlos del Zulia | 1         | 10,0         | 1     | 1         | 1     | 1     | 0     |

Total que midió Gerencia (190 ofertas): 130 (68 %) dentro de los 15 segundos, promedio 13,2 segundos, y 31 tardaron más de 20 segundos.

**Lectura:**

- Con 15 segundos se pierde **una de cada tres** aceptaciones. En Carro de Guayana serían **cuatro de cada diez**.
- Hay 13 aceptaciones entre los 25 y los 30 segundos. [INF] La ventana de 30 ya corta algunas que llegarían más tarde: la muestra está censurada a la derecha.
- No sabemos cuántas de las vencidas se habrían aceptado con más tiempo.
- Desde el 16 dic, cada oferta guarda si su aviso salió, si llegó y si la app la mostró (C-OFERTA-ENTREGA). Eso permite separar «no le sonó» de «no alcanzó».

## Recomendación

1. **Moto y Carro: 30 segundos.** Queda como está desde la reversión.
   - Las cifras cortas del mercado (Lyft y DiDi con 15, Uber con 10 a 15) son de conductores con el teléfono en un soporte, a la vista y con el volumen al máximo.
   - Los nuestros van en moto y con Android de gama baja en el bolsillo. [INF]
   - El dato propio es el que manda: en Guayana, con 15 segundos, se perdían entre tres y cuatro de cada diez aceptaciones.
   - Uber está alargando su ventana. [OBS]
2. **Envíos y Carga: 30 segundos.** No se cambian.
   - La referencia más cercana es DoorDash, con 50 segundos. [REA]
   - Si los datos de entrega muestran muchas vencidas con el aviso entregado y visto, se estudia subir a 45 segundos.
3. **Siguiente medición, antes de tocar otra vez el tiempo:**
   - Las ofertas vencidas cruzadas con `aviso_estado` y `vista_en`.
   - La aceptación entre 25 y 30 segundos por ciudad.
   - Con eso, Gerencia decide si alguna ciudad necesita más tiempo. La pieza ya lo permite por país y servicio (`POR_PAIS`).
4. **La desconexión tras 3 ofertas vencidas seguidas no cambia.**
   - Uber y DoorDash cuentan la oferta vencida como rechazo, pero no desconectan. [DOC]
   - Nuestra regla cuida que no se le ofrezcan viajes a un teléfono que no suena. Se ajusta en el panel (C-TRABADAS-AUTO).

## Fuentes

- Lyft, «How to give a ride» [REA]: https://www.lyft.com/hub/posts/how-to-give-a-ride
- DoorDash, «How to Accept an Offer» [REA]: https://help.doordash.com/dashers/s/article/How-to-Accept-an-Order
- DoorDash, «Dasher Ratings Explained»: https://help.doordash.com/en-us/dashers/article/dasher-ratings-explained
- Uber, «Understanding acceptance and cancellation rates»: https://www.uber.com/blog/understanding-acceptance-and-cancellation-rates
- Uber, emparejamiento: https://www.uber.com/us/en/marketplace/matching/
- The Rideshare Guy, sobre la ventana de Uber: https://therideshareguy.com/uber-extends-offer-acceptance-time-ping-for-drivers/
- DiDi, centro de ayuda: https://web.didiglobal.com/cr/centro-de-ayuda
- inDrive, ficha en la tienda: https://apps.apple.com/MX/app/id780125801
