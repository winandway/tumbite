# Ventana de aceptación: quién gana si dos conductores aceptan casi a la vez (17 dic 2026)

**Encargo (Richard, por Gerencia).** Un viaje solo lo gana un conductor. Si dos aceptan casi a la vez, no gana a ciegas el que llegó por milisegundos: 1) el que está a menos minutos de la recogida; 2) si llegan igual, el que lleva menos carreras hoy; 3) si siguen empatados, el azar. Una ventana muy corta (uno o dos segundos como mucho). Al que pierde, «Otro conductor ya tomó este viaje» al instante y sin castigo en su tasa de aceptación.

## Qué dicen los grandes

- [OBS/DOC] Uber describe su emparejamiento como **por lotes**: tras un pedido espera «unos pocos segundos» para juntar candidatos y empareja al conjunto en vez de al más cercano de inmediato (página pública «Marketplace · Matching» de Uber, copias regionales con el mismo texto). No publica la duración exacta.
- [DOC] La investigación académica sobre lotes dinámicos (arXiv 2309.16911) dice que las plataformas primero asignaban al más cercano en cuanto llegaba el pedido, que eso era ineficiente, y que un retraso fijo y corto antes de decidir mejora el emparejamiento; menciona que DiDi usa un marco de lotes parecido. Es un trabajo académico, no documentación de Uber ni de DiDi.
- [NV] La ventana exacta de Uber y DiDi no es verificable con fuentes públicas. REA no aplica: no se analizan apps de terceros (límite legal del proyecto).
- [INF] Lo que se copia es el principio: una ventana corta y fija que junta las decisiones y desempata por cercanía, no por el reloj.

## Decisión

- **Ventana de 1 segundo** (`VENTANA_ACEPTACION_MS`) más 150 ms de margen para que la última escritura ya esté en la base. Está en el rango «uno o dos segundos como mucho»; el cliente no espera de más: el que gana espera 1,15 s como máximo.
- **Sin competencia no hay espera.** Solo se abre el duelo si otro conductor tiene la oferta viva. Hoy el despacho ofrece de uno en uno, así que casi todas las aceptaciones son al instante.
- **Minutos a la recogida:** distancia en línea recta desde su ubicación (si es de menos de 3 minutos; si no, los km de la oferta) a 25 km/h, redondeado hacia arriba a minutos enteros. «Llegan igual» = el mismo número de minutos.
- **Carreras de hoy:** asignaciones del conductor desde el inicio del día (UTC, como el resto del servidor) que terminaron o siguen abiertas.
- **Azar:** un número guardado en la marca de cada intento, así todos los pedidos de la ventana ven el mismo desempate.
- **Quien pierde:** respuesta 409 «Otro conductor ya tomó este viaje.»; su oferta queda «retirada» (no «rechazada» ni «vencida»), así que no cuenta contra su tasa de aceptación; lo que se le había apartado (comisión, regalo, saldo) vuelve.
- **La base sigue mandando:** el que gana pasa por la sentencia atómica de `aceptarOperacion` (UPDATE con `conductor_id IS NULL` y oferta vigente) y el índice de una sola asignación abierta. Quien llega después de cerrada la ventana no entra al duelo: va directo a esa sentencia, y si el viaje ya es de otro, pierde.
- **Límite conocido:** si el ganador del duelo falla en la sentencia (por ejemplo, queda ocupado en ese instante), el viaje sigue buscando y se reofrece en la ronda siguiente; los demás ya recibieron «ya lo tomó otro».

## Pruebas de aceptación

`apps/servidor/src/unViajeUnConductorDueno.test.ts`: el más cercano gana aunque toque después y el perdedor queda «retirada»; con la misma distancia gana el de menos carreras hoy; sin competencia no hay espera ni marca; orden de desempate. Rojo visto quitando la ventana: fallan las dos primeras.
