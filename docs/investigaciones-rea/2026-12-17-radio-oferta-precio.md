# Ficha: hasta qué distancia se ofrece un viaje (C-RADIO-OFERTA-PRECIO)

17 dic 2026 · Richard por Gerencia · todos los países · todos los servicios de viaje y envío (Moto, Carro, Envíos, Carga, Motocarga, Motocarro). La Comida va por su lado y no cambia.

Fuentes públicas completas: `2026-12-17-radio-oferta-fuentes.md`. Evidencia de REA: `evidencia-rea-radio-oferta-2026-12-17.json` (resumen con huellas; el paquete completo, de 26 MB, en `~/Divoox-privado/evidencia-rea/`).

Etiquetas: [REA] evidencia de REA con su huella · [OBS] observación pública · [DOC] documentación publicada · [INF] inferencia · [NV] no verificable.

## 1. El problema

- [DOC, del encargo] 17 dic 2026, producción, solo lectura: viaje de Moto en Valencia, operación `5b218a7c-6208-4153-ae31-5f957eaf8cd7`. Ganancia del conductor: 158 centavos. Se ofreció en cadena a doce conductores entre las 00:42 y las 00:51 UTC; los últimos estaban a 7,7, 8,6, 11,3 y 13,6 km. Nadie lo aceptó y quedó «sin_conductor». La página de estado puso el despacho en rojo unos veinte minutos.
- [DOC, del encargo] Guayana, queja de Richard: un viaje de Unare al centro de Puerto Ordaz, de dos o tres dólares, les llega a conductores en San Félix.
- La lectura directa de la base de producción desde esta sesión la bloqueó el modo automático; no se forzó. Los datos del caso son los del encargo.

## 2. Nuestro despacho antes del arreglo (REA sobre nuestro código)

- [REA] `analyze_javascript_application` sobre el módulo de despacho empaquetado sin minificar (`apps/servidor/src/operaciones.ts` y todo lo que importa): evidencia `ev_c0dac21c…7468f`, artefacto sha256 `ddcfed92…020a`, 862 módulos, 825 665 nodos. `trace_javascript_semantics` desde la propiedad `km` hacia adelante: evidencia `ev_90291d4f…a198`.
- [REA] Lo que muestra el código: `candidatosParaOperacion` filtra con `c.km <= KM_MAXIMO_OFERTA` y `KM_MAXIMO_OFERTA = 15`. Es un número fijo: no mira el precio, ni el largo del viaje, ni el servicio, ni el país, ni cuánto lleva buscando. Los candidatos van del más cercano al más lejano y la oferta pasa de uno en uno (35 s cada uno).
- [REA] Lo mismo en `hayConductorCerca` (lo que la cotización le dice al pasajero) y el llamado de Camila a los desconectados (`llamarConductoresCerca`) no tenía ningún tope de distancia.
- [REA] Reproducción en ejecución del caso de Valencia (servidor local, base SQLite en memoria, cuatro conductores a 7,7, 8,6, 11,3 y 13,6 km, viaje de Moto de 2 km). `inspect_sqlite_database`:
  - Antes (radio fijo de 15 km): `antes.sqlite`, sha256 `fcfa0352…986b`, evidencia `ev_6988fc78…17e8`. La tabla `ofertas_operacion` guardó **cuatro ofertas, a 7,71, 8,62, 11,32 y 13,62 km**, las cuatro rechazadas. El mismo patrón que en producción.
  - Después (la regla nueva): `despues.sqlite`, sha256 `b64ebafd…9bf1`, evidencia `ev_669e0575…2e39`. **Ninguna oferta.**
- Huella del paquete completo de REA: JSON `0f76afa9b001b2d23357b52b7ea9f81bb1fe9065114ab5c79f20cb2ef07a69e6`, comprimido `3986fe08098cbce4dc6f2bb113fb68344b2259f8d77af07abc62362c319477a3`. Cinco registros, cero desconocidos.

## 3. Cómo lo hacen los grandes

