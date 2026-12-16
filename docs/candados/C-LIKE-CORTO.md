## C-LIKE-CORTO, C-ENVIO-SIN-SILENCIO, C-TECLADO-NO-TAPA, C-BLOQUE-EN-LA-APP, C-MOSAICO-UNA-LINEA y C-LETRA-NO-BLACK (31 oct 2026, Richard en TestFlight) — todos los países

- **C-LIKE-CORTO:** cancelar cualquier viaje o envío fallaba con «LIKE or GLOB pattern too complex»: D1 no acepta patrones LIKE de más de 50 caracteres y el de las reservas medía 60. Se compara comienzo y final de la referencia. Prueba `apps/servidor/src/likeCorto.test.ts`.
- **C-ENVIO-SIN-SILENCIO:** «Enviar» no hacía nada: la casilla de prohibidos (que parecía un botón) no estaba marcada y el aviso salía arriba, fuera de la vista. Ahora es una casilla de verdad y el aviso sale junto al botón.
- **C-TECLADO-NO-TAPA:** las pantallas con formularios suben la casilla activa sobre el teclado y lo esconden al deslizar.
- **C-BLOQUE-EN-LA-APP:** «Bloque de logística» abre `/business` dentro de la app (qué es Divoox Flex, cuatro pasos y el registro en la misma app).
- **C-MOSAICO-UNA-LINEA / C-LETRA-NO-BLACK:** con la letra grande del iPhone, «Deliverie-s» se partía; el nombre va en una línea y se achica. La app del cliente deja la letra «Black» (900) y «Heavy» (800): máximo «Bold» (700), como Uber Eats y DoorDash.
- **Prueba:** `packages/compartido/src/clienteEnviosTestflight.test.ts` (comprobada en rojo).
