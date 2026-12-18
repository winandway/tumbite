# Carreras programadas con aceptación anticipada (estilo Uber Reserve): investigación y decisión

**Fecha:** 17 dic 2026 · **Rama:** claude/fase-programadas-reserve-5188ff · **Quién pidió:** Richard y Gerencia (la propuesta de la sección 5 ya está decidida; esta ficha la documenta y la contrasta con el mercado). **Países:** todos (Moto, Carro y Envíos). Cada país puede ajustar los números en Configuración.

## 1. Referencia estudiada

- Uber Reserve, lado conductor (Opportunities → Reservations) y lado pasajero.
- Lyft Scheduled Rides (pestaña «Scheduled pickups» y «My pickups») y su página de pasajero.
- Nuestro código: viaje programado (C-VIAJE-PROGRAMADO) y conductor de confianza (C-CONDUCTOR-CONFIANZA).
- Límite: solo documentación y páginas públicas, como visitante. No se descompiló ninguna app de terceros ni se usaron cuentas. Lo que solo se ve dentro de la app del conductor es [NV].

## 2. Evidencia y sus limitaciones

### Evidencia REA

- [REA] REA corrió de verdad: `inspect_web_page` sobre un Chrome sin cabeza con perfil nuevo, sin cuenta, apuntando a la página pública de Uber Reserve (`https://www.uber.com/au/en/ride/how-it-works/reserve/`, título «Schedule Uber Rides in Advance | Uber Reserve»). `evidence_id` `ev_2585eb29151b37225fd6111dd5a85eecabd7a7f7ed6f598646a8ea1af90551bb`; confianza «observed»; sha256 del paquete completo `b19b0c9a832f9868f81fb746c14b17ba6fb94a2b9e59a16d93d2853b82a1c01a` (501.436 bytes). Resumen en `evidencia-rea-programadas-2026-12-17.json`; paquete completo comprimido en `evidencia-rea-programadas-2026-12-17.json.gz`.
- Límite de esa evidencia: cobertura «policy_filtered». REA confirma que la página pública cargó y su estructura, pero el filtro de política no aprobó el texto de la página. Por eso el contenido de las reglas sale de lectura directa de páginas públicas [DOC], no de REA. No se usó REA contra ninguna app ni tráfico de Uber.
- Se probó primero la página de Estados Unidos (`uber.com/us/en/drive/basics/reservations/` y `uber.com/us/en/ride/uber-reserve/`): responden 404 o no aparecen. Las reglas de abajo son de Australia, Reino Unido y Hong Kong. Cambian por país [DOC].

### Uber Reserve, conductor

- [DOC] Las reservas llegan hasta 7 días antes de la hora, en la app del conductor: Oportunidades → Reservas. Antes de la primera hay que aceptar la «Política de reservas». (uber.com/blog/uber-reserve-for-drivers, versión Reino Unido; FAQ de Australia)
- [DOC] Cada solicitud trae todos los datos del viaje, incluida la tarifa. Al confirmar, la tarifa queda fija y no sube ni con precio dinámico. (misma fuente, Reino Unido)
- [DOC] Confirmar es opcional y no baja el índice de aceptación si se rechaza (Reino Unido y Australia).
- [NV] No hay documentación pública de cuánto tiempo tiene el conductor para aceptar una reserva. Las páginas dicen que la solicitud aparece en una lista que se puede mirar durante días, no una oferta que vence en segundos. [INF] Es un modelo de «cartelera», no de oferta corta.
- [DOC] Recordatorio: «recibirás un recordatorio para conectarte antes de la reserva». No dice cuándo. Además, si va tarde, hasta 2 avisos mientras se dirige a la recogida (Australia).
- [DOC] Hay que estar conectado antes de la hora: Australia, 30 minutos (45 en Black); Reino Unido, 40 minutos en UberX/XL/Comfort y 1 hora en Exec/Lux. Si no se cumple, la reserva se cancela y se reasigna (Reino Unido) o se cancela cuando llega la hora (Australia).
- [DOC] La navegación lo lleva a llegar 5 minutos antes (15 en Black/Exec/Lux).
- [DOC] Cancelar si no puede: Australia, al menos 30 minutos antes (45 en Black). Reino Unido, más de 1 hora antes. Hong Kong, cancelar con frecuencia dentro de la última hora puede quitarle el acceso.
- [DOC] Sanción: no hay multa en dinero publicada para el conductor. La consecuencia es perder el acceso a reservas: en Australia, si queda sin conectarse o cancela dentro de ese plazo más de 2 veces en 14 días.
- [DOC] Si va a llegar tarde, el pasajero puede pedir que se cancele y se ofrezca a otro conductor (Australia).
- [DOC] Pago extra al conductor: cargo fijo si el pasajero cancela dentro de los últimos 60 minutos con el conductor en camino, o no aparece tras la espera (5 min en UberX; 10 en Comfort; 15 en Black). Montos de Australia entre 25 y 60 dólares según categoría; en el Reino Unido, tarifa mínima o cargo fijo.
- [NV] Tope de reservas por conductor y choques de horario: no hay texto público. [INF] La app evita choques porque cada reserva ocupa una franja, pero no está documentado.

