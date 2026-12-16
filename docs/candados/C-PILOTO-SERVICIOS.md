## C-PILOTO-SERVICIOS (30 oct 2026) — todos los países

- **Qué es:** un servicio encendido «solo piloto» en una ciudad (`servicios_piloto`). Los participantes lo ven «disponible» en `/datos/servicios` y pueden usarlo (Tiendas y viajes de Envíos); el público y quien no está en el piloto lo siguen viendo «muy pronto». Solo `SERVICIOS_PILOTO` (Envíos, Mercado, Farmacia, Licores, Más): **Moto y Carro no**, porque llevan pasajeros y esperan lo legal y el seguro (409 si se intenta).
- **Ojo:** `/datos/servicios` con sesión responde `private, no-store`: la lista es de esa persona y no puede quedar en la caché compartida.
- **Candado:** `piloto.test.ts` (participante sí, otro cliente y visitante no, Tiendas 200/404, apagar lo cierra, Moto y Carro rechazados) y `SuperPiloto.test.tsx` (la casilla manda el cambio).
