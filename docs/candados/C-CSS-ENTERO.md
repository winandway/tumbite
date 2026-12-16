## C-CSS-ENTERO · Una hoja de estilos nunca queda a medias tras unir ramas (2 dic 2026) — todos los países

- **Qué se rompió.** Al unir con main se perdió la llave de cierre de un bloque de «Gastos» en `estilos.css`. Todo lo de abajo quedó dentro de ese bloque y las tarjetas de «Ciudades recién abiertas» salían sin borde, sin ningún error.
- **Además.** Mi estilo `.ld-ubicacion` chocaba con el botón de ubicación de la portada. Pasó a llamarse `.ld-espera-ubicacion`.
- **Candado.** `apps/panel/src/estilosEnteros.test.ts`: cada llave se cierra y no quedan marcas de unión. Comprobado en ROJO quitando la llave.
- **Lista de espera.** Los anotados cuya zona ya se abrió (o que se anotaron dentro de una zona) salen de «Ciudades por abrir».
