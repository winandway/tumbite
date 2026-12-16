## C-ATRAS-NO-RECHAZA · el botón atrás de Android ya no rechaza la oferta (15 dic 2026, emergencia de Guayana por Gerencia) — todos los países · Driver Android

- **Qué se rompía:** en Puerto Ordaz se perdieron viajes: un conductor que tocaba «atrás» para salir de la hoja rechazaba la oferta sin saberlo (5 rechazos de unos 10 segundos de un mismo conductor en un día; diagnóstico en las notas de Gerencia `guayana-15dic-diagnostico.md`).
- **Causa real:** `HojaOferta` (`packages/movil/src/HojaOferta.tsx`) pasaba `onRequestClose={alCerrar}` y las dos ofertas (`viajes/OfertaViaje.tsx` y `grandes/Oferta.tsx`) le daban `alCerrar={rechazar}`.
- **Qué se hizo:** como el mercado, mientras la oferta está viva atrás no hace nada (`atrasNoHaceNada`); se acepta o se rechaza con su botón, o vence sola. Aviso a conductores `novedad-2026-12-15-atras-no-rechaza`.
- **Prueba:** `packages/movil/src/atrasNoRechaza.test.ts`, vista en rojo con el código anterior.
- **Qué NO tocar:** no volver a darle a la hoja de la oferta una función que rechace o cierre al tocar atrás.
