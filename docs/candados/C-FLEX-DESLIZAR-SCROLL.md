## C-FLEX-DESLIZAR-SCROLL, C-FLEX-AVISO-AL-DAR, C-FLEX-TERMINAR-A-LA-VISTA, C-FLEX-SIN-DEVOLUCIONES, C-FLEX-RUTA-EN-INICIO (31 oct 2026) — todos los países

- **Deslizar:** tras un primer intento rechazado («elige dónde lo dejaste»), «Desliza para finalizar» ya no cerraba la entrega: el gesto se rearmaba en cada render y el iPhone se quedaba con el primero (ancho 0). Ahora el gesto se arma una vez (`useState`) y lee el ancho y la acción en una referencia; toma el toque y no lo cede a la lista. Comprobado en el simulador: segundo intento cierra la entrega.
- **Avisos:** al elegir dónde se dejó, al firmar o al tomar la foto, el aviso de lo que faltaba se borra. «Firma lista» va en verde.
- **Final de la ruta:** con todas las paradas hechas, «Terminar entregas y volver al centro» es el botón principal verde arriba; sin devoluciones dice «Ya puedes cerrar la ruta» en vez de una caja vacía.
- **Inicio:** la ruta de paquetes activa o por aceptar sale como tarjeta en el inicio del Driver; con la ruta en curso no dice «Buscando pedidos».
- **Fuera del área:** en EE. UU. en pies o millas (`textoDistanciaCorta`).
- **Prueba:** `packages/compartido/src/flexMiRutaRepaso.test.ts` y `distancia.test.ts` (comprobadas en rojo).
