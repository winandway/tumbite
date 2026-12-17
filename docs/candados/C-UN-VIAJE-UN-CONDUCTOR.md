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

### Ajuste del 17 dic 2026 — el primero que lo agarra se queda con él, y su dueño se comprueba DENTRO de cada sentencia (orden de Richard, Guayana)

**Qué pasó (pasajero Jhonatan Russell, Guayana, 17 dic).** El equipo de la zona dijo que dos conductores aceptaron a la vez. La base no lo confirma: ni ahora ni nunca hubo dos aceptaciones del mismo viaje (cero operaciones con dos ofertas aceptadas, cero asignaciones solapadas, cero ofertas aceptadas sin asignación). La aceptación ya era UNA sentencia con condición (`aceptarOperacion`) y un índice único de una sola asignación abierta. Lo que pasó fue: el primer conductor aceptó, llegó a la puerta, esperó 15 minutos y tocó «soltar»; el viaje volvió a buscar, otro conductor lo aceptó, llegó a un punto vacío y marcó «no se presentó». Al pasajero se le cobró 1,19 USD (en su viaje siguiente, con el mismo conductor) y se le descontó al conductor cuando el pasajero decía que ya lo había pagado en mano. Mismo patrón en 9 de 25 «no se presentó» de la historia (todas las ciudades).

**Causa real.** (1) Un «no se presentó» en un viaje que ya tuvo otro conductor cobraba solo: el pasajero pudo irse con el primero o esperar a ese en la puerta. (2) `cambiarEstadoViaje` (llegué, inicié, terminé, no se presentó, cancelar, otro conductor) comprobaba el dueño ANTES, en la ruta, no dentro de la sentencia: un paso viejo del conductor que ya soltó (guardado sin señal y reintentado tarde) podía mover el viaje del conductor nuevo en la ventana entre mirar y escribir. (3) No había una ruta del equipo para anular un cargo injusto y devolver el dinero.

**Qué se hizo.**

- `cambiarEstadoViaje` (`operaciones.ts`): con actor `conductor`, la sentencia exige que `operaciones.conductor_id` sea quien manda el paso; con actor `cliente`, que sea el cliente dueño. Un actor sin identidad nunca coincide. El sistema y soporte no tienen dueño que comprobar.
- «No se presentó» en un viaje con `liberaciones > 0` (`viajeReofrecido`, `unViajeUnConductor.ts`): el viaje se cierra y el conductor queda libre, pero el cargo NO sale solo; va a la bandeja de revisión del equipo (`llegadas_viaje.cargo_estado = 'revision'`, alerta «en un viaje que antes tuvo otro conductor»), como ya pasa con «Llegué» marcado lejos.
- Ruta del equipo `POST /datos/admin/deudas-pasajero/:id/anular` (`anularDeudaPasajero`, `cancelacionCredito.ts`; permiso `dinero.reembolsar`, perfil finanzas): perdona la deuda, devuelve al conductor que la cobró en mano su descuento (`deuda-viaje:<id>:anulada`), deshace lo que Divoox recuperó (libro `…:recuperada:anulada`) y, si se cobró, acredita el monto al pasajero en su Saldo Divoox. Una sola vez por deuda, con motivo escrito (10 letras o más) y en `auditoria_admin`. Lo que Divoox le acreditó al conductor afectado al cancelarse NO se toca: el conductor hizo el camino.

**Cómo comprobar.** `npx vitest run apps/servidor/src/unViajeUnConductorDueno.test.ts apps/servidor/src/unViajeUnConductor.test.ts apps/servidor/src/rutas/permisosRutas.test.ts`. Rojo visto: sin el dueño en la sentencia fallan «el paso viejo…» y «solo el cliente dueño…»; sin la regla del viaje reofrecido falla «el cargo NO sale solo…». La prueba de cinco aceptaciones a la vez queda en verde aun quitando las condiciones de `aceptarOperacion`: la base la sostiene con su propio índice (`asignaciones_una_abierta`) y su disparador de ocupación; son tres capas, ninguna se quita.

**Qué NO tocar.**

- No quitar el `= ?4` del dueño de `cambiarEstadoViaje`, ni cambiarlo por `IS` (un `null` coincidiría con un viaje sin conductor).
- No volver a cobrar solo un «no se presentó» cuando `liberaciones > 0`. Si el negocio decide otra regla (por ejemplo, que soltar después de llegar cierre el viaje en vez de reofrecerlo), es decisión de Richard y se prueba aparte.
- Pantalla: Superadmin → Viajes → «Cancelaciones de viajes» → «Cargos a pasajeros» (`TableroCancelaciones.tsx`; los cargos vienen en `deudas` de `GET /datos/admin/cancelaciones-viaje`). Cada cargo trae «Anular cargo» (pendiente: no hay nada que devolver) o «Anular y devolver» (ya cobrado), con motivo de 10 letras o más y confirmación; solo con el permiso de reembolsos. Pruebas: `TableroCancelaciones.test.tsx` y el listado en `unViajeUnConductorDueno.test.ts`.
- Nunca escribir a mano en producción para devolver dinero: se usa la ruta de anular, que deja rastro.
- No cambiar el radio, las rondas, el timbre ni el bono (C-DESPACHO-POR-RONDAS y el bono son sagrados): este ajuste no los toca.

**Regla de desempate (17 dic 2026, Richard).** Si dos conductores aceptan casi a la vez, no gana el que llegó por milisegundos: gana el que está a menos minutos de la recogida; si empatan, el que lleva menos carreras hoy; si siguen empatados, el azar. Ventana de 1 s (`VENTANA_ACEPTACION_MS`, `aceptacionVentana.ts`), solo si otro conductor tiene la oferta viva (sin competencia no espera). El que pierde recibe «Otro conductor ya tomó este viaje.» y su oferta queda «retirada» (sin castigo en su tasa). La sentencia atómica de `aceptarOperacion` sigue entregando el viaje. Ficha: `docs/investigaciones-rea/2026-12-17-ventana-aceptacion.md`. No quitar el duelo, no ordenarlo por hora de llegada y no subir la ventana de 2 s. Pruebas: `unViajeUnConductorDueno.test.ts` (rojo visto sin la ventana).
