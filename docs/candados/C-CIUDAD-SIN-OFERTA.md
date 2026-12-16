## C-CIUDAD-SIN-OFERTA · la ficha no inventa «un requisito del equipo» cuando lo que falta es abrir su ciudad (13 dic 2026, fallo real: Guacara) — todos los países · servidor

- **Qué se rompió.** Un conductor de una ciudad donde solo está abierta Comida y no hay ningún comercio (así nace una ciudad nueva), con todo aprobado y desconectado, salía «Le falta 1 paso · aprobar un requisito de su servicio · el equipo». No había nada que aprobar. En producción: 11 conductores (Guacara, Caja Seca, Barquisimeto, Caracas).
- **Causa real.** `queTeFalta` preguntaba por la vista del reparto, que exige estar conectado. Al desconectado no se le nombraba ninguna falta y la barra ponía su último recurso, «requisitos».
- **Qué se hizo.** `apps/servidor/src/queTeFalta.ts`: al que no es elegible se le pregunta qué recibiría con solo conectarse (`veredictoTrabajo`, la regla única). Si es solo Comida y su ciudad no tiene comercios, la falta es `sin_restaurantes` (paso «zona»: «abrir el servicio en su ciudad»).
- **Cómo comprobar.** `npx vitest run apps/servidor/src/rutas/servicioSinOferta.test.ts`. Vista en ROJO el 13 dic: sin la pregunta, las faltas eran solo `desconectado`, igual que en producción.
- **Qué NO tocar.** No volver a calcular esto con la vista `conductores_elegibles` a secas (lleva «conectado»).
