## C-FICHA-ESTADOS-CON-COLOR · Verde lo hecho, rojo lo del equipo, gris lo del conductor (Richard, 25 nov 2026) — todos los países · panel

- **Qué se hizo:** pieza única `apps/panel/src/panel/diseno/EtiquetaEstado.tsx` (`tonoFicha(estado, quien)` sobre la `Insignia` de siempre; el verde es el de éxito). Usada en identidad, papeles, vehículo activo, habilitación, KYC de la ficha y la tarjeta de papeles (`en_revision` = equipo, rojo; pendiente o por enviar = conductor, gris).
- **Cómo se comprueba:** `fichaConductor.test.tsx` (pieza y ficha: identidad y licencia en verde, papel por revisar en rojo). **Visto en ROJO** con el tono de la tabla vieja.
