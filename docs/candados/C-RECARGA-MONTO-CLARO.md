## C-RECARGA-MONTO-CLARO · Quien ya pagó sabe qué le falta para enviar su recarga (30 dic 2026) — países con pago móvil

- **Qué se rompió:** un conductor que ya había pagado no podía mandar su recarga. La captura subía bien, pero faltaba el monto en dólares (o estaba fuera del rango) y la app solo decía «Desde $2,00 hasta $100,00». Esa casilla queda arriba, fuera de la vista desde el botón. Además, mientras se leía la captura (hasta unos 24 segundos) toda la pantalla quedaba bloqueada.
- **Qué se hizo:** al tocar «Enviar» sin un monto válido sale la casilla del monto ahí mismo, con su motivo en palabras: falta, es menos del mínimo, o parece escrito en bolívares (`recargaFalta.ts`). La captura queda lista apenas sube; leerla solo sugiere datos y ya no traba el envío. Si se cambia la foto, la lectura de la anterior se descarta.
- **Cómo comprobar:** `npx vitest run --coverage=false apps/repartidor/src/grandes/recargaFalta.test.ts` y el caso «C064» de `e2e/recorrido/billeteraEmulador.spec.ts`. Visto en ROJO: con la pantalla anterior falla la prueba de la lectura.
- **Qué NO tocar:** no volver a esperar la lectura para dar por lista la captura; no decir solo los límites cuando falta el monto; no aceptar montos fuera del rango (el servidor sigue mandando).
- **Falta:** llega a los conductores con la próxima versión de Driver.
