## C-FLEX-KPI · Indicadores sin dinero y sin inventar

- Qué: `GET …/operaciones` (`flex/operaciones.ts`): «a tiempo» solo sobre entregas con ventana (si no hay, `null`, nunca 100 %); duración medida, no estimada; ningún campo de dinero. Pantalla «Operación» en el panel.
- Candado: `flexFase3.test.ts` y `PantallasFase3.test.tsx`.
