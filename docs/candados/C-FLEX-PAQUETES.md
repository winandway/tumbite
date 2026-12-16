## C-FLEX-PAQUETES · Custodia con máquina de estados en la base y eventos inmutables

- Qué: `transiciones_paquete` + disparador `paquetes_transicion_valida` (la base rechaza cualquier salto); el código lo repite con `puedeTransitar` (`packages/compartido/src/flex.ts`, la misma tabla). Cada evento lleva `idempotencia UNIQUE` y no se puede editar ni borrar. Crear un envío con N paquetes y sus eventos «creado» es un solo `batch`. Códigos opacos (`DVX` + 10 letras; etiqueta de 12 letras; alfabeto sin 0/O/1/I/L). El seguimiento público solo da estado y fechas.
- Candado: `flex.test.ts` («la custodia sigue la máquina de estados…», «crea un envío con varios paquetes…»), `packages/compartido/src/flex.test.ts`.
