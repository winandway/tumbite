## C-UN-VIAJE-UN-CONDUCTOR — un viaje aceptado es del conductor hasta que él o el pasajero lo suelten (6 dic 2026) — todos los países · Moto, Carro y Envíos (y Comida en lo que comparte)

**Qué pasaba.** Al quinto minuto sin ubicación, el reloj de operaciones devolvía el viaje aceptado a «buscando» (actor `sistema`) y se lo ofrecía a otro. El primer conductor, con mala señal pero manejando hacia la recogida, seguía en camino: dos conductores para un mismo pasajero. El manager de Comida hacía lo mismo con el repartidor a los 10 minutos sin señal (soltaba el pedido). Además el servidor aceptaba ubicación, «llegué» e «inicié» de quien ya no era el dueño, y el pasajero podía pedir un segundo viaje igual con uno activo.

**Causa real.** Liberación por silencio: tratar la falta de GPS como abandono. La base lo permitía con la transición `('asignado','buscando','sistema')`, y las rutas del conductor no comprobaban que el viaje siguiera a su nombre.

**Qué se hizo (orden de Richard: «que no se la quite por falta de conexión»).**

- Se borró toda liberación por tiempo o silencio: el bloque de recuperación de `operaciones.ts` y la suelta del manager de Comida. Flex solo vence ofertas NO aceptadas (se deja). La pausa es de restaurantes (se deja).
- Freno en la base: `schema.sql` ya no trae `asignado→buscando` con actor `sistema` y lo borra con un `DELETE` idempotente en cada publicación (el disparador `viajes_transicion_valida` rechaza el cambio).
- Un viaje solo cambia de conductor si el conductor cancela, o si el pasajero cancela o toca «Buscar otro conductor» (`POST /datos/viajes/:id/otro-conductor`, solo en asignado o conductor_llego, actor `cliente`, motivo `cliente_pidio_otro`).
- Pasajero: a los 2 minutos sin ubicación ve «Tu conductor tiene señal débil. Sigue en camino. Última ubicación hace X min», con el último punto en el mapa y el botón opcional «Buscar otro conductor».
- Conductor: a los 3 minutos, aviso informativo «¿Sigues en camino?» (una vez, marca en `eventos_operacion`), por la app o por WhatsApp si no tiene avisos. El viaje sigue siendo suyo.
- Driver sin señal guarda hasta 300 puntos en el teléfono (`colaPuntos`, llave `divoox.cola-gps`). Al volver, PRIMERO pregunta `GET /datos/conductor/operaciones/actual` y después manda el lote a `POST /datos/repartidor/ubicaciones`.
- Servidor: ubicación (suelta o en lote), «llegué», «inicié», paradas y foto del paquete de quien ya no es dueño se rechazan con 409 y código `viaje_no_es_tuyo`. La asignación sigue atómica (`UPDATE … WHERE conductor_id IS NULL`).
- Cuando el pasajero cancela o pide otro: cada conductor que iba recibe al instante la pantalla roja a pantalla completa «Esta carrera ya no es tuya, no vayas» (`PantallaViajePerdido`), con push y WhatsApp de respaldo (`divoox_driver_carrera_ya_no_es_tuya`). Llega también por `perdido` del viaje actual y por el 409 de cualquier paso.
- Pedido repetido: con una carrera activa del mismo tipo, `POST /datos/viajes` responde 409 `carrera_activa` con la activa (conductor y placa); la app muestra «Ya tienes una carrera en camino con [nombre] · [placa]» y «Ver mi carrera».
- Textos es/en; Camila no cambia (nunca «asistente virtual»). Docs públicos (avisos que recibes, avisos del viaje) y ayuda interna al día.

**Cómo comprobar.** `npx vitest run apps/servidor/src/unViajeUnConductor.test.ts apps/servidor/src/fase3.test.ts apps/servidor/src/avisosViaje.test.ts apps/servidor/src/avisosComida.test.ts apps/servidor/src/rutas/operacion.test.ts packages/compartido/src/colaPuntosGps.test.ts apps/repartidor/src/viajes/viajePerdido.test.ts apps/cliente/src/viajes/unViajeUnConductor.test.ts`. Rojo visto: reponiendo la transición `sistema` y el bloque de recuperación, el viaje vuelve a quitarse a los 30 minutos sin señal y la prueba falla; con los archivos del servidor de main fallan 14.

**Qué NO tocar.**

- El `DELETE` de `schema.sql` se limita a `asignado`, `conductor_llego` y `en_curso`: `('pago_pendiente','buscando','sistema')` es legítima (el aviso firmado de Stripe pone el viaje a buscar) y no se borra. Un borrado más ancho rompe los viajes con tarjeta.
- No reponer `('asignado','buscando','sistema')` ni ninguna liberación por tiempo o silencio (reloj, manager, pausa, Comida). Si hace falta reasignar, lo hace el pasajero, el conductor o Soporte (actor `soporte`).
- No quitar `exigirViajeSuyo` / `miOperacion` / el código `viaje_no_es_tuyo`: Driver lo usa para poner la pantalla roja.
- No cambiar los nombres de plantillas `divoox_driver_sigues_en_camino` y `divoox_driver_carrera_ya_no_es_tuya` (Meta las aprueba por nombre). Las viejas `divoox_driver_sin_ubicacion` y `divoox_driver_viaje_quitado` quedan retiradas.
- No meter la pantalla roja dentro de la hoja ni en un Modal: va por encima de todo, antes del aviso de IA.
