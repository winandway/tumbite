# Vehículos guardados sin fotos: investigación y decisión

**Fecha:** 26 dic 2026 · **Rama:** `fase-vehiculo-sin-fotos-26dic` · **Quién pidió:** Gerencia, por el caso de los 103 conductores · **País:** todos.

## 1. Referencia estudiada

| Qué                                 | Qué se miró                                                                        |
| ----------------------------------- | ---------------------------------------------------------------------------------- |
| Nuestro panel, en un servidor local | La pantalla «Cuentas trabadas» y Configuración con la lista y el interruptor (REA) |
| Nuestro código de Driver            | Dónde se guarda el vehículo y dónde se piden las fotos                             |
| Nuestro código del servidor         | Quién entra a «Cuentas trabadas» y dónde se enciende el recordatorio               |
| Producción, solo lectura            | Cuántos son, de qué ciudad, desde cuándo y qué ve hoy cada quien                   |

No se estudió a ningún tercero: es un hueco propio, entre dos pasos de nuestro registro.

## 2. Evidencia y sus limitaciones

**Paquete REA:** `docs/investigaciones-rea/evidencia-rea-2026-12-26-vehiculo-sin-fotos.json.gz` (1 registro, escenario de navegador sobre nuestro panel en un servidor local con base vacía de ejemplo).
**sha256 del .gz:** `6d71e43d80989c11961c0bbab67d9f1a2fa9c6d53abc6c73c730af04b28eac4a`

- R1 [REA ev_fe6078ee] Al abrir «Cuentas trabadas», el panel pide por GET la lista de trabadas y la lista nueva de vehículos sin fotos. Al abrir Configuración pide por GET el tablero del recordatorio. En todo el recorrido no hubo ninguna llamada que escriba (ni POST ni PUT): mirar la lista y el interruptor no cambia nada ni manda mensajes. No hubo errores de página.
- C1 [OBS, nuestro código] «Agrega tu vehículo» de Driver tiene tres pasos: tipo, datos y fotos. Al tocar «Seguir» en los datos, el vehículo ya queda guardado en el servidor, en estado «registrado». Las fotos se suben después, una por una. Está hecho así para no perder lo escrito.
- C2 [OBS, nuestro código] Al volver a abrir la app, el conductor caía en el inicio. La tarjeta «Qué te falta» decía «Sube la foto de tu moto», pero su botón lo llevaba a otra pantalla, no al paso de las fotos de ese vehículo.
- C3 [OBS, nuestro código] «Cuentas trabadas» solo miraba a quien ya «puede trabajar». Sin la foto del frente nadie puede (regla «foto del vehículo para empezar»), así que estos casi nunca entraban.
- C4 [OBS, nuestro código] El recordatorio «foto del vehículo» es un paso del vigilante de registros. Solo corre en las ciudades con todos los recordatorios encendidos.
- P1 [OBS, producción en solo lectura, 26 dic] 105 vehículos en «registrado» sin ningún documento; 103 de conductores reales: 40 en Ciudad Guayana, 35 en Valencia, 14 en El Vigía y 16 repartidos en otras 14 ciudades. 67 motos, 34 carros. Del 18 al 26 de diciembre entraron 186 vehículos por la app y 27 quedaron así: uno de cada siete.
- P2 [OBS, producción en solo lectura] 100 de los 103 tienen un solo vehículo y solo uno intentó subir una foto: no es una subida perdida. 49 no tienen Driver registrada en ningún celular y 18 tienen una versión muy vieja: a esos no les llega ni la tarjeta ni el aviso de la app.
- P3 [OBS, producción en solo lectura] Solo 15 estaban en «Cuentas trabadas» y no existía ninguna lista que los juntara. El recordatorio solo estaba encendido en El Vigía y Tucaní.

### Límites

- El registro de REA se tomó con la base local vacía: prueba qué llama la pantalla y que no escribe, no los números. Los números salen de producción en solo lectura.
- La sesión local de ejemplo y la dirección local del panel se quitaron del paquete antes de guardarlo.
- La parte de Driver se comprobó con sus pruebas, no en un teléfono. Falta verla en el emulador antes de compilar la versión.
- [NV] A cuántos de los 103 les llegará de verdad un recordatorio: depende de quién confirmó su WhatsApp y de los topes del día. El tablero de Configuración lo cuenta por ciudad.

## 3. Diagrama técnico

```mermaid
flowchart TD
  A[Driver: guarda los datos del vehículo] --> B{¿Subió la foto del frente?}
  B -->|sí| Z[Sigue a revisión, como siempre]
  B -->|no, cerró la app| C[Vehículo «registrado» sin fotos]
  C --> D[Driver, al abrir: va directo a las fotos de ese vehículo]
  C --> E[Lista «Vehículo sin fotos»: operaciones y Gerente de su ciudad]
  E --> F[Un toque: WhatsApp de quien mira, con el mensaje escrito]
  C --> G{¿Pasó un día?}
  G -->|sí| H[Motivo propio en «Cuentas trabadas»: a una persona, sin aviso automático]
  C --> I{¿Su ciudad tiene el recordatorio encendido?}
  I -->|no: así nace| J[No sale nada]
  I -->|sí| K[Recordatorio de la foto, con los topes de siempre]
  D --> L[Sube la foto]
  F --> L
  K --> L
  L --> M[Sale de la lista y de trabadas]
```

## 4. Comparación con lo que había

| Parte                    | Antes                                       | Ahora                                                              |
| ------------------------ | ------------------------------------------- | ------------------------------------------------------------------ |
| Driver al volver a abrir | Inicio; la tarjeta llevaba a otra pantalla  | Directo al paso de fotos de ese vehículo                           |
| Terminar sin foto        | El botón se veía activo                     | Deshabilitado, y dice que falta la foto del frente                 |
| Operaciones              | Ninguna lista los juntaba                   | Lista «Vehículo sin fotos» con ciudad, celular y botón de WhatsApp |
| Gerente de Zona          | No los veía                                 | La misma lista, solo de su ciudad                                  |
| Cuentas trabadas         | Solo 15 de 103                              | Todos, con motivo propio, pasado un día                            |
| Recordatorio             | Atado al interruptor general de cada ciudad | Interruptor propio por ciudad, con el conteo; nace como estaba     |

## 5. Decisión

- Una sola regla en el servidor decide quién está «con el vehículo sin fotos» y la usan la lista, el motivo de trabadas y el tablero.
- Solo vehículos con motor. La bicicleta y «a pie» no llevan fotos.
- Solo quien nunca terminó un viaje y no puede trabajar. A quien ya trabajaba la foto no lo frena.
- El recordatorio de una ciudad encendida aparte tiene su propio cupo del día y solo pide la foto, también por WhatsApp.
- El motivo entra a trabadas pasado un día, no tres: Gerencia pidió que aparezcan todos.
- Por este motivo no sale ningún aviso automático de trabadas ni el correo de «nuevos trabados». El canal es la lista, con una persona escribiendo, y el recordatorio por ciudad.
- El recordatorio no se enciende en ninguna ciudad nueva. Queda el botón y el conteo: la decisión es de Richard.
- Driver no cambia el orden del registro. Solo vuelve a las fotos.

## 6. Pruebas de aceptación

- Servidor: `vehiculoSinFotos.test.ts` y `recordatorioFotoVehiculo.test.ts`.
- Panel: `VehiculosSinFotos.test.tsx`.
- Driver: `vehiculoSinFotoLogica.test.ts`.
- Candado: `docs/candados/C-VEHICULO-SIN-FOTOS.md`.