### Uber Reserve, pasajero

- [DOC] Se reserva hasta 90 días antes y mínimo 30 minutos antes (Reino Unido).
- [DOC] «Tu viaje queda confirmado cuando recibes los datos del conductor» y Uber no garantiza que un conductor la acepte (Australia).
- [DOC] Cancelación gratis: según el país, «en cualquier momento antes de recibir los datos del conductor» (Australia) o hasta 60 minutos antes de la hora (otras regiones). Después hay cargo, más alto que en viaje normal.
- [DOC] Tarifa estimada por adelantado; puede ajustarse si cambian paradas, destino o ruta de forma importante, o hay mucho más tráfico. La FAQ de Australia habla de una tarifa de reserva de hasta 19,99 (mercado y moneda sin confirmar en la propia página) [DOC con límite].
- [NV] Qué ve el pasajero del conductor (nombre, foto, placa) cuando la acepta: la página dice solo «datos del conductor». [INF] Lo normal es nombre, foto, auto y placa, como en el viaje inmediato.
- [NV] Qué pasa si nadie la acepta: ninguna página pública lo explica. Solo dice que no está garantizado.

### Lyft

- [DOC] Pestaña «Scheduled pickups» (menú de la foto de perfil): lista con tarifas y rutas estimadas por adelantado, de lugares aproximados, kilometraje y pago estimado, sin comisión ni bonos. (lyft.com/hub/posts/scheduled-pickups)
- [DOC] El conductor «añade» el viaje a «My pickups» solo si puede cumplirlo. Cada viaje lo puede añadir un solo conductor: el primero que lo toma se lo queda. Esa es la escritura condicional que proponemos.
- [DOC] «Recibirás un recordatorio antes de la recogida y cinco minutos para aceptar.» (misma página). No dice cuántos minutos antes ni cómo se ordena. Fuentes de terceros mencionan además una notificación al pedir el pasajero [DOC de tercero, menor confianza].
- [DOC] Quitar un viaje que ya añadió puede bajar su índice de aceptación. Si cancela, rigen las reglas normales de cancelación de Lyft.
- [DOC] Si el pasajero cancela antes de que alguien la acepte, se avisa al conductor y puede añadir otras. Si cancela dentro de los últimos 30 minutos, el conductor recibe el cargo habitual.
- [DOC] Pasajero: hasta 90 días antes, hora y precio bloqueados, cancelar o editar hasta 1 hora antes, los viajes programados se asignan primero, y el conductor espera si va tarde. (lyft.com/rider/schedule-rides)
- [NV] Lo que ve el pasajero del conductor y cuándo, y qué pasa si nadie la toma: no hay texto oficial.

## 3. Diagramas

Estados de una programada con aceptación anticipada (propuesta). Etiquetas: [DOC] que lo respalda, [INF] diseño nuestro.

```text
                       cliente reserva (precio fijo, comisión aún sin apartar)
                                       |
                                       v
                              [DISPONIBLE]  --(sale la oferta en tandas)-->  conductores verificados
                                       |        [Lyft: lista; Uber: Oportunidades -> Reservas]
              un conductor acepta      |        nadie acepta en los 60 s
              (escritura condicional,  |             |
               gana el primero)        |             v
                                       |     [EN PESTAÑA «Programadas»]  (visible hasta poco antes)
                                       |             |  un conductor la toma desde la pestaña
                                       |             |  llega la hora límite sin tomar -> se despacha como hoy
                                       v             v
                               [ASIGNADA]  (se aparta la comisión del saldo prepago)
                                 |  el cliente ve nombre, foto y placa
                                 |  recordatorios: 24 h, 1 h, 30 min
                                 |
          +----------------------+-----------------------------+
          |                      |                             |
   el conductor la suelta   15 min antes NO está       el cliente cancela
   (a tiempo)               conectado                  (gratis hasta 1 h antes)
          |                      |                             |
          v                      v                             v
    [SOLTADA] -> vuelve a    [FALTA] + se reofrece       [CANCELADA] -> devolver comisión
    DISPONIBLE (si hay       como oferta normal;         (cargo si fue tarde)
    tiempo) o se despacha    cuenta una falta;
    como hoy                 varias faltas = pierde
                             acceso a programadas
                                       |
                                       v (a la hora, conectado)
                             [VIAJE NACE] -> en curso -> [HECHO]
```

