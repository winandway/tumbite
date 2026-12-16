## C-FICHA-GERENTE-LIMPIA (8 dic 2026) — todos los países

- **Qué se rompió:** en la ficha del Gerente del superadmin, «Caja del Gerente de Zona» metía «$0.00 vendido · $0.00 efectivo · $0.00 pago móvil» dentro del número grande: letra gigante partida en cinco renglones. Richard: «horrible de feo».
- **Causa real:** una frase larga dentro del `<strong>` de `.flex-kpi`, que es para un solo monto.
- **Qué se hizo:** el número grande es solo lo vendido; debajo, en letra pequeña gris (`.flex-kpi-detalle`), «Efectivo $… · Pago móvil $…». El botón rojo «Cargar fondo» va arriba de todo y lleva a «Anotar un movimiento» con «Le transferí fondo» elegido (y la conversión desde bolívares). El saldo promocional en la ficha se llama «Saldo para regalar (no es el fondo)» y va abajo, después de los datos.
- **Cómo comprobar:** `apps/panel/src/panel/fichaGerenteLimpia.test.tsx` (en rojo con el diseño viejo). Capturas antes y después a 1280 y 375 px: `FICHA_DIR=<carpeta> npm run recorrido -- agenteDivoox`; quedan en `~/Divoox-privado/ayuda-interna/originales/ficha-gerente-antes-despues/` (privadas).
- **Qué NO tocar:** nunca una frase dentro del número grande de una tarjeta; el detalle va en `.flex-kpi-detalle`.
