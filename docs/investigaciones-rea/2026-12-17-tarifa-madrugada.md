# Tarifa de madrugada y la ciudad como núcleo (17 dic 2026) — Venezuela, El Vigía, Moto

Ordenó: Richard (17 dic 2026), por Gerencia. Sus palabras: «En el día $3 y después de las 12 de la
noche 5,25, ponla en 5»; «estos precios tenemos que ajustarlos … de una manera que se actualice en
tiempo real». Candados: C-TARIFA-MADRUGADA y C-TABULADOR-NUCLEO.

## El caso

Moto de «Avenida 15, El Vigía» a «Caño Seco II, La Blanca», a las 00:48 hora de Venezuela. Divoox
cotizó 1,30 $ (1,00 de la ruta «Carreras cortas» + 30 % de noche). La competencia cobró 5,25 $.

## Referencias y evidencia

- [REA] Uber India, página pública de topes de precio (visitante, Chromium 159). Paquete
  `evidencia-rea-2026-12-17-tarifa-madrugada.json`, evidencia `ev_35edf9ae840ed6dac3d8e6a2cb5f7b1608f7b52f794b14ae1608c8023624c2a8`,
  escenario `dea49b4fb3090e41cf4368c829c22eeef0b1e55c25c1736d42674c341414f295`. Observado: la
  franja de noche de 11 PM a 5 AM con un recargo propio (+25 %), aparte de la tarifa de día.
- [DOC] Alcaldía de Bogotá, tarifas vigentes de taxi: recargo nocturno de 8 pm a 5 am (misma
  escena del paquete REA).
- [DOC] Guía federal de agregadores de transporte de India (2025), por búsqueda pública: la tarifa
  puede subir más entre medianoche y las 5 de la mañana que el resto de la noche.
- [OBS] La hoja de la calle de El Vigía (la competencia): 3 $ de día a La Blanca, 5,25 $ después de
  la medianoche.
- [INF] Las plataformas grandes tratan la madrugada como franja propia, más cara que la noche, y la
  cierran a las 5. No podemos ver su regla interna [NV].

## Diagrama

```
cotización ─► ruta de la hoja (exacto: tal cual) ─► franja de la hora de la ciudad
                                                     ├─ día ............ precio de la ruta
                                                     ├─ noche (21–6) ... precio de noche de la ruta, o +30 %
                                                     └─ madrugada (0–5)  precio de madrugada de la ruta,
                                                                         o recargo de madrugada de la ciudad,
                                                                         o la noche
```

## Comparación con Divoox (antes)

- No había madrugada: una sola noche de 21 a 6 con +30 %.
- La ruta más barata que contenía las dos puntas ganaba. Los regresos al casco tienen un círculo de
  llegada de 4 km que se traga La Blanca (Caño Seco II queda a 3,8 km del centro), así que La Blanca
  se cobraba como carrera corta de 1 $ en vez de su ruta de 3 $.
- El precio salía del menor entre la ruta y el calculado por distancia; en muchos destinos se cobraba
  entre 88 y 99 % de la hoja.

## Decisión

1. Madrugada de 0:00 a 5:00 (el estándar de arriba), configurable por ciudad y servicio desde el
   panel («Cómo cobra la ciudad»).
2. Cada ruta puede llevar su precio de madrugada (y de noche). Sin él, el recargo de madrugada de la
   ciudad; sin ninguno, la noche de siempre. Lo de día no cambia.
3. «El grupo que es la ciudad» (núcleo): sus rutas son las carreras cortas dentro del casco. Un
   punto con su propio sector ya no cae en ellas, y los regresos espejo no cuentan como sector.
4. Moto de El Vigía en «hoja tal cual». Todo se enciende y se apaga desde el panel, sin publicar.

## Pruebas de aceptación

- Avenida 15 → La Blanca: 3,00 de día, 5,00 de 0 a 5, 3,90 de 21 a 24 y de 5 a 6.
- Carrera corta dentro del casco: 1,00. La reserva que cambia de franja responde 409.
- `apps/servidor/src/tarifaMadrugada.test.ts`, `packages/compartido/src/tarifaMadrugada.test.ts`,
  `apps/panel/src/panel/CobroCiudad.test.tsx`.
