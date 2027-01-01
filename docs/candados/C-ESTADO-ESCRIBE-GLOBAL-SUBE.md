## C-ESTADO-ESCRIBE-GLOBAL-SUBE · lo que un estado cambia de la configuración nacional llega a la central (1 ene 2027, antes de mudar Carabobo) — Venezuela (cualquier estado encendido) · servidor

- **Qué se rompió:** El Gerente aprobaba un precio desde la base de su estado y, al minuto, la réplica lo devolvía al viejo; un regalo con el cupo lleno volvía a encenderse. No llegó a producción: los estados siguen apagados.
- **Causa real:** La réplica manda de la central al estado y nadie subía lo escrito en el estado.
- **Qué se hizo:** `subeALaCentral.ts` y la envoltura de `conTopesEnLaCentral` (`celdas.ts`): la escritura corre en el estado y solo las columnas que cambiaron suben a la central, si la central todavía tenía el valor de antes.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `estadoEscribeGlobal.test.ts`; sin la subida, la central se queda con el precio viejo.
- **Qué NO tocar:** El esquema y las semillas usan `baseSinSubir`; la réplica usa la base tal cual.
