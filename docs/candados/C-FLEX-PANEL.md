## C-FLEX-PANEL · Panel de empresa en /panel/business

- Qué: `apps/panel/src/panel/flex/*` (es/en; móvil y escritorio); toda creación manda `Idempotency-Key` (`crear()` en `apps/panel/src/panel/api.ts`); el menú se arma con los permisos que declara el servidor; los formularios usan `useBorrador`; etiquetas con QR (`qrcode`) y Code 128 propio (`barrasCode128`) imprimibles; la billetera es «próximamente» sin saldos ni botones.
- Candado: `apps/panel/src/panel/flex/PanelEmpresa.test.tsx`. Visto en pantalla el 27 oct 2026 (capturas en `docs/capturas/flex/`).
