## C-SOLO-EFECTIVO · Franja «Solo recibes carreras en efectivo» en Driver (Richard, conductor real de Tucaní, 23 nov 2026) — países con pago a celular (Venezuela, Perú)

- **Qué pasaba:** el conductor no cargó su pago móvil y solo le llegaban viajes en efectivo, sin saberlo.
- **Qué se hizo:** `franjaSoloEfectivo` (`apps/repartidor/src/piezas/queTeFaltaLogica.ts`) y la franja fija `testID="franja-solo-efectivo"` arriba del inicio (`Inicio.tsx`, conectado o no), con «Agregar mi pago móvil» que lleva a Ganancias; desaparece sola al cargarla. Sale solo cuando el servidor manda la falta `sin_pago_movil` (solo donde rige el pago a celular). El pago móvil dejó de contar en «Te faltan N pasos» (es opcional). En el panel es el paso opcional `pago_movil` de la barra. El aviso de activación dice «por ahora solo recibes carreras en efectivo» si le falta.
- **Cómo se comprueba:** `apps/repartidor/src/piezas/queTeFaltaLogica.test.ts` (C-SOLO-EFECTIVO). Llega con la próxima versión de Driver (pasa por el auditor de tiendas); el aviso push sale por servidor.
- **Qué NO tocar:** nunca una ventana que haya que cerrar; nunca en un país sin pago a celular.
