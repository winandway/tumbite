## C-LISTAS-MAS-NUEVO-ARRIBA · Clientes y Repartidores del más nuevo al más viejo, con «Nuevo hoy» (1 dic 2026, Richard por Gerencia) — todos los países

- **Qué pasó.** En la lista de Clientes arriba salía una cuenta del 23 nov y los del 1 dic quedaban abajo: la lista ordenaba por el número interno de la cuenta (y Repartidores por su código), no por la fecha.
- **Qué se hizo.** `GET /admin/clientes` y `GET /admin/repartidores` ordenan por `creado_en DESC, id DESC`; la página siguiente se pide con «fecha|id» (`despuesPorFecha` en `rutas/superadmin.ts`). Las cuentas creadas hoy, en la hora de quien mira, llevan «Nuevo hoy» (`NuevoHoy.tsx`), también en la pantalla de clientes nuevos. Comercios ya iba con los pendientes primero y luego del más nuevo al más viejo: no se tocó.
- **Candados.** `rutas/listasMasNuevo.test.ts` (rojo comprobado con el orden viejo), `NuevoHoy.test.tsx`.
- **Qué NO tocar.** No volver a ordenar estas listas por id ni por código.

- **Añadido (1 dic 2026, noche).** En vivo, dos clientes confirmados salían «le llega en el próximo minuto» y no les iba a llegar: el regalo de Ciudad Guayana llenó su tope de 24 horas y el regalo para todas las cuentas usó su presupuesto. Ahora `bonoDe` (`clientesNuevos.ts`) solo dice «en camino» si el de todas las cuentas todavía cabe; si no, «no le llega solo» con el motivo (`tope_ciudad`). La fecha del regalo va en la hora de quien mira, como el alta. Prueba en rojo en `rutas/clientesNuevos.test.ts`.
