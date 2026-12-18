# Ficha: avisos de alta demanda y «hay viajes cerca» (Uber, DiDi, Grab, inDrive)

**Fecha:** 17 dic 2026 · **Pedido:** Richard, vía Gerencia («un agente que, si ve que están buscando y no hay conductores, mande mensajes a los que tienen la app apagada») · **Función:** agente de oferta (C-AGENTE-OFERTA) · **Países:** todos; encendido en Venezuela.

## Método y límites

- Solo páginas públicas de ayuda y blogs de las empresas, leídas como visitante. No se descompilaron apps de terceros, no se usaron cuentas ni se capturó tráfico ajeno (límite legal del proyecto).
- Las herramientas web de REA exigen un navegador con puerto de depuración local; en esta sesión no había uno abierto. En su lugar se bajaron las páginas con una petición pública y se guardó su huella SHA-256 como evidencia. Es evidencia [DOC] (documentación publicada), no [REA].
- inDrive: la búsqueda no encontró documentación pública de zonas de alta demanda ni de avisos de «hay viajes cerca». Su modelo es la oferta de tarifa del pasajero. **[NV]**: no se asume nada de inDrive.

## Evidencia

| Fuente                                                                                             | Huella SHA-256 (página bajada el 17 dic 2026)                    |
| -------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| DiDi Australia, «how high demand works» (web.didiglobal.com/au/help-center/how-high-demand-works/) | 7d339c559da78545ef0d9ae48962cb09574f14c13998d19d4372ed2cc29a168b |
| Uber, «offline delivery heatmap» (uber.com/us/en/blog/offline-delivery-heatmap/)                   | dea3f4397f0781eb154a795419532aeeece5be31e5925cf26b21838c69bfa62c |
| Grab Malasia, «Improved Demand Heat Map» (grab.com/my/blog/driver/improved-heat-map/)              | a0580bc68cc32046fba379f897bfcca535bd37496a4691d6956a4df15af1210d |

## Hallazgos

1. **Mapa de calor con colores [DOC].** DiDi: el mapa muestra la demanda por zona; más rojo = más demanda. Grab: tonos de rojo, y además dice cuánto se espera para recibir un viaje en esa zona. Uber (reparto): rojo alto, naranja medio, amarillo bajo, gris restringido; se actualiza cada 10 minutos.
2. **Mapa también para el conductor desconectado [DOC].** Uber lo pone en la pantalla de inicio de Driver, antes de conectarse, con «dónde puedes conectarte al instante y dónde hay demanda alta». Es decir: el conductor decide mirando la demanda, sin necesidad de que alguien lo llame.
3. **Aviso empujado [DOC, otra plataforma].** Una app de taxis de Singapur avisa por notificación al conductor que circula cerca de una zona de mucha demanda, y al tocar abre el mapa. Grab muestra un círculo vivo hacia la zona de alta demanda más cercana. Ninguna de las páginas leídas de Uber ni DiDi confirma una notificación empujada a quien está desconectado **[NV]**.
4. **Demanda histórica y en vivo [DOC].** Grab usa el promedio de los últimos siete días para el mapa y la demanda viva para el círculo; el mapa de DiDi Japón se arma con pedidos pasados [DOC de tercero].

## Comparación con Divoox (medida en producción, 7 días)

- Ya tenemos el aviso empujado (Camila «hay un cliente esperando cerca»), pero solo sale cuando el despacho no encuentra a nadie elegible; se conectó el 2 a 4 % de los avisados; un conductor llegó a recibir 40 avisos en una semana (fatiga); no hay SMS; el Gerente no se entera.
- No tenemos mapa de calor en Driver (brecha; queda fuera de este trabajo porque tocaría la app y el despacho).
- Sí tenemos los datos históricos por hora para decir en qué horas falta oferta (lo que hace Grab con sus siete días).

## Decisión

Se copia lo que los grandes hacen y encaja sin tocar el despacho: aviso empujado en escalera según cercanía, tope por persona (no más fatiga), aviso al Gerente y resumen diario de horas con poca oferta, como el mapa histórico de Grab pero en texto para el Gerente. Mapa de calor en Driver: anotado como brecha para después de la 1.0.
