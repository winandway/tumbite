## C-CONFIG-CON-DESTINO · cada clave de configuración tiene su destino al mudar un estado (1 ene 2027, antes de mudar Carabobo) — Venezuela · servidor

- **Qué se rompió:** Al estado le faltaban los porcentajes de los Gerentes, los topes de saldo y las marcas de reparaciones ya hechas (se habrían repetido). No llegó a producción: los estados siguen apagados.
- **Causa real:** La lista de lo que se replica se escribía a mano y las claves nuevas no se apuntaban.
- **Qué se hizo:** `clavesDeConfig.ts` y `CONFIG_GLOBAL`: cinco grupos; la mudanza copia las marcas antes que las cuentas y los pedidos por ciudad pasan al reloj de su estado.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `clavesDeConfig.test.ts` lee el código y exige cada clave en UNA lista.
- **Qué NO tocar:** Una marca de «ya se hizo» nunca va en las de cada base sin pensarlo: repetiría el trabajo.
