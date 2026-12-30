## C-DESTINO-SIN-CORRECTOR · El teléfono no cambia lo que la persona escribe en «¿A dónde vas?» (30 dic 2026, encontrado al ensayar el video para Apple) — todos los países · Divoox, Driver y Merchant

- **Qué se rompió:** con el teclado en inglés, el corrector del iPhone cambiaba «Sambil Valencia» por «Symbol Valencia». La app contestaba que no encontraba el lugar, o proponía lugares de España. Visto dos de dos veces en el simulador, también escribiendo palabra por palabra.
- **Causa real:** la casilla de `apps/cliente/src/viajes/BuscarDestino.tsx` (destino y recogida de Moto y Carro) no apagaba el corrector. `CampoDireccion` y `SelectorLugar` sí lo apagan.
- **Qué se hizo:** el corrector queda apagado en la casilla del destino; en `Campo` (`packages/movil/src/ui.tsx`), en toda casilla de una sola línea; y en las casillas sueltas de nombres, buscadores y códigos de las tres apps. Los textos libres (chat, notas, motivos) lo conservan.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `npx vitest run apps/cliente/src/viajes/casillaSinCorrector.test.ts packages/movil/src/casillasSinCorrector.test.ts`. A mano: iPhone en inglés, escribir «Sambil Valencia Carabobo» y ver que queda igual.
- **Falta:** la web pública (`CampoDireccion` y `ElegirPunto` del panel) no apaga el corrector de Safari. Es un módulo congelado y va aparte.
- **Sin resolver:** escribiendo de golpe a velocidad de máquina, la casilla perdió letras una de tres veces («Twelve Oaks Mall Novi» quedó en «Twelve Oaks»). No se ha visto con una persona escribiendo.
- **Qué NO tocar:** no volver a encender el corrector en una casilla de lugar.
