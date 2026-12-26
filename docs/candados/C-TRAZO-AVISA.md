## C-TRAZO-AVISA · El mapa del conductor sin línea por las calles queda anotado y avisa (26 dic 2026, Richard) — todos los países

**Qué pasó.** En la prueba de Carro en Novi, Driver mostró una raya recta que cruzaba casas. Cuando el servidor no puede dar la línea por las calles, la app dibuja esa recta de respaldo y el único rastro era un aviso en el registro: nadie se enteraba. Orden de Richard por Gerencia: «un respaldo a línea recta que nadie ve es fallo: debe quedar anotado y avisar».

**Causa real de esa captura.** Era un iPhone: Driver solo pide la línea en Android, porque en iPhone el mapa es el de Apple y los términos de Google prohíben su línea ahí (C-RUTA-AL-PASAJERO). Pasa igual en todos los países. Ese día el servidor respondía bien. El arreglo de iPhone es el mapa de Google en iPhone (llave de iOS y compilación; Apple lo lleva Astra).

**Qué se hizo (lo que sí era invisible).** En `apps/servidor/src/rutaMapaConductor.ts`, cada fallo real del trazo (Google no responde, la API apagada, sin ruta, sin red) suma uno a un contador del día (`rutas-mapa-fallos:<fecha>`). La salud (`/datos/salud`) tiene la pieza nueva `trazo`: «ok»; «estimada» sin llave; «tope» si se acabaron las consultas del día; **«error» con cinco fallos en el día que además sean al menos uno de cada cinco intentos**, y el canario avisa al equipo. Si Google se recupera, la proporción baja y la pieza vuelve a verde sola. Es pieza de operación: avisa sin tumbar el sitio.

**Presupuesto.** Una escritura por fallo, siempre en la misma fila del día. «Muy lejos», el tope y la falta de llave no escriben nada. La salud solo lee dos filas por su clave.

**Cómo comprobar.** `npx vitest run apps/servidor/src/rutas/rutaMapaConductor.test.ts` (visto en rojo quitando la anotación y contando el tope como fallo). En vivo: `/datos/salud` muestra `piezas.trazo` y `trazo.fallosHoy`.

**Qué NO tocar.** No volver a dejar el fallo solo en el registro. No contar como fallo lo que no lo es (llenaría de alarmas falsas). No sacar `trazo` de las piezas de operación.
