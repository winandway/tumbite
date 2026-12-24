## C-AVISO-LLEGADA-NO-SE-PEGA · «Llegada registrada» se ve solo mientras el conductor está en el restaurante (24 dic 2026, visto al hacer las capturas de Driver) — todos los países · Driver, Comida

- **Qué se rompió:** el aviso verde «Llegada registrada. El restaurante ya sabe que estás aquí» se quedaba durante toda la entrega y hasta en la Billetera, con el pedido ya entregado.
- **Causa real:** el texto se guardaba en `aviso` y nada lo quitaba al recoger, al entregar ni al cambiar de pestaña.
- **Qué se hizo:** `avisoSigueValiendo` (`apps/repartidor/src/avisoLlegada.ts`) decide si se pinta: solo en el inicio, con llegada registrada y sin haber recogido. Los demás avisos no cambian.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `npx vitest run apps/repartidor/src/avisoLlegada.test.ts`.
- **Qué NO tocar:** `confirmacion` en `Inicio.tsx` siempre pasa por esa función.
