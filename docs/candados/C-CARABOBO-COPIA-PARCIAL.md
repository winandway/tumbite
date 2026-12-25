## C-CARABOBO-COPIA-PARCIAL · 22 de diciembre de 2026

La revisión 293793d149 aceptaba el cambio de directorio tras copiar solo una parte de los datos. Una interrupción tras la primera página de mensajes permitió reproducir el fallo. Se trasladó localmente el control del piloto manteniendo los campos de llamadas de la rama principal. El motor exige verificar la copia antes de avanzar, comprueba las lecturas y contrasta movimientos aunque dos saldos netos coincidan. Preservar las comprobaciones antes de retirar datos y la secuencia de directorio y sesiones.

El ensayo en apps/servidor/src/caraboboSintetico.test.ts debe rechazar el cambio prematuro, reintentar copia y verificación, restaurar y revertir con integridad. ENSAYO_VE_25=1 incluye los 25 destinos regionales. Las pruebas en mudanza.test.ts cubren movimientos concurrentes y lecturas incompletas. La primera revisión se localiza con git log --diff-filter=A -- docs/candados/C-CARABOBO-COPIA-PARCIAL.md.

Solo para validación local. La [conciliación de residencia](../CONCILIACION-CARABOBO-22.md) es un control operativo independiente. No autoriza el corte ni sustituye comprobar los destinos físicos antes de una migración.
