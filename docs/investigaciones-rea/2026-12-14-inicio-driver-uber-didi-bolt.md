# Inicio de la app del conductor: Uber Driver, DiDi Driver y Bolt Driver (14 dic 2026)

Encargo de Richard por Gerencia: «la tarjeta del gerente se roba toda la pantalla… darle más protagonismo al mapa… ver otras cómo son». Candados C-GERENTE-FUERA-DE-INICIO y C-INICIO-MAPA-PROTAGONISTA. Todos los países.

## Referencia

Uber Driver, DiDi Driver (Australia) y Bolt Driver: la pantalla de inicio, con el conductor desconectado y conectado.

## Evidencia y límites

- No se corrió REA sobre apps de terceros: sus términos lo prohíben. Se leyeron solo páginas públicas oficiales y las fichas de las tiendas, sin cuentas, sin descompilar y sin saltar anti-robots. No hay hash REA.
- No hay capturas públicas del diseño de 2025-2026. Quedan [NV] el tamaño exacto del mapa y de la hoja de abajo en las tres, y casi todo el inicio de Bolt. Para cerrarlo hacen falta capturas propias de Richard (fuera del repositorio), como se hizo con Amazon Flex y DoorDash.

## Hallazgos

**Uber Driver**

- [DOC] Inicio con el mapa y las zonas de demanda, el botón «Go» y las tendencias por hora. Barra de abajo con Inicio, Ganancias, Bandeja y Menú. Fuente: Uber, «Driver app» (uber.com/us/en/drive/driver-app).
- [DOC] Las ganancias tienen su pestaña. El rediseño de 2018 ponía un contador de ganancias arriba. Fuente: Uber Newsroom, 10 abr 2018 (uber.com/newsroom/new-driver-app).
- [DOC] Preferencias con un ícono arriba a la derecha y seguridad con el escudo. Oportunidades, perfil, ajustes, dinero y ayuda van en Menú. Fuente: Uber, «Driver app».
- [INF] No hay persona de soporte ni gerente en el inicio.

**DiDi Driver**

- [DOC] El tiempo en línea empieza al tocar START en el inicio. Fuente: DiDi Australia, «Fatigue prevention feature».
- [DOC] Mapa con la demanda en rojo. Fuente: DiDi Australia, «How high demand works».
- [DOC] Las ganancias del día y de la semana se ven tocando «$» arriba a la derecha. El menú va arriba a la izquierda, con el centro de ayuda. Fuente: DiDi Australia, ayuda para conductores (web.didiglobal.com/au/driver/help).
- [DOC] Botón SOS, filtros de destino y un ícono de regalo para las recompensas. Fuente: App Store, DiDi Driver (Australia).
- [INF] Mapa casi a pantalla completa, sin gerente en el inicio.

**Bolt Driver**

- [DOC] Se conecta desde la app y las solicitudes muestran la recogida, la distancia y la ganancia estimada. Ganancias en tiempo real y soporte dentro de la app. Fuente: Bolt, guía de flotas (bolt.eu).
- [NV] Dónde va la cifra del día, cómo es la hoja de abajo y dónde están seguridad y filtros.

## Tabla comparativa

|                                | Uber                 | DiDi                               | Bolt                          |
| ------------------------------ | -------------------- | ---------------------------------- | ----------------------------- |
| Mapa                           | protagonista [DOC]   | protagonista, con la demanda [DOC] | con navegación [DOC]          |
| Ganancias del día              | pestaña propia [DOC] | «$» arriba [DOC]                   | tiempo real [DOC], lugar [NV] |
| Conectarse                     | Go [DOC]             | START [DOC]                        | en la app [DOC]               |
| Persona o gerente en el inicio | no [INF]             | no [INF]                           | no [INF]                      |

## Patrón común

Mapa casi a pantalla completa, controles pequeños que flotan encima, una sola acción fuerte para conectarse y lo secundario (cuenta, ayuda, oportunidades) en el menú. Ninguna pone a un gerente ni a una persona en el inicio.

## Decisión para Divoox Driver

1. El mapa ocupa la mitad de arriba o más. Arriba flotan el escudo, la píldora de lo ganado hoy y el modo destino, como antes.
2. La hoja de abajo nace plegada, con el estado («Conectado a 1 servicio») y la fila Hoy, Entregas y En línea. Se sube tocando o arrastrando la rayita. Con un pedido o un viaje en curso va entera.
3. Se quita la tarjeta grande del Gerente de Zona. El grupo de WhatsApp de su ciudad pasa a una píldora pequeña, «Grupo», debajo del escudo.
4. El Gerente de Zona va en Cuenta: la fila «Tu Gerente de Zona» abre una hoja con su nombre, Llamar, WhatsApp y «Ver todo en Mi equipo».
5. La explicación de la versión web baja al final de la hoja. Lo que le falta a un conductor nuevo sigue arriba (C-QUE-TE-FALTA).

## Pruebas de aceptación

`e2e/recorrido/inicioMapaProtagonista.spec.ts`, a 375×812 y 320×568, en español y en inglés:

- el nombre del Gerente no sale en el Inicio;
- la hoja plegada mide la mitad de la pantalla o menos;
- conectado, el estado y la fila de hoy se ven sin desplazar, y la rayita sube y baja la hoja;
- «Grupo» es una píldora pequeña;
- en Cuenta, la hoja del Gerente trae su nombre, Llamar y WhatsApp, y «Ver todo» lleva a Mi equipo.

Falla en rojo con el código anterior (el nombre sale en el Inicio en los ocho casos). Además está el candado de código `apps/repartidor/src/candadoGerenteFueraDeInicio.test.ts`.
