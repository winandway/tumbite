## C-CAMIONES-ACUERDO-BOTON · «Enviar acuerdo» siempre a la vista en Driver (28 dic 2026, Richard: «se le esconde el botón a él; con la lectura roja se le esconde más aún») — Venezuela · Driver, en la web y en la app

- **Qué se rompió:** en la tarjeta de acuerdo, el camionero sin saldo veía el aviso rojo y ningún botón entero: ni «Recargar saldo» ni «Enviar acuerdo».
- **Causa real:** el aviso y los dos botones iban al final de lo que se desliza. El aviso los empujaba debajo de la barra de abajo.
- **Qué se hizo:** van en un pie fijo, fuera de la lista. Con el teclado abierto vuelven a la lista, para no quitarle sitio a la casilla. Si falta un dato que quedó arriba, el motivo sale también junto al botón.
- **En iPhone** el sitio del pie se queda vacío mientras escribe: el sistema mide lo que tapa el teclado una sola vez, con el pie puesto. Si la lista creciera después, el botón no se podría subir. Deducido del código por el revisor; sin medir en un iPhone.
- **Cómo comprobar (visto en ROJO):** «C-CAMIONES-ACUERDO-BOTON» en `apps/repartidor/src/camiones/hojaCargas.test.ts`.
- **Qué NO tocar:** no devolver el botón ni el aviso al final de la lista. No cambia la comisión, el saldo ni cuándo se aparta.
