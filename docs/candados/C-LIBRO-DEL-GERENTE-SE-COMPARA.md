## C-LIBRO-DEL-GERENTE-SE-COMPARA · la mudanza compara el libro del Gerente por su ficha (1 ene 2027) — Venezuela · servidor

- **Qué se rompió:** en el ensayo de Carabobo en la nube, la verificación se trancó con «Conciliar los libros antes de retirar más filas». Con un Gerente que haya vendido saldo, habría pasado igual en producción.
- **Causa real:** `agente_libro` va por el id de la ficha (`agentes`) y la verificación lo buscaba con el id de la cuenta (`usuarios`): encontraba cero filas donde el plan llevaba las suyas. Además, ese libro nunca se había comparado de verdad.
- **Qué se hizo:** `LIBROS_DE_DINERO` dice de qué tabla son los dueños (`duenos`); saldos, asientos y retirada usan esos ids.
- **Cómo comprobar (vista en ROJO quitando `duenos`):** `libroDelGerente.test.ts`.
- **Qué NO tocar:** un libro nuevo que no vaya por la cuenta declara su `duenos`; la prueba lo exige.
