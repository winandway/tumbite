## C-CALCULADORA: la calculadora pública (13 oct 2026)

- **Qué es:** la página «Calculadora» del sitio (inglés en «/calculator», español en «/es/calculator») con cuatro pestañas: restaurante, repartidor, cliente y franquicia. La pestaña va en el «#» de la dirección para poder compartirla.
- **De dónde salen los números:** `packages/compartido/src/calculadora.ts` usa la misma `calcularPedido` de la app y `COMPETENCIA` de `competencia.ts`; los supuestos del mercado con su fuente están en `SUPUESTOS_MERCADO` y en `docs/MODELO-DE-DINERO.md`. Si cambian los precios en la app, la calculadora cambia sola.
- **Candados:** `calculadora.test.ts` (las cuentas: con 10.000 de ventas quedan 9.250 / 8.500 / 8.000; ciudad de ejemplo de 10.000 habitantes) y `apps/panel/src/sitio/Calculadora.test.tsx` (la página abre en las dos lenguas, tiene cuatro pestañas y cambia de pestaña; comprobado en rojo quitando la ruta). `Pie.test.tsx` exige que el enlace del pie lleve a una página que existe.
- **Qué NO tocar:** el aviso de que son proyecciones y no promesas, la línea de que la parte del franquiciado se acuerda por contrato, y las fuentes al pie de la página.
