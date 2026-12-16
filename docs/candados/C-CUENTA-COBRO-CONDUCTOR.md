## C-CUENTA-COBRO-CONDUCTOR — el conductor carga en su app dónde le pagan (19 nov 2026) — Perú y Venezuela

- **Qué pasaba:** `POST /datos/repartidor/cuentas-cobro` existía, pero ninguna pantalla de Driver lo usaba: solo pruebas y guiones. Un conductor no tenía cómo cargar su pago móvil, su Yape ni su Plin.
- **Arreglo:** `apps/repartidor/src/cobros/CuentaCobro.tsx` (tarjeta «Dónde te pagan los pasajeros» en Ganancias): billetera según el país, titular, celular, contraseña de Divoox para guardar, borrador que no se pierde, y el estado «En uso» o «entra en uso a las 24 horas». El servidor valida un celular peruano para Yape y Plin.
- **Cómo se comprueba:** `apps/repartidor/src/cobros/logica.test.ts`, `motoPeru.test.ts` (C-CUENTA-COBRO-CONDUCTOR) y las capturas `recorrido-peru-driver-cuenta-cobro*-es.webp`.
- **Qué NO tocar:** la contraseña al guardar y las 24 horas de espera (protegen contra el robo de la cuenta); la contraseña nunca se guarda en el borrador.
