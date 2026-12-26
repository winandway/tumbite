# Diseño aprobado de Camiones

`referencia.json` guarda la demostración que Richard aprobó el 26 dic 2026, pantalla por pantalla:

- `textos`: lo que se lee, en orden y palabra por palabra. Salió de la demostración, no de la app.
- `piezas`: las piezas de la pantalla, en orden (tarjetas, franja, avisos, botones).
- `fuera`: lo que la app todavía no puede mostrar, con su motivo y el dato que falta.
- `enSuLugar`: la parte de una frase de `fuera` que sí se muestra.
- `anadidos`: lo que Richard pidió después de aprobar.

La única diferencia libre es la foto: donde la demostración tiene un dibujo va la foto real.

Lo comprueban `apps/cliente/src/camiones/disenoAprobado.test.ts` y
`apps/repartidor/src/camiones/disenoAprobado.test.ts` (candado C-CAMIONES-DISENO-APROBADO). Si una
prueba falla, se corrige la app. Este archivo solo cambia cuando Richard aprueba otro diseño, o para
quitar algo de `fuera` cuando la app ya lo muestra.
