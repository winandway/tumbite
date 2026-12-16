## C-NEGOCIO-SIN-DATOS · La cuenta de comercio nueva ve qué hacer, no un error en rojo (30 nov 2026, prueba real de los 5 $) — todos los países · panel (también dentro de Divoox Merchant)

- **Qué se rompió.** Recién creada la cuenta de comercio, «Completar mi negocio» abría el panel: tras elegir la ciudad, el inicio decía en rojo «Primero completa los datos de tu restaurante.» sin ningún botón. El formulario estaba escondido en el menú, en «Mi restaurante».
- **Qué se hizo.** `TableroRestaurante`: si el tablero responde 404 (todavía no hay negocio), se ve «Completa los datos de tu negocio», qué se pide y el botón «Completar mis datos» que lleva a `/panel/restaurant`. Los demás errores siguen en rojo.
- **Candado.** `TableroRestaurante.test.tsx`, «C-NEGOCIO-SIN-DATOS». Rojo: sin el arreglo → falla.
