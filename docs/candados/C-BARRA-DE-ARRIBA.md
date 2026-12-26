## C-BARRA-DE-ARRIBA · La hora y la batería se ven, y ningún título se monta encima (26 dic 2026, prueba manejando) — todos los países · las tres apps · necesita app nueva

- **Qué se rompió:** (1) en Divoox los íconos de arriba salían blancos sobre blanco en casi todas las pantallas y ventanas; (2) «Confirma el punto de encuentro» se montaba sobre la hora.
- **Causa:** (1) el inicio ponía `<StatusBar style="light" />` y sigue montado debajo de las demás pantallas: gana el último montado. Una ventana copia los íconos de la pantalla que la abre. (2) `PuntoExacto` va en ventanas de borde a borde y no dejaba zona segura arriba; pasaba en seis sitios (recogida, mover la recogida, viajes fijos, paquetes, carrito).
- **Qué se hizo:** `BarraDeArribaClara` pone los íconos blancos solo con esa pantalla al frente. La pieza única de ventanas (`Hoja.tsx`, Android) los decide por su fondo: oscuros sobre blanco, claros en cámaras y fotos; las transparentes no los tocan. `PuntoExacto` trae su zona segura.
- **NO tocar:** nunca un `<StatusBar style="light" />` suelto; una ventana nueva a pantalla completa lleva su zona segura arriba.
- **Cómo comprobar:** `packages/movil/src/candadoBarraDeArriba.test.ts`; y en Android, abrir Método de pago y el mapa del punto desde el inicio.
