## C-PEDIDO-CON-BOTON · Lo que el equipo pide de nuevo tiene su botón en Driver, y el aviso de papeles abre «Tus papeles» (25 dic 2026, Gerencia; incluye C-AVISO-DE-PAPELES-ABRE-PAPELES) — todos los países · Driver y servidor

- **Alcance:** todos los países · Driver (Android, iPhone y web) y servidor.
- **Qué pasaba (reportado por Gerencia, 25 dic 2026):**
  1. **El aviso no abría nada.** Los avisos de papeles (pedir una foto de nuevo, papel aprobado, plazo por vencer) llegan con `tipo: 'papeles'`. Driver no tenía regla para ese tipo en `alTocarAviso`: al tocarlo se abría la app donde estuviera y el conductor no encontraba qué le pedían.
  2. **Con la identidad aprobada, faltaba el botón para repetir la cédula o la cara.** Tres causas, las tres reales:
     - Driver leía «Tus papeles» una sola vez al abrir. Si el equipo pedía algo después, la app seguía con lo viejo: sin tarjeta en el inicio y el paso decía «Este papel ya está aprobado», sin botón.
     - «Pedir de nuevo» solo marcaba la foto del asistente. Si la identidad se había aprobado por otro camino (sin esa foto en el asistente), el papel seguía en verde para la app.
     - En los países sin asistente, la pantalla «Verificación» escondía todas las fotos con la identidad aprobada, y la foto que llegaba se guardaba de lado: el equipo no la veía y el pedido (con su pausa) no se cerraba nunca.
- **Qué se hizo (25 dic 2026):**
  - **El aviso abre «Tus papeles»** (`esAvisoDePapeles` en `packages/movil/src/avisosPrimerPlanoRegla.ts`; rama nueva en `alTocarAviso` de `apps/repartidor/src/Inicio.tsx`), con los papeles leídos de nuevo.
  - **Los papeles se releen** cada vez que se abren (`abrirPapeles`) y al volver a la app, como mucho cada dos minutos (son lecturas; no escribe nada).
  - **El servidor dice «por repetir» lo pedido** (`papelesConPedidos` en `apps/servidor/src/rutas/verificacionConductor.ts`): un papel aprobado con pedido abierto viaja a la app como «repetir» con el motivo del equipo. Solo cambia lo que ve la app; la aprobación y lo que el servidor decide con ella no se tocan (C-PEDIR-NO-QUITA-VERDE).
  - **La foto pedida entra como vigente:** en el asistente ya no toma el atajo de «ya aprobado» si cumple un pedido abierto; en la verificación de siempre (`registrarFotoPedida` en `apps/servidor/src/rutas/kyc.ts`) queda como la foto vigente de la ficha. En los dos casos cierra el pedido y levanta su pausa.
  - **«Verificación» muestra lo pedido con su botón** (`apps/repartidor/src/Verificacion.tsx`, lógica en `verificacionPedidos.ts`), en español e inglés, con el motivo.
- **Pruebas (vistas en rojo sin el arreglo):** `apps/servidor/src/pedidoConBoton.test.ts` (3 de 5 fallaban), `apps/repartidor/src/avisoDePapeles.test.ts` (1 de 3 fallaba) y `apps/repartidor/src/pedidoConBoton.test.ts`.
- **Cómo comprobar a mano:** con un conductor de identidad aprobada, pedir de nuevo la cédula desde su ficha. En Driver: tocar el aviso abre «Tus papeles»; el inicio muestra «Hay que repetir una foto» con el motivo; el paso deja tomar la foto; al subirla, el pedido se cierra y el papel vuelve a verde.
- **Qué NO tocar:** `papelesConPedidos` se aplica solo a la respuesta para la app. No meterlo dentro de `estadoVerificacion`: ahí lo leen el robot, el envío a revisión y «lo que te falta», y cambiaría sus decisiones.
- **Tienda (25 dic 2026):** Driver 0.1.197 (código 197), compilado desde main 8aafddd2109, con APTO del auditor de tiendas sin condiciones, subido a la pista de producción de Google Play al 100 % después de que Google publicó la 0.1.196. En la consola: «Cambios en la etapa de revisión · Producción 0.1.197 · Iniciar lanzamiento completo». La parte del servidor está en vivo desde main cb188207a36.
- **Falta (no cerrado):** prueba en teléfono real y capturas para Docs.
