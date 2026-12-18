# Cuando el conductor suelta el viaje después de llegar (17 dic 2026)

Pregunta: si el conductor ya llegó a la recogida, espera y suelta el viaje, ¿qué hacen los grandes? Origen: el caso de Guayana del 17 dic (un viaje que pasó por dos conductores y terminó cobrando «no se presentó» al pasajero).

## Evidencia

- [DOC] Uber, guía para desarrolladores («Dispatch and cancellation», developer.uber.com/docs/guest-rides/guest-ride-api-build-guide/dispatch-and-cancellation): si el conductor cancela después de aceptar, Uber intenta REASIGNAR el viaje a otro conductor. Si cancela antes de que termine el tiempo de espera, no hay cargo y se vuelve a despachar.
- [DOC] Uber, centro de ayuda («Am I charged for canceling?», help.uber.com/h/24e75a3b-cf44-44e4-abae-8c2dce3b07a3, y «Review cancellation fee»): el cargo al pasajero no aplica si el conductor no avanzó hacia la recogida o llegó con 5 minutos o más de retraso. El tiempo de espera antes de cobrar varía por producto (7 min, 10 en Comfort, 15 en Black).
- [DOC] DiDi, centro de ayuda de Australia («How completion rate (CR) works», web.didiglobal.com/au/help-center/how-completion-rate-cr-works/) y su política de suspensión de conductores: la tasa de cancelación del conductor es lo ACEPTADO y luego cancelado, dividido entre lo aceptado. Se mide junto con la aceptación y la calificación, y la suspensión depende de esas métricas. Cada ciudad tiene su mínimo.
- [NV] Ninguno de los dos publica la regla exacta de «el conductor suelta después de llegar y el pasajero sigue esperando». La reasignación a otro conductor es lo documentado; la penalización al conductor se infiere de su tasa de cancelación [INF].

## Comparación con Divoox

- Hoy, soltar (con o sin haber llegado) devuelve el viaje a «buscando» y se vuelve a ofrecer (`liberarViaje`, `/conductor/operaciones/:id/liberar`). Coincide con lo documentado: el pasajero que sigue esperando recibe otro conductor.
- Queda registrado como `liberada_conductor` con su motivo (`conductor_suelta` o `conductor_suelta_esperando`): es lo que cuenta como cancelación del conductor que soltó.
- La diferencia que causó el caso: un segundo conductor puede llegar a un punto vacío (el pasajero se fue con el primero o ya no espera) y su «no se presentó» cobraba al pasajero. Los grandes cobran al pasajero solo si el conductor que llegó esperó el tiempo completo SIN que el viaje hubiera pasado antes por otro conductor.

## Decisión

1. Se queda el reofrecimiento: es lo que hacen Uber y DiDi.
2. Quien suelta cuenta como cancelación suya (ya queda registrado como `liberada_conductor`); no se le castiga al pasajero.
3. En un viaje que ya tuvo otro conductor, el «no se presentó» no cobra solo: queda en revisión del equipo (C-UN-VIAJE-UN-CONDUCTOR, rama `fase-un-viaje-un-conductor-dueno`). El equipo lo anula con «Anular cargo» o «Anular y devolver» si el pasajero no tuvo la culpa.
4. No se pregunta a Richard: la decisión sale de la fuente.
