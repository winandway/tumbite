## C-SIN-CALLEJON — de «Crear cuenta» siempre se vuelve a «Entrar» (19 nov 2026, orden de Richard) — todos los países

- **Qué pasaba:** en Driver, desde «¿Eres nuevo?» se llegaba a «Crear cuenta» y no había cómo volver a «Entrar»: el único enlace estaba al final del formulario, debajo del teclado.
- **Arreglo:** una sola pieza (`packages/movil/src/VolverAEntrar.tsx`) para toda pantalla de antes de entrar de las tres apps: flecha «Volver a entrar» arriba, enlace «¿Ya tienes cuenta? Entrar» arriba y al final, botón atrás de Android y deslizar desde el borde en iPhone. Cada modo guarda su borrador (`app-entrar`, `app-registro`): ir y volver no pierde lo escrito.
- **Pruebas (vistas en rojo):** `packages/compartido/src/candadoPantallasDeEntrada.test.ts` y `e2e/recorrido/pantallasDeEntrada.spec.ts`.
