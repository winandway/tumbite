## C-ESTADO-DISPONIBILIDAD-MEDIDA · el porcentaje solo sobre lo medido y diciendo desde cuándo (16 dic 2026, Gerencia) — todos los países · servidor y web pública

- **Qué pasaba:** recién publicada la medición, cada servicio decía «100.00 % disponible» al lado de 90 barras de las que 89 eran grises (sin datos). Eso es presumir.
- **Qué se hizo:** `diasDe` (`apps/servidor/src/estadoPublico.ts`) devuelve `medidoDesde` (primer día con medición o incidente registrado) y deja `disponibilidad` en null mientras haya menos de 24 horas observadas (`MINUTOS_PARA_DISPONIBILIDAD`). La página dice «100 % · medido desde el 16 dic» o, sin 24 horas, «Midiendo desde el 16 dic» sin porcentaje. Referencia: githubstatus.com (Statuspage) marca «No data exists for this day» en los días sin datos (evidencia REA `docs/investigaciones-rea/evidencia-rea-2026-12-16-githubstatus-disponibilidad.json`).
- **Cómo comprobar (visto en ROJO):** `npx vitest run apps/servidor/src/estadoPublico.test.ts apps/panel/src/sitio/Estado.test.tsx -t DISPONIBILIDAD`.
- **Qué NO tocar:** no volver a mostrar un porcentaje sin decir desde cuándo se mide, ni con menos de 24 horas observadas.
