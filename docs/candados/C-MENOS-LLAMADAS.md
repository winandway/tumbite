## C-MENOS-LLAMADAS · lo que Driver pregunta solo en cada vuelta va a la base en lotes, con las mismas respuestas (16 dic 2026, Gerencia por orden de Richard, fase cero F0-5) — todos los países · servidor

- **Qué faltaba:** la vuelta de Driver (panel de servicios, estado, ofertas de comida, viaje actual, ofertas de viaje, Flex y billetera) pedía una cosa detrás de otra: 58 llamadas a la base por vuelta y 14 por ubicación. A una base D1 le cuesta cada llamada, no solo cada consulta.
- **Causa real:** cada lectura iba suelta aunque no dependiera de otra, y la ficha del conductor corría sus dos altas en cada pregunta (sin escribir nada) antes de leerse.
- **Qué se hizo:**
  - `miFicha` (`rutas/operacion.ts`): la ficha y el país de su zona en una llamada. Las dos altas (la fila y el ID de su país) solo corren si de verdad falta algo.
  - `/repartidor/estado` y el panel de servicios (`serviciosConectados.ts`, `estadoDelConductor` y `edadPorServicio`): lo que no depende de otra cosa se pide a la vez con `agrupador.ts`, que lo junta en un lote. Solo lecturas. Los hitos van con la base suelta: guardan su memoria de un minuto.
  - `/repartidor/ofertas`: en un lote, «¿hay algo que vencer o repartir?» y sus ofertas. El reparto (con su turno por ciudad, C-TURNO-REPARTO) corre solo si hay una oferta vencida o un pedido sin repartidor: son las mismas dos condiciones con las que `repartirOfertas` actúa. Si repartió, se vuelve a leer.
  - `/conductor/operaciones/ofertas` y `/conductor/operaciones/actual` (`rutas/viajes.ts`): la pregunta del despacho y sus ofertas, y el viaje en curso con el que dejó de ser suyo, en la misma llamada.
  - Resultado: 23 llamadas por vuelta (la billetera sigue con sus 7: módulo congelado) y 11 por ubicación.
  - Comparado con el servidor de antes en 130 situaciones (libre, con oferta, oferta vencida, en camino, cancelado, recién llegado, ID de otro país, vehículo vencido, foto pendiente, Venezuela con y sin plazo, comida de punta a punta), siete rutas y dos vueltas: las mismas respuestas. Solo cambia la huella del código de recogida, que sale al azar en cada corrida.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `npx vitest run apps/servidor/src/menosLlamadas.test.ts`. Con el código de antes falla la vuelta (el panel de servicios pide 20 llamadas contra un tope de 4). Si el atajo de las ofertas de comida no repartiera nunca, fallan las pruebas del pedido que espera y de la oferta vencida. La tercera exige que preguntar sin nada que hacer no escriba nada.
- **Vuelta atrás:** ruta por ruta, devolviendo su archivo. No hay interruptor porque contesta lo mismo.
- **Qué NO tocar:**
  - `agrupador.ts` es solo para lecturas: un lote con escrituras pierde el todo o nada si falla. Nada que escriba se pide con la base juntada.
  - El atajo de `/repartidor/ofertas` mira las MISMAS condiciones que `repartirOfertas` (`PEDIDO_SIN_REPARTIDOR` y la oferta vencida). Si cambia cuándo reparte, cambia también la pregunta del atajo.
  - Los topes de `menosLlamadas.test.ts` solo bajan. Una ruta nueva en la vuelta de Driver entra con su tope.
  - La billetera no se toca desde aquí: es un módulo congelado.