- [DOC] Duan et al., ICCCN 2019, con datos de DiDi: el radio máximo de búsqueda es **proporcional al largo del viaje**, y las ampliaciones las corta la espera máxima aceptable.
- [DOC] arXiv 2312.05576: un radio chico deja conductores sin pedidos y uno grande causa recogidas largas; ajustar el radio por zona y hora sube ingresos y cumplimiento.
- [DOC] Uber, Long Pickup Premium: la recogida larga se mide por tiempo hasta la recogida y se paga aparte, con tope por ciudad. Con tarifa por adelantado va dentro del precio. La cifra de minutos no es pública [NV].
- [DOC] Bolt: el conductor recibe primero pedidos dentro de su radio; fuera de él llegan marcados y rechazarlos no penaliza. Hopp (de Bolt): fuera del radio solo si no hay nadie más cerca.
- [DOC] Grab: «allocation radius» filtrado por tiempo de llegada; no siempre gana el más cercano.
- [DOC] Patentes de Uber US 2015/0161554 y 0161564: candidatos por umbral de tiempo hasta la recogida.
- [DOC] Código abierto, MATSim DRT: `maxWaitTime` y `rejectRequestIfMaxWaitOrTravelTimeViolated` (por defecto verdadero): si nadie llega dentro de la espera máxima, la solicitud **se rechaza**. Licencia GPL v2 [INF, por confirmar]. FleetPy (TUM, MIT): `op_max_wait_time`.
- [OBS] Uber muestra «No cars available» cuando nadie acepta; terceros dicen que busca unos 10 minutos [OBS, no oficial].
- [NV] Ninguna plataforma publica su tabla de rondas (metros por ronda y techo).
- Estudios de Richard: el de DoorDash, Uber Eats y Rappi propone «limitar búsquedas geográficas, ordenar por tiempo de ruta», «tras un rechazo, recalcular candidatos, ETA y tarifa permitida» y «si no hay candidato viable, comunicar retraso; no seguir prometiendo» (págs. 11 y 12). El de Delivery Tumbite muestra el pago por distancia de Rappi ($640/km después de 4 km) y que el despacho evalúa tiempo hasta el local.

## 4. Diagrama

```
Pasajero pide ─► cotización ──► ¿hay conductor dentro del TOPE de este viaje?
                                   │ no → «No hay conductores cerca» antes de pedir (+ «Avísame»)
                                   ▼
                 viaje «buscando» (t = minutos buscando)
                                   │
          radioDeLaOferta(servicio, país, km del viaje, t)
          tope  = clamp(inicial, techo, km del viaje × kmPorKmViaje)
          radio = min(tope, inicial + porMinuto × t)
                                   │
            candidatos conectados con km ≤ radio, del más cercano al más lejano
                ┌──────────────────┴──────────────────┐
           hay alguno                              ninguno
                │                                     │
      oferta de 35 s al primero          Camila llama a desconectados con km ≤ tope
      (vence/rechaza → siguiente;         a los 60 s el pasajero ve «Todavía no hay
       el radio crece cada minuto)         conductores conectados cerca»
                │                                     │
            aceptado                       a los 10 min: «sin conductor», aviso
                                           «No hay conductores cerca… no se te cobró nada»
```

## 5. Comparación con Divoox

| Qué                     | Los grandes                                                                    | Divoox antes                                                                      | Divoox ahora                                                                                                                                                             |
| ----------------------- | ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Radio                   | Atado al largo del viaje o al tiempo de llegada [DOC]                          | 15 km fijos para todo                                                             | Tope = largo del viaje × factor, con piso y techo por servicio y país                                                                                                    |
| Rondas                  | Empieza cerca y se abre, con techo [DOC]                                       | Sin rondas: todo el radio desde el primer segundo                                 | Empieza en el «inicial» y crece cada minuto hasta el tope                                                                                                                |
| Recogida larga          | Se paga aparte (Uber) o no se manda [DOC]                                      | Se mandaba sin pagarla                                                            | No se manda más lejos que el tope. Pagar la recogida larga queda para después de la 1.0                                                                                  |
| Nadie acepta            | Se rechaza la solicitud con aviso (MATSim; Uber «No cars available») [DOC/OBS] | Se seguía ofreciendo hasta 13,6 km; al cerrar, «Ningún conductor aceptó a tiempo» | Nadie más lejos; al minuto «Todavía no hay conductores conectados cerca»; al cerrar, «No hay conductores cerca… no se te cobró nada», igual que la plantilla de WhatsApp |
| Llamado a desconectados | —                                                                              | Sin tope de distancia                                                             | El mismo tope del viaje                                                                                                                                                  |
| Configuración           | Por ciudad [DOC Bolt]                                                          | Número en el código                                                               | Configuración del superadmin, por servicio y por servicio y país, con auditoría                                                                                          |

