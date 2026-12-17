## C-STRIPE-AVISO-YA-BORRADO · borrar un aviso de Stripe que otra vista previa ya borró cuenta como hecho (16 dic 2026, sesión DevEx por orden de Gerencia: medir la vista previa en rojo) — todos los países · vistas previas por rama

- **Qué se rompió:** la vista previa de fase-devex-deslizar-ocupado (corrida 49749364756) cayó al abrirse, sin probar nada: «Stripe (prueba) DELETE /webhook_endpoints/we_1UnCqx…: No such webhook endpoint».
- **Causa real:** dos vistas previas se abrieron con dos minutos de diferencia y las dos podaron los mismos cuatro avisos viejos. La primera los borró (08:08:45 UTC) y la segunda (08:10:50) recibió «ya no existe» y lo trató como error.
- **Qué se hizo:** todo borrado de avisos pasa por `borrarAviso()`. Si Stripe contesta 404 o `resource_missing` (`avisoYaBorrado()` en `reglas.mjs`), lo dice en el registro y sigue. Cualquier otro error sigue tumbando la vista previa.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `npx vitest run apps/servidor/src/vistaPreviaAvisos.test.ts -t "C-STRIPE-AVISO-YA-BORRADO"` (las dos pruebas fallan sin el arreglo).
- **Qué NO tocar:** no volver a un DELETE suelto; no tragarse otros errores de Stripe.
