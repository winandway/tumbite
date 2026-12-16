## C-DOCS-MOTO · Guías de Moto publicadas con capturas reales (13 nov 2026) — Venezuela

- **Capturas:** `node scripts/recorrido/capturas-moto-venezuela.mjs` contra el servidor local del recorrido (`node scripts/recorrido/preparar.mjs` y el servidor en 8790) toma 24 originales en `docs/capturas/recorrido/moto-ve-*.png` (Driver, cliente y panel, es/en). Las WebP de Docs están en `apps/panel/public/docs/recorrido-moto-ve-*.webp`. La del pasajero que pide se recorta por arriba (el aviso del borrador, porque en local no hay buscador de direcciones).
- **Publicadas** (`GUIAS_MOTO` en `borradores/moto.ts`, sumadas en `guias.ts`): ride-moto, ride-moto-pago, drive-moto, drive-moto-alta, drive-moto-saldo. Dicen que Moto se abre ciudad por ciudad; sin «Pronto». Las de seguridad siguen en `BORRADORES_MOTO`.
- **Prueba:** `guiasMoto.test.ts` (3): tres o más capturas que existen, la frase de disponibilidad, nada interno.