## 6. Decisión

- La regla vive en UNA pieza: `packages/compartido/src/radioOferta.ts` (`radioDeLaOferta`). La usan el despacho (`operaciones.ts`), la cotización y el «Avísame» (`sinConductoresCerca.ts`) y el llamado de Camila.
- Se ata al **largo del viaje** y no a la ganancia en centavos: el precio sale del largo (base + por km + por minuto, con mínimo), y así la misma regla vale en dólares, bolívares o soles sin tabla por moneda [INF apoyada en el modelo de Duan et al., DOC].
- De fábrica (hasta el 18 dic; ver la corrección al final): Moto empieza en 3 km, crece 1 km por minuto, 1 km de recogida por km de viaje, techo 7 km. Carro: 4, 1, 1 y 10. Envíos, Motocarga y Motocarro: 3, 1, 1 y 8. Carga: 5, 2, 1 y 15. Sin destino, el techo. Ninguno pasa de los 15 km de antes.
- [INF] Los números de fábrica no son de ninguna plataforma (no son públicos): salen de la regla proporcional y de tiempos de llegada de 7 a 15 minutos en ciudad. Se mueven por país en Configuración y se miden una semana.
- Caso Valencia con lo de fábrica: viaje de unos 2 km → tope 3 km → los conductores a 7,7 km o más nunca lo reciben. Caso Guayana: Unare → centro de Puerto Ordaz en Carro, unos 6 km → tope 6 km → San Félix queda fuera.
- No se toca: el bono del conductor, los 35 segundos de la oferta, el conductor de confianza (su propio tope, `CONFIANZA.kmMaximo`), la Comida.

## 7. Pruebas de aceptación

- `apps/servidor/src/radioOferta.test.ts` (9 pruebas; vistas en ROJO con el radio fijo: oferta a 7,7 km, cotización «hay» con uno a 8 km, Camila llamando a uno a 9 km, ruta del panel inexistente).
- `apps/panel/src/panel/OfertaRadio.test.tsx` (3 pruebas).
- `scripts/recorrido/capturas-oferta-radio.mjs`: prueba la tarjeta en un panel local en español e inglés (nace sin ajustes, rechaza un inicio mayor que el tope, guarda con auditoría, nada crudo en pantalla, consola limpia) y toma las capturas de la ayuda interna.

## 8. Después de la 1.0 (no entra ahora)

- Pagar la recogida larga cuando el conductor acepta ir lejos (como el Long Pickup Premium de Uber).
- Medir con datos propios: kilómetros hasta la recogida de los viajes aceptados por servicio y país, para afinar los números de fábrica.
- Que la página de estado distinga «sin conductor porque no había nadie cerca» de una falla del despacho.

## Corrección del 18 dic 2026 (C-RADIO-RAPIDO)

[OBS] Producción, solo lectura, 14 pedidos de Valencia desde el lanzamiento: la primera oferta de Carro llegó a los 4, 6 y 7 minutos y cuatro viajes de Moto se cancelaron a los 12-50 s sin oferta. [INF] Causa: el crecimiento de 1 km por minuto de fábrica es de minutos y el pasajero espera segundos. Decisión: 6 km por minuto (10 en Carga); los techos no cambian. Pendiente después de la 1.0: medir con una tabla de ubicaciones históricas cuántos conductores había de verdad cerca de cada pedido (hoy la base solo guarda la última ubicación).
