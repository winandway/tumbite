## C-ZONA-MARACAY · Maracay se abre como Valencia (8 dic 2026, Richard por Gerencia) — Venezuela

- **Qué se hizo:** `apps/servidor/src/zonas/datosMaracay.ts` (id `VE-ARA-MARACAY`; polígono real de Girardot, Mario Briceño Iragorry, Francisco Linares Alcántara, Santiago Mariño y Libertador con `node scripts/zonas/poligono-valencia.mjs --maracay`; sectores con su punto real de Google Places; moneda, servicios, tarifas, bandas y cupos de Valencia: el modelo es `VE-CAR-VALENCIA`). Se abre con el mismo guion: `node scripts/zonas/abrir-valencia.mjs --zona maracay --ensayo` y, con la autorización, sin `--ensayo`.
- **Cómo comprobar:** `npx vitest run apps/servidor/src/zonaValencia.test.ts` (C-ZONA-MARACAY: idempotente, mismos servicios que Valencia, cada sector en su zona y la activación con el celular de José le agrega la zona).
- **Qué NO tocar:** el polígono de Maracay no debe pisar el de Valencia (la prueba revisa los sectores de las dos).
