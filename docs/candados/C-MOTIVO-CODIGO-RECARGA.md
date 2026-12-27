## C-MOTIVO-CODIGO-RECARGA · la casilla del código de recarga dice por qué no entró (27 dic 2026, Richard por Gerencia) — todos los países · servidor

- **Qué se rompió:** quien escribía un código en «Código de recarga» y no entraba leía siempre «Ese código no sirve o ya se usó», aunque el código estuviera anulado, fuera de otra moneda o no fuera de recarga.
- **Causa real:** `canjearCodigo` daba el mismo mensaje para todos los casos.
- **Qué se hizo:** `motivoDeNoCanje` (`apps/servidor/src/internacional/recargas.ts`) dice si el código fue anulado, si es de otra moneda o si no existe como código de recarga, y recuerda que esa casilla es solo para los de un punto de venta. Ya usado, de otro país con la misma moneda o de un punto desactivado conservan el mensaje de siempre. Solo cambia el texto: ni saldos, ni montos, ni validaciones. Las Driver instaladas lo muestran sin actualizar.
- **Contra adivinar:** el motivo se mira después de contar el intento fallido y el tope por hora es el mismo. Nunca dice cuál es la otra moneda, el monto, el punto ni quién lo tiene, ni si un código inexistente es de otra cosa.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `npx vitest run apps/servidor/src/internacional.test.ts -t C-MOTIVO-CODIGO-RECARGA`.
- **Qué NO tocar:** no mirar el motivo antes de contar el intento; no agregar datos del código al mensaje.