Cada transición: [INF] decisión nuestra, salvo «un solo conductor la toma» [DOC Lyft], «perder acceso por faltas» [DOC Uber], «recordatorio antes» [DOC Uber/Lyft] y «el pasajero ve los datos del conductor al confirmarse» [DOC Uber].

## 4. Comparación Uber / Lyft / Divoox hoy / Divoox propuesto

| Tema                             | Uber Reserve                                                | Lyft                                               | Divoox hoy                                                                                                                                 | Divoox propuesto                                                        |
| -------------------------------- | ----------------------------------------------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------- |
| Cuándo ve la oferta el conductor | Hasta 7 días antes, en lista [DOC]                          | Lista «Scheduled pickups» [DOC]                    | Solo ~15 min antes de la hora (5 a 60 por ciudad, `viajesProgramados.ts` `activarViajesProgramados`); 30 min si hay conductor de confianza | Al reservar, en tandas lentas, y pestaña «Programadas» hasta poco antes |
| Qué muestra                      | Todos los datos y la tarifa [DOC]                           | Rutas aproximadas, kilómetros, pago estimado [DOC] | Oferta normal de 35 s con sector, precio y ganancia                                                                                        | En grande: sector a sector, día, fecha, hora y precio fijo              |
| Tiempo para aceptar              | [NV] (lista abierta)                                        | 5 min tras el recordatorio [DOC]                   | 35 s normal; 60 s exclusiva al de confianza (`CONFIANZA.segundosOfertaExclusiva`)                                                          | 60 s la oferta, ajustable; luego pestaña                                |
| Quién se la queda                | El primero que confirma [INF]                               | El primero que la añade [DOC]                      | El primero que acepta (oferta normal)                                                                                                      | El primero (escritura condicional)                                      |
| Comisión                         | Tarifa fija al confirmar [DOC]                              | Estimado sin comisión [DOC]                        | Se descuenta al cobrar el viaje                                                                                                            | Se aparta del saldo prepago al aceptar                                  |
| Recordatorios                    | Para conectarse; hasta 2 si va tarde [DOC]; cuándo: [NV]    | Uno antes de la recogida [DOC]; cuándo: [NV]       | Aviso previo 30 min al de confianza (`RUTINA.avisoConductorMin`)                                                                           | 24 h, 1 h y 30 min                                                      |
| Estar conectado                  | 30–45 min antes (AU); 40–60 min (UK) [DOC]                  | [NV]                                               | No se exige                                                                                                                                | 15 min antes o se reofrece y hay falta                                  |
| Cancelar del conductor           | ≥30 min (AU), >1 h (UK) [DOC]                               | Baja el índice [DOC]                               | Sin regla propia de programadas                                                                                                            | Soltar a tiempo sin falta; tarde o no conectarse = falta                |
| Sanción                          | Pierde reservas: >2 en 14 días (AU) [DOC]                   | Índice de aceptación [DOC]                         | Ninguna                                                                                                                                    | Varias faltas = pierde el acceso                                        |
| Tope y choques                   | [NV]                                                        | [NV]                                               | Cliente: 5 pendientes (`maxPendientes`)                                                                                                    | Tope por día y sin choques de hora                                      |
| Pasajero cancela gratis          | Antes de ver al conductor (AU) o hasta 60 min (otras) [DOC] | Hasta 1 h antes [DOC]                              | Hasta 60 min antes (`cancelacionGratisMin`)                                                                                                | Hasta 1 h antes (igual)                                                 |
| Lo que ve el pasajero            | «Datos del conductor» = confirmada [DOC]                    | [NV]                                               | Ve al conductor cuando acepta el viaje ya nacido                                                                                           | Nombre, foto y placa al aceptarse la programada                         |
| Si nadie acepta                  | [NV]                                                        | [NV]                                               | Se busca desde unos minutos antes                                                                                                          | Se despacha como hoy al final                                           |
| Reserva mínima y máxima          | 30 min – 90 días [DOC]                                      | hasta 90 días [DOC]                                | 30 min – 7 días (`VIAJE_PROGRAMADO`)                                                                                                       | Sin cambio                                                              |

## 5. Decisión de implementación (decidida por Richard y Gerencia)

Estado actual (código leído): la reserva vive en `viajes_programados` en estado `programado`; el reloj (`activarViajesProgramados`, 20 por vuelta) hace nacer el viaje N minutos antes de la hora (15 por defecto, por ciudad entre 5 y 60); con conductor de confianza nace 30 minutos antes y se le guarda a él hasta 5 minutos antes (`turnoDeConfianza`/`turnoExclusivo`, `guardarHastaMinAntes`). Para el resto de los conductores no hay oferta anticipada.

