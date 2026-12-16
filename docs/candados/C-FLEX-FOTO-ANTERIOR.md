## C-FLEX-FOTO-ANTERIOR (30 oct 2026) — todos los países

- **Qué es:** como Amazon Flex: `GET …/conductor/rutas/:rutaId/paradas/:paradaId/foto-anterior` devuelve la foto de la última entrega hecha en la misma dirección (misma empresa, parada entregada, foto no purgada), solo durante la ruta en curso del propio conductor; sin entrega previa, 404. En Driver, la tarjeta de la parada la muestra como «Entrega anterior en esta puerta».
- **Candado:** `flexRutas.test.ts` («en la misma dirección muestra la foto de la entrega anterior; sin entrega previa, nada»).
