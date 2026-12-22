# Viaje sin PIN: el código del pasajero pasa a ser opcional (21 dic 2026)

Orden directa de Richard, 21 dic 2026: «quiero eliminar el código que el cliente le da a la persona… La clave sería yo mismo dándole al botón, ya tengo el pasajero… vamos a ponerlo opcional. Cuando él nace, la cuenta nace sin pin… va a configuración… encuentra activar pin y ahí le advierte las consecuencias». Todos los países · servidor, Driver, Divoox, Docs. Candado C-VIAJE-SIN-PIN.

## Referencia y evidencia

Uber, «Verify your ride» (PIN verification).

- [REA] Página pública de Uber «A new way to verify your ride» (uber.com/en-NZ/blog/verify-your-ride), inspeccionada como visitante con `inspect_web_page` de REA (evidencia `ev_e4a2a80877a1e82053cf1301ab47dd2c534b507ff6fbc8ae5ecde21ddbe31fb7`). Paquete: `evidencia-rea-2026-12-21-viaje-sin-pin.json.gz`, SHA-256 `4c12c3ea84d1f7cd96750a15cebad2a4a74479e6202697e38cac391a0ef9fa89`. Lo que dice la página:
  - El PIN es una función que el pasajero ENCIENDE: «Settings → Verify your rides → Use PIN to verify rides».
  - Al encenderla elige «Every ride» u «Only at night».
  - Quien no la usa verifica el auto mirando placa, modelo y foto del conductor.
- [REA] Página pública «Here’s how to check your ride» (uber.com/us/en/newsroom/checkyourride), misma sesión (`ev_a8a02622fab1c580a366154aa73ba2e1d8ea7ab221d401116d6617701d14ca08`): la verificación por defecto es mirar placa, auto y conductor antes de subir; nada de código.
- [DOC] Prensa de Uber en Australia, Nueva Zelanda y Hong Kong (newsroom/pinanz, pinhk): «Only at night» es de 9 p. m. a 6 a. m. Con el PIN encendido el viaje no empieza sin el código correcto.
- [OBS] Reportes públicos (Live and Let's Fly, FlyerTalk) de viajes que un conductor empezó sin el pasajero. Se resuelven con soporte y una revisión del cobro. No encontramos una función pública de Uber de «no estoy en el vehículo» al empezar: es una mejora nuestra.
- [INF] Uber decide internamente si un viaje empezó sin el pasajero (GPS de los dos teléfonos). No es verificable desde afuera.
- [NV] Los umbrales de Uber para eso.

## Diagrama (camino nuevo)

```
Pedir ─► asignado ─► «Llegué» (cualquier distancia, C-LLEGUE-LEJOS)
                      └─► «Ya tengo al pasajero · Iniciar viaje» (sin código)
                            ├─ a 1 km o menos del punto: empieza
                            └─ a más de 1 km: Driver pregunta «¿Tu pasajero va contigo?» ─► empieza
                                  y, si el precio cambia, el pasajero lo acepta en su app (C-PIN-MATA-MAPA)
                      ─► pasajero recibe «Empezó tu viaje» con «No estoy en el vehículo»
                            └─► reporte: alerta al equipo, aviso al conductor, y el dinero de Divoox
                                 (regalo, Saldo Divoox, promociones) de ese viaje queda en revisión
Con el código encendido en el perfil (todas o solo de noche), o un viaje para otra persona o de un
menor: el camino de siempre con el código (C-PIN-CON-SALIDA, C-PIN-MATA-MAPA).
```

## Comparación con Divoox antes del cambio

| Antes                                                                                                    | Uber                               | Ahora                                                                                           |
| -------------------------------------------------------------------------------------------------------- | ---------------------------------- | ----------------------------------------------------------------------------------------------- |
| El código lo decidía la ciudad (siempre, solo de noche o nunca), y siempre con regalo o con Saldo Divoox | Lo decide el pasajero en su perfil | Lo decide el pasajero en su perfil, apagado de fábrica                                          |
| El pasajero veía su código siempre                                                                       | Solo con el PIN encendido          | Solo con el código encendido                                                                    |
| Lejos del punto, el código era la única salida                                                           | El conductor empieza               | El conductor confirma «Ya tengo al pasajero» y el pasajero acepta el precio desde ahí si cambia |
| Sin protección después de empezar                                                                        | Soporte                            | «No estoy en el vehículo» manda el viaje a revisión                                             |

## Decisión

- La preferencia vive en una tabla nueva, `codigo_viaje_cliente` (una fila por cliente que lo encendió; sin fila = apagado). Las cuentas nuevas y las que ya existían quedan sin código, sin ningún aviso.
- Siguen con código siempre: el viaje para otra persona (C-VIAJE-TERCERO) y el viaje de un menor (C-VIAJES-FIJOS). Ahí quien va en el vehículo no es el dueño de la cuenta. Uber Teen también lo exige.
- Los envíos, los paquetes y Flex conservan su código de entrega: no se tocan.
- El ajuste por ciudad «Código para empezar» deja de decidir en los viajes de pasajeros.
- Protecciones que se quedan: «Llegué» lejos sin código manda el cobro de espera o cancelación a revisión (C-LLEGUE-LEJOS), la alerta de inicio fuera del punto (C-INICIO-FUERA-DEL-PUNTO), el precio desde el punto real a más de 1 km (C-PIN-MATA-MAPA) y las reglas del viaje real (C-REGALO-VIAJE-REAL), que ahora también cuentan el reporte del pasajero.

## Pruebas de aceptación

1. Un cliente nuevo pide un viaje: `pin_requerido = 0`, no ve código, y el conductor empieza sin escribirlo.
2. Con el código encendido («siempre»), el viaje pide código; con «solo de noche», de día no lo pide.
3. Viaje para otra persona: lleva código aunque el cliente lo tenga apagado.
4. A más de 1 km sin código: 409 `CONFIRMAR_LEJOS`; con `conPasajero: true` empieza y queda la alerta.
5. «No estoy en el vehículo» en un viaje en curso: queda el reporte, la alerta y el aviso al conductor; un regalo de ese viaje queda en revisión.
