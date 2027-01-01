## C-VUELTA-CON-COMISIONES · la vuelta atrás trae también la comisión de Divoox (1 ene 2027) — Venezuela · servidor

- **Qué se rompió:** en el ensayo de Carabobo en la nube, después de los primeros viajes cobrados en el estado, la vuelta atrás se paró en su verificación con «Conciliar los libros antes de retirar más filas». La salida de emergencia no servía justo cuando hace falta. No se perdió ni se cambió ningún dato.
- **Causa real:** la comisión y la tarifa de cada viaje se anotan en `libro` a nombre de la plataforma, que no es una cuenta de persona. El plan de la vuelta las llevaba, pero el control del dinero solo contaba asientos de las personas mudadas y las cantidades no cuadraban.
- **Qué se hizo:** `controlRetirada` cuenta los asientos de las cuentas y los del plan. En la vuelta exige además que no quede en el estado ningún asiento propio fuera del plan.
- **Cómo comprobar (vista en ROJO con el código anterior):** `vueltaConComisiones.test.ts`, y en la vista previa `ensayo-estado.mjs` y el viaje de Valencia antes de `vuelta`.
- **Qué NO tocar:** ningún ensayo de vuelta vale si antes no hubo viajes cobrados con el estado encendido.
