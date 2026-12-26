## C-LLEGUE-LEJOS · «Llegué» se acepta aunque el GPS diga que el conductor está lejos; con «Llegué» lejos y sin PIN, el cobro va a revisión (9 dic 2026, orden de Richard por Gerencia) — todos los países · servidor y Divoox

- **Qué se rompió:** a Richard le pasó en un carro. El GPS del pasajero lo ponía a unos 500 m metido en un monte; el conductor estaba a su lado y la app respondía «No has llegado al punto». No había cómo marcar la llegada.
- **Qué se hizo (como Uber y DiDi):**
  - En un viaje de pasajeros, «Llegué» se acepta a cualquier distancia. Queda en `llegadas_viaje` dónde lo tocó y a qué distancia; a más de 300 m (o sin ubicación reciente) se marca `lejos = 1` y va la alerta `llegue_fuera_recogida` al equipo.
  - Al pasajero le llega el aviso con su campanita propia: «Tu conductor ya llegó. Desde ahora corre el tiempo de espera; si tardas, se cobra la espera».
  - Los dos ven la cuenta regresiva de la espera gratis: Driver ya la tenía; el pasajero la recibe en `espera` del viaje (tarjeta `viaje-espera`).
  - Candado contra el fraude: con «Llegué» lejos y un viaje que NO empezó con el PIN, ni «no se presentó» ni la cancelación del pasajero cobran solos: el monto queda en `llegadas_viaje.cargo_estado = 'revision'` con la alerta `cargo_en_revision`, y la tarjeta se suelta sin cobrar. La espera de la recogida tampoco se suma a la cuenta final. Con el PIN correcto todo sigue normal.
  - «No se presentó» sigue exigiendo estar en el punto (C-NO-SHOW-EN-EL-PUNTO).
- **Pruebas:** `apps/servidor/src/rutas/pinMataMapa.test.ts` (bloque C-LLEGUE-LEJOS, comprobado en ROJO apagando `llegadaLejosSinPin`), `fase3.test.ts` («Llegué» lejos se acepta y queda guardado), `avisosViaje.test.ts` y `apps/cliente/src/viajes/pinMataMapa.test.ts`.
- **Cómo comprobar:** «Llegué» a 600 m responde 200; `SELECT * FROM llegadas_viaje WHERE operacion_id = ?` muestra `lejos = 1`; un «no se presentó» después no crea fila en `deudas_pasajero`.
- **Qué NO tocar:** no volver a exigir el punto para «Llegué» en viajes de pasajeros; no cobrar solo un cargo con «Llegué» lejos y sin PIN. La app Driver de la tienda ya funciona con este cambio del servidor.

> **Ajuste del 17 dic 2026 (ver C-LLEGUE-LEJOS-HONESTO):** «Llegué» lejos se sigue aceptando igual. Lo que cambió es lo que ve el pasajero: ya no recibe «Tu conductor ya llegó» ni «Se está cobrando la espera» cuando el conductor está a más de 300 m. Ve «Tu conductor dice que llegó» con la distancia, y la espera corre solo cuando el conductor está de verdad en el punto o cuando el pasajero toca «Ya lo veo». Driver pregunta «¿Llegaste?» antes de avisar.

- **Ajuste del 21 dic 2026 (C-VIAJE-SIN-PIN):** como los viajes nacen sin código, «Llegué» lejos manda el cobro a revisión en todos ellos (lo de este candado sin cambios).
- **Ajuste del 26 dic 2026 (C-INICIO-IMPOSIBLE-DE-OLVIDAR, todos los países):** sin cambios en el cobro a revisión. Con «Llegué» lejos, Driver ofrece «Ver punto de recogida» en un mapa quieto, y un inicio lejos sigue pidiendo el precio desde el punto real.
