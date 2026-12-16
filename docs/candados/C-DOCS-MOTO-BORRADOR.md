## C-DOCS-MOTO-BORRADOR (30 oct 2026) — todos los países

- Las guías públicas de Moto (pasajero: pedir, pagar/cancelar/propina, seguridad; conductor: conducir, descanso y seguridad) están escritas en español e inglés en `apps/panel/src/sitio/docs/borradores/moto.ts`, FUERA de `DOCS`.
- **Para publicarlas** el día que Richard encienda Moto: agregar `BORRADORES_MOTO[idioma].pasajero` a la sección «ordering» y `.conductor` a «drivers» en `guias.ts`, tomar las capturas reales y quitar la prueba de «todavía no están publicadas».
- **Prueba:** `borradores.test.tsx` (completas en los dos idiomas, sin publicar, sin nada interno).
