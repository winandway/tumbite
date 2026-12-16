## C-CONTRATO-APPS (2 nov 2026, CON-1) — todos los países

- **Qué se rompió:** «Equipo» cerraba la app del restaurante: la pantalla esperaba una lista y el servidor manda `{ equipo, miRol }`. Nadie lo notó porque cada lado tenía su prueba por separado.
- **Candado:** `apps/servidor/src/rutas/contratoAppsTodas.test.ts` lee el código de las tres apps, toma cada `api.pedir<…>('GET', '/datos/…')` con dirección fija, la llama con una cuenta del rol de la app (el restaurante ya creado) y exige las llaves obligatorias del tipo, o una lista si el tipo es una lista. Hoy cubre unas cuarenta lecturas.
- **Comprobado en rojo:** devolviendo la app al tipo viejo (`Miembro[]`) y cambiando una llave del tipo, la prueba falla con el archivo y la dirección.
- **No tocar:** si una pantalla nueva lee con variables en la dirección, no entra; para esas se escribe su prueba propia (como `contratoApps.test.ts`).

- **C-APP-SIN-CIERRES, 2 nov (CON-3):** en Superadmin → Resumen → errores, el selector «Origen» separa el servidor de cada app, y cada fallo de app se ve como «App restaurante · /equipo». Prueba en `apps/panel/src/panel/Superadmin.test.tsx` (C-ERRORES-VISIBLES), comprobada en rojo sin el cambio.
- **C-CONTRATO-APPS, 2 nov (CON-4):** la misma prueba recorre el panel web; como el panel no dice el rol de cada pantalla, prueba con superadmin, restaurante, repartidor y cliente y vale la primera que entra. Comprobado en rojo cambiando la llave de los errores del superadmin.
