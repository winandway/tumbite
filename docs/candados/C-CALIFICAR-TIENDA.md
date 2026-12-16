## C-CALIFICAR-TIENDA · al calificar una tienda no se habla de comida, y una recarga entregada dice «Entregados» (11 dic 2026) — todos los países

- **Qué se rompió:** en la prueba del agua en la vista previa, la calificación preguntaba por «La comida» (con elogios y motivos de platos) y el pedido entregado seguía diciendo «Llenos, de regreso».
- **Qué se hizo:** la pantalla del pedido usa «Tu compra» y las etiquetas de tienda (`listaEtiquetas(…, true)`, mismos códigos); `textosRecarga().etapa` recibe el estado del pedido.
- **Cómo comprobar:** `npx vitest run packages/compartido/src/calificacionTienda.test.ts`.
- **Qué NO tocar:** no inventar códigos nuevos de etiqueta para tiendas: el servidor valida los de siempre.

- **11 dic 2026 · el video de la moto en el recorrido de Camila (tren 5) — todos los países.** El recorrido «el enlace a la guía se toca y abre la guía» exigía siempre un video junto a la guía de la moto. El único video general de esa guía («Regalo para tu primer viaje») anuncia el regalo de bienvenida; con el regalo terminado (C-SIN-PROMESA-REGALO adelantó el fin al 8 dic) Camila ya no lo ofrece, y la prueba salió en rojo en la nube. En main habría fallado sola el 12 dic a las 04:00 UTC. Ahora la prueba pregunta al catálogo (`videoDeGuia`) si hay video vigente y espera uno o ninguno. No tocar: no volver a fijar «1» a mano.
