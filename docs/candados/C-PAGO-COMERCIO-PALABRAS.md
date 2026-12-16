## C-PAGO-COMERCIO-PALABRAS · el pago directo de una tienda no dice «comida» ni «restaurante» (9 dic 2026) — todos los países con pago directo (Venezuela)

- **Qué se rompió:** los textos del pago directo al comercio (pago móvil) nacieron para restaurantes. Un mercado, una farmacia o una recargadora de agua leían «Pago de la comida», «el restaurante confirmó» y «no prepares todavía» en el cliente, Merchant, el panel y Driver. Se vio en las capturas de la recarga de agua.
- **Causa real:** `TEXTOS_PAGO_COMIDA_*` no sabían el tipo del comercio.
- **Qué se hizo:** `vistaPagoComida` devuelve `tienda` (el comercio no es restaurante, `conMenu`). Una sola pieza, `textosPagoParaComercio` en `packages/compartido/src/pagoComidaVista.ts`, cambia «comida» por «compra» y «restaurante» por «comercio» (y en inglés «food» y «restaurant») en todas las pantallas del pago directo.
- **Cómo comprobar:** `npx vitest run packages/compartido/src/pagoComercioPalabras.test.ts` (se vio en rojo quitando el cambio).
- **Qué NO tocar:** un restaurante sigue leyendo sus textos de siempre (la pieza devuelve el mismo objeto). Toda pantalla nueva del pago directo pasa por `textosPagoParaComercio(`.

### C-AGUA-RECARGA · detalles vistos en las capturas del 9 dic (todos los países)

- La dirección de una recarga no se cambia (409): los botellones se buscan y se devuelven en la misma puerta. El cliente no ve la tarjeta de cambiar dirección.
- Con los llenos, el cliente ve la parada dos hecha.
- Driver no muestra la entrega de siempre mientras lleva los vacíos, y en una tienda dice «Agua» o «Tienda», no «Comida».
- Estados Unidos: pasillo «Bottled water» y tamaños en galones.
- La recargadora (tipo `agua`) ocupa el cuadrito del botellón en «Agua y bebidas» del inicio (`espaciosInicio.test.ts`).
- Pruebas: `aguaRecarga.test.ts`, `aguaPais.test.ts`, `recargaPantalla.test.ts`.
