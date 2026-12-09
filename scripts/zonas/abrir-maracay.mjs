// C-ZONA-MARACAY (9 dic 2026, Richard por Gerencia) — Venezuela. Abre la zona de Maracay (estado Aragua)
// con el mismo guion y el mismo plan que Valencia, con Valencia como zona modelo y los datos de
// apps/servidor/src/zonas/datosMaracay.ts. Idempotente: correrlo dos veces no duplica nada.
//
// Uso (Node 24 o más nuevo):
//   node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/zonas/abrir-maracay.mjs --ensayo
//   AUTORIZACION_RICHARD="…" node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/zonas/abrir-maracay.mjs
//   (activación con su Gerente, el día que se nombre: «activar --celular +58…», como en Valencia)
await import('./abrir-valencia.mjs');
