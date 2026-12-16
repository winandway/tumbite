## C-ENVIOS (30 oct 2026) — todos los países (solo en pruebas)

- Ficha REA: `docs/investigaciones-rea/2026-10-30-envios.md` (Uber Courier como visitante: «tan fácil como pedir un viaje», seguimiento en vivo y PIN de entrega).
- Envíos va SOBRE EL MOTOR DE VIAJES (no sobre Flex): la operación es de tipo «envio_paquete» y el viaje lleva su paquete en `envios_persona` (qué es, valor declarado, quién recibe, PIN de entrega, foto, recogido y entregado). OJO: el nombre `paquetes_envio` ya es un índice de Flex; no reutilizarlo.
- Al pedir: paquete obligatorio, valor ≤ `valorMaximo` de la tarifa de la ciudad (sin él, 100 en la moneda local), celular válido de quien recibe y «no envío nada prohibido». Sin código al recoger (`pin_requerido = 0`). Quien recibe recibe por mensaje el enlace en vivo y su PIN (Twilio; sin Twilio, el que envía ve el PIN en su app para pasárselo).
- Conductor: sin la foto del paquete no sale (`/conductor/operaciones/:id/foto-paquete`); sin el PIN de quien recibe no entrega (5 intentos). `revisarPaquete` en `rutas/viajes.ts`.
- Un envío y un viaje del mismo cliente no se mezclan: `/datos/viajes/actual?servicio=envios`.
- Apps: pasajero (la pantalla de viajes con `servicio=envios`, formulario del paquete y PIN visible) y Driver (foto y PIN). Panel: tarifa de Envíos con su valor máximo.
- **Prueba:** `apps/servidor/src/rutas/envios.test.ts` (rojo comprobado quitando la revisión del paquete).
- **Falta:** guías de Docs de Envíos (se escriben como borrador, igual que Moto) y las decisiones de Richard (valor máximo real, seguro del paquete, precio).