Propuesta documentada:

- La oferta sale a conductores verificados de la zona, con el vehículo correcto, en tandas lentas (techo de unos 30 avisos por minuto). Dura 60 s (ajustable en Configuración, aparte de los 35 s normales). Muestra en grande sector a sector, día, fecha, hora y precio fijo.
- El primero que acepta se la queda, con escritura condicional. Si nadie, queda en la pestaña «Programadas» de Driver hasta poco antes de la hora; si al final nadie, se despacha como hoy.
- Recordatorios al conductor a 24 h, 1 h y 30 min. Si 15 min antes no está conectado, se reofrece normal y recibe una falta; con varias faltas pierde el acceso a programadas. Hay tope por día y no se aceptan dos a la misma hora.
- La comisión se aparta del saldo prepago al aceptar. El cliente ve nombre, foto y placa al ser aceptada y cancela gratis hasta 1 hora antes. El contacto es solo por el chat y la llamada de Divoox.

Qué se reutiliza: el reloj de `viajesProgramados.ts`, la oferta de `operaciones.ts` y el conductor de confianza (si hay uno, sigue teniendo su turno exclusivo antes de abrir la oferta a todos). Qué NO se toca: C-VIAJE-PROGRAMADO (precio fijo, cancelación gratis a 60 min), C-CONDUCTOR-CONFIANZA, la regla de un conductor ocupado con una sola operación.

### Lo que la investigación confirma, mejora o contradice

- Confirma: precio fijo al aceptar, recordatorios, perder acceso por faltas, un solo conductor por viaje, cancelación gratis del pasajero a 1 hora.
- Mejora a sugerir: Uber exige estar conectado 30 a 60 minutos antes y lo reasigna sin más; nuestros 15 minutos son más suaves. Con el recordatorio de 30 min cubre bien la brecha.
- Mejora a sugerir: Uber y Lyft no penalizan al conductor con dinero; solo con acceso. Coincide con nuestra propuesta de faltas.
- Matiz: en Uber y Lyft aceptar es opcional y no baja el índice. Para que los conductores no la vean como castigo, conviene que las programadas no cuenten en su índice de aceptación [DOC] (decisión pendiente, ver 6).
- Matiz: la ventana de aceptación de Lyft es de 5 minutos tras el recordatorio; la nuestra es de 60 s más pestaña. [INF] La pestaña cubre lo que los 5 minutos dan a Lyft.
- Hueco del mercado: nadie documenta qué pasa si nadie acepta. Nuestro despacho de respaldo «como hoy» no tiene referencia pública [NV]; se justifica por nuestro compromiso con el cliente.

## 6. Pruebas de aceptación

Cada una se escribe primero en rojo (se reintroduce el fallo y falla):

1. Dos conductores aceptan a la vez: solo uno se queda la programada (escritura condicional); el otro ve «ya la tomó otro».
2. La oferta de programada dura la cifra de Configuración (60 s) y la normal sigue en 35 s.
3. La oferta muestra sector a sector, día, fecha, hora y precio fijo; no sale a un conductor sin verificar ni con vehículo equivocado.
4. Tandas: nunca más de ~30 avisos por minuto.
5. Si nadie acepta, aparece en «Programadas»; si sigue sin tomarse, se despacha como hoy a la hora del reloj.
6. Recordatorios a 24 h, 1 h y 30 min (una sola vez cada uno; no se repiten tras reiniciar el reloj).
7. A 15 min sin conexión: se reofrece normal, el conductor recibe una falta y el viaje no se pierde.
8. Con N faltas pierde el acceso a programadas; con soltar a tiempo no hay falta.
9. Tope por día y rechazo de dos programadas a la misma hora.
10. La comisión se aparta del saldo prepago al aceptar y se devuelve si la soltada, la cancelada o la reofrecida lo piden; sin saldo, no puede aceptar.
11. El cliente ve nombre, foto y placa al aceptarse y recibe aviso; cancela gratis hasta 1 hora antes y con cargo después.
12. Contacto solo por el chat y la llamada de Divoox (sin mostrar el número).
13. Con conductor de confianza, su turno exclusivo sigue funcionando antes de abrir a todos.
14. Pantalla de Driver: pestaña «Programadas», recorrido en español e inglés con capturas de su país (inglés con Estados Unidos). Guía pública en Docs; novedad para conductores (`novedades.mjs nueva`). Todo cambio de Driver va a la tienda el mismo día.

Pendiente de decisión de negocio (no de la IA): si las programadas cuentan en el índice de aceptación del conductor (Uber y Lyft: no cuentan al rechazar).
