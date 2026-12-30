## C-DESTINO-SIN-CORRECTOR · El teléfono no cambia lo que la persona escribe en «¿A dónde vas?» (30 dic 2026, encontrado al ensayar el video para Apple) — todos los países · app Divoox

- **Qué se rompió:** con el teclado en inglés, el corrector del iPhone cambiaba «Sambil Valencia» por «Symbol Valencia». La app contestaba que no encontraba el lugar, o proponía lugares de España. Visto dos de dos veces en el simulador, también escribiendo palabra por palabra.
- **Causa real:** la casilla de `apps/cliente/src/viajes/BuscarDestino.tsx` (destino y recogida de Moto y Carro) no apagaba el corrector. `CampoDireccion` y `SelectorLugar` sí lo apagan.
- **Qué se hizo:** `autoCorrect={false}` y `spellCheck={false}` en esa casilla.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `npx vitest run apps/cliente/src/viajes/casillaSinCorrector.test.ts`. A mano: iPhone en inglés, escribir «Sambil Valencia Carabobo» y ver que queda igual.
- **Sin resolver:** escribiendo de golpe a velocidad de máquina, la casilla perdió letras una de tres veces («Twelve Oaks Mall Novi» quedó en «Twelve Oaks»). No se ha visto con una persona escribiendo.
- **Qué NO tocar:** no volver a encender el corrector en una casilla de lugar.
