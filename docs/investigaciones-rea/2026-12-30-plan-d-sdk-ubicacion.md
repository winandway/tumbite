# Plan D de ubicación de Driver (Android) · 30 dic 2026

> **Corrección del mismo día, después de escribir esta ficha.** Una medición posterior en producción cambió la causa más probable: en la mayoría de los cortes con «posición vieja» el teléfono no repite una posición, se queda MUDO varios minutos y al volver entrega todo junto. Falta saber si el fabricante congela la app o si el procesador se duerme. Por eso el orden queda así:
>
> 1. **Plan A:** motor propio, con un experimento que mantiene despierto el teléfono de la mitad de los conductores y se compara con la otra mitad.
> 2. **Plan B:** Transistor, solo en teléfonos nuestros mientras no se compre (licencia, 3.5 y 3.6).
> 3. **Plan D:** Traccar Client SDK. Es gratis, de código abierto y se puede repartir a conductores sin comprar nada.
> 4. La «fuente de respaldo» de la sección 9 queda para los teléfonos donde Google sí repite la posición.

Todos los países (hoy pesa en Venezuela) · Driver Android. Solo lectura: no se crearon cuentas, no se pidieron pruebas, no se instaló nada.

Etiquetas: [DOC] publicado por quien lo dice · [OBS] visto directo (código propio, repositorio público, incidencia) · [INF] inferencia · [NV] no comprobado. Sin REA nuevo: esta ficha es documental; no se analizó ningún paquete de terceros.

Suma a `2026-12-30-motor-de-ubicacion-driver.md`, `2026-12-24-ubicacion-que-no-se-pierde.md` y `2026-12-15-desconexiones-conductor.md`. No las repite.

## 1. Veredicto

- **No hay un SDK estándar.** El estándar es un patrón: servicio en primer plano de tipo ubicación, permiso de fondo, batería sin restricción, inicio automático en la marca y avisar al conductor. [INF sobre las fuentes de la sección 3]
- **Ningún SDK evita los cierres del fabricante.** Todos corren dentro del proceso de nuestra app.
- **Plan D: no comprar otro SDK.** Cambiar de fuente de ubicación en los teléfonos donde Google se queda pegado, y completar el «kit de supervivencia» del motor propio.

## 2. Algo que cambia el planteamiento

- [OBS] El candado C-RESCATE-GPS (30 dic, `CANDADOS.md`) ya anota una causa medida con la 0.1.245: la mayoría de los cortes que quedan son teléfonos con el servicio vivo y con red cuya fuente de Google repite una posición vieja. El encargo de esta ficha decía que la causa no se sabía. El arreglo está construido y sin medir en teléfonos reales.
- [DOC] Hay un reporte público igual, del 18 dic 2026, con el módulo del plan B: la fuente de Google entregó posiciones con hora fresca pero clavadas mientras el auto avanzaba, en un Samsung con Android 16; otra app en el mismo teléfono recibió lo mismo. El autor del módulo contestó que el GPS directo probablemente daría igual, y no ofreció arreglo. https://github.com/transistorsoft/react-native-background-geolocation/issues/2700
- [INF] Por lo tanto, el plan B (Transistor) probablemente no cura esa parte: usa la misma fuente de Google y exige Play Services (https://github.com/transistorsoft/react-native-background-geolocation/issues/2400).
- [INF] Nuestro rescate solo se dispara con posición ausente o de más de noventa segundos. Una posición clavada con hora fresca, como la del reporte, no la detectaría. Hay que medirlo antes de darlo por problema nuestro.

## 3. Qué usan los grandes

### Lo dice la empresa

| Empresa                              | Qué dice                                                                                                         | Fuente                                                                                                                          |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Uber (29 may 2019)                   | Un servicio propio en primer plano, «sticky», mantiene viva la app de conductores y la revive                    | https://www.uber.com/us/en/blog/activity-service-dependency-android-app-architecture/                                           |
| Uber (ayuda, sin fecha)              | La optimización de batería puede sacar al conductor de línea; pide desactivarla                                  | https://help.uber.com/en/driving-and-delivering/article/stay-online-with-driver-app?nodeId=b4664915-3e7a-4a40-8094-580a0fc6ab98 |
| Bolt (ayuda, sin fecha)              | Desactivar el ahorro de batería mientras se conduce                                                              | https://bolt.eu/es-py/support/articles/115002913633/                                                                            |
| Lalamove (blog, probable 4 nov 2026) | Pantalla de diagnóstico con revisiones: ahorro de energía, mostrar sobre otras apps, botón flotante, no molestar | https://www.lalamove.com/en-ae/blog/missing-orders-run-app-diagnosis-dont-miss-out-on-any-orders                                |

### Lo dice el proveedor (Google), sobre navegación, no sobre sobrevivir en segundo plano

- FREE NOW, Rapido, Namma Yatri y BluSmart usan Navigation SDK o los servicios de movilidad. [DOC, fechas no comprobadas] https://cloud.google.com/customers/free-now · https://cloud.google.com/customers/rapido-maps · https://mapsplatform.google.com/resources/blog/namma-yatri-building-a-multi-modal-ride-hailing-platform-with-google-maps-platform/

### Se supone o no se encontró

- DoorDash, Rappi, Grab, Gojek, inDrive, Lyft, Glovo: no se encontró fuente primaria sobre su motor de ubicación. [NV] Glovo y Lyft no se buscaron por separado; las ofertas de empleo se buscaron una sola vez.
- Rappi tuvo en 2022 una alianza con Infinix: era descuento en teléfonos, sin nada técnico publicado. https://www.larepublica.co/empresas/los-repartidores-de-rappi-tienen-descuentos-en-celulares-tras-la-alianza-con-infinix-3459649 [DOC, visto solo por resumen de búsqueda]

## 4. Por qué ninguno evita los cierres del fabricante

- [DOC] Un SDK es código dentro de la app: le aplican las mismas reglas. Forzar detención cancela en Android 15 todo lo pendiente hasta que la persona abra la app: https://developer.android.com/about/versions/15/behavior-changes-all
- [OBS, ficha del 15 dic, F2b] Con batería «Restringida» murieron igual Driver y Traccar en el emulador.
- [DOC] Para Tecno, dontkillmyapp dice que no hay solución conocida del lado del programador: https://dontkillmyapp.com/tecno
- [DOC] Un reporte del 6 oct 2026 avisa que las rutas de esa guía ya no coinciden con HiOS 15 y XOS 15, y lista las nuevas (actividad en segundo plano, quitar «detener la app si está inactiva», inicio automático en Phone Master, candado en recientes): https://github.com/urbandroid-team/dont-kill-my-app/issues/4394
- [OBS, un solo reporte, mecanismo sin confirmar] 18 nov 2026: un TECNO con Android 15 congeló una app con servicio en primer plano aun con lista blanca de batería e inicio automático: https://github.com/OpenIPC/vectis/issues/107
- [DOC] HyperTrack admite que su SDK no controla esos cierres y remite a lista blanca manual: https://www.hypertrack.com/docs/whitelisting/
- [DOC] La licencia de Transistor (sección 9.2) no garantiza entrega ni puntualidad y nombra la gestión de energía del fabricante: https://docs.transistorsoft.com/assets/pdf/Transistor-Software-License-Agreement.pdf
- [NV] No se encontró programa público de Transsion ni de Honor para que un desarrollador pida lista blanca. No prueba que no exista.

Excepciones reales de Android para volver a arrancar el servicio desde atrás [DOC] https://developer.android.com/develop/background-work/services/fgs/restrictions-bg-start : push de alta prioridad (se degrada si no muestra nada), tocar una notificación, geocerca o cambio de actividad, reinicio del teléfono, batería sin optimizar, permiso de mostrar sobre otras apps con ventana visible (Android 15+), dispositivo acompañante, alarma exacta pedida por el usuario. Ninguna evita que el fabricante congele o fuerce el cierre.

## 5. Candidatos

Cuenta común: 8 h × 30 días. 500 conductores = 120.000 horas al mes, 15.000 turnos. 5.000 = 1.200.000 horas, 150.000 turnos.

| Candidato                        | Vivo (dic 2026)                                                | ¿Rastrea solo en segundo plano?                                               | RN / Expo                                | Sin red                                | Precio publicado                                                              | 500                                        | 5.000                   | Prueba                                                 | Datos                 | Amarre   |
| -------------------------------- | -------------------------------------------------------------- | ----------------------------------------------------------------------------- | ---------------------------------------- | -------------------------------------- | ----------------------------------------------------------------------------- | ------------------------------------------ | ----------------------- | ------------------------------------------------------ | --------------------- | -------- |
| Transistor                       | Sí, cambios hoy [OBS]                                          | Sí, servicio propio                                                           | Sí / Sí                                  | SQLite y reenvío                       | 399 USD una vez, 1 app; mantenimiento 199 al año opcional                     | 399                                        | 399                     | Depuración gratis; llave de 30 días                    | Solo nuestro servidor | Bajo     |
| Traccar Client SDK               | Sí, 1.1.5 del 17 dic; nació en may 2026                        | Sí                                                                            | RN sí; exige ajuste de Kotlin; Expo [NV] | Cola SQLite                            | Gratis, Apache 2.0                                                            | 0                                          | 0                       | No aplica                                              | Nuestro servidor      | Nulo     |
| HyperTrack                       | Sí                                                             | Sí [DOC]; usa push para revivir                                               | Sí / plugin Expo                         | Sí en nativo [DOC]                     | 0,10 a 0,35 USD por turno (Location Intelligence) o 10 USD por usuario al mes | 1.500 a 5.250 por turno; 5.000 por usuario | 15.000 a 52.500; 50.000 | Entorno de pruebas limitado; piloto pago de 10.000 USD | Sus servidores        | Alto     |
| Radar                            | Sí                                                             | Sí, modo continuo con servicio                                                | Sí / Sí                                  | El modo continuo no reenvía lo fallido | Desde 0,02 USD por usuario rastreado al mes; contrato anual con cotización    | desde 10                                   | desde 100               | Sin plan gratis; validación técnica                    | Sus servidores        | Alto     |
| Google Driver SDK + Fleet Engine | Sí; el paquete RN está en beta y pide RN 0.87 (tenemos 0.86.3) | Envía a Fleet Engine; la documentación leída no habla de servicio propio [NV] | Beta                                     | Reanuda al volver la red               | Por viaje completado, negociado; no público                                   | no público                                 | no público              | Contrato con ventas                                    | Google                | Muy alto |
| Google Navigation SDK            | Sí                                                             | Es navegación, no rastreo                                                     | Sí                                       | —                                      | 25 USD por 1.000 destinos, 1.000 gratis al mes                                | según viajes                               | según viajes            | Cupo gratis                                            | Google                | Medio    |
| Roam.ai                          | Repositorio RN sin cambios desde dic 2025 [OBS]                | Sí según su documentación                                                     | Sí / [NV]                                | [NV]                                   | No público                                                                    | no público                                 | no público              | [NV]                                                   | Sus servidores        | Alto     |
| Tracelet                         | Sí, activo [OBS]                                               | Sí                                                                            | Sí (paquete con versiones tempranas)     | Sí [DOC]                               | Gratis, Apache 2.0                                                            | 0                                          | 0                       | No aplica                                              | Nuestro servidor      | Bajo     |

Fuentes: https://docs.transistorsoft.com/purchase/ · https://docs.transistorsoft.com/help/faq/ · https://www.traccar.org/traccar-client-sdk/ · https://github.com/traccar/traccar-client-sdk · https://www.hypertrack.com/pricing · https://www.hypertrack.com/docs/install-sdk-android · https://www.hypertrack.com/terms · https://radar.com/pricing · https://docs.radar.com/sdk/tracking.md · https://radar.com/terms · https://github.com/googlemaps/react-native-driver-sdk · https://developers.google.com/maps/documentation/mobility/driver-sdk/on-demand · https://developers.google.com/maps/billing-and-pricing/pricing · https://github.com/roam-ai/roam-reactnative · https://github.com/Ikolvi/Tracelet

Descartados además: Bluedot y Foursquare Movement son de geocercas y lugares, no de seguimiento continuo (precio de Bluedot no público). HERE, Mapbox y TomTom venden mapas y navegación; no se halló un producto suyo que resuelva la supervivencia [NV, revisión superficial]. Huawei Location Kit necesita servicios de Huawei y no aplica a Tecno, Infinix ni a los Honor con Google [INF].

### Venezuela

- [DOC] Venezuela no está en los territorios prohibidos de Google Maps Platform (página modificada en 2022): https://cloud.google.com/maps-platform/terms/maps-prohibited-territories
- [DOC] HyperTrack excluye países bajo embargo de Estados Unidos sin nombrarlos; los términos de Radar no traen lista.
- [INF] Las sanciones de Estados Unidos a Venezuela apuntan sobre todo al gobierno y no impiden vender un SDK a una empresa de Estados Unidos. No es asesoría legal. [NV] No se revisó la cobertura de cada proveedor.

### Promesas por escrito

Ninguno de los revisados promete resultados en HONOR, TECNO o Infinix ni ofrece acuerdo de servicio en sus páginas públicas. [OBS, sobre lo leído]

## 6. Quejas independientes de los tres mejores

- Transistor [OBS, GitHub]: posición clavada (issue 2700, abierto); inicio de ruta perdido en Samsung A18, Android 17 (2701, abierto); huecos en Vivo, respondido con la guía dontkillmyapp y cerrado por inactividad (2579); cortes a mitad de viaje sin causa confirmada (2644); Honor sin Google no funciona (2400).
- Traccar SDK [OBS]: apagón de rastreo por una falsa salida de «quieto» estando detenido (issue 26, abierto); falla de tiempo del servicio en primer plano en el arranque de Flutter (27). Es joven y tiene pocos usuarios.
- HyperTrack: poco material independiente; su propia documentación reconoce cierres por fabricante. [NV]
- No se hallaron reportes recientes específicos de Tecno o Infinix en Transistor (los dos que nombran Infinix son viejos y de otro tema).

## 7. Diagrama del plan D

```mermaid
flowchart TD
  A[Servicio propio vivo] --> B{Google da posición buena}
  B -- sí --> C[Enviar]
  B -- no o repetida --> D[Rescate con GPS, ya construido]
  D --> E{Se repite en este teléfono}
  E -- no --> C
  E -- sí --> F[Plan D: cambiar la fuente a GPS del sistema por un rato]
  F --> C
  A -. el fabricante lo cierra .-> G[Push visible, guía por marca, botón Arreglar]
```

## 8. Comparación con lo nuestro

| Capacidad                                          | Nosotros hoy [OBS código]                   | Falta para el plan D                                                   |
| -------------------------------------------------- | ------------------------------------------- | ---------------------------------------------------------------------- |
| Servicio propio `START_STICKY`, cola, envío nativo | Sí                                          | —                                                                      |
| Candado de CPU y alarma vigía                      | Sí (`Candado.kt`, `Vigia.kt`)               | —                                                                      |
| Rescate con GPS ante posición vieja                | Sí, construido hoy                          | Medirlo                                                                |
| Fuente del sistema (`FuenteSistema`)               | Existe, solo para teléfonos sin Google      | Usarla también cuando Google se pega                                   |
| Detectar posición clavada con hora fresca          | No visto [INF]                              | Registrar primero cuánto difiere del GPS                               |
| Ventana flotante                                   | Permiso bloqueado a propósito en `app.json` | Solo si las mediciones piden revivir; es un paso más para el conductor |
| Guía por marca                                     | Sí                                          | Actualizar rutas de HiOS 15 y XOS 15                                   |

## 9. Decisión recomendada

**Plan D (único): fuente de respaldo sostenida en el motor propio.** Cuando en un teléfono el rescate se dispare varias veces seguidas, el servicio deja la fuente de Google y se suscribe al GPS del sistema por un tiempo; después vuelve a Google. Se sustituye una por otra, nunca las dos juntas (así no choca con lo que C-RESCATE-GPS prohíbe tocar). Automático, sin botón ni interruptor para el conductor (C-MOTOR-UNICO).

- Costo: 0 USD. Más batería mientras esté activo [INF].
- Tiempo: unas horas de trabajo de la sesión de desarrollo, con pruebas primero en rojo [INF]; después, al menos 72 horas de medición en teléfonos reales y la revisión de la tienda.
- De Richard: nada.
- Precondición: que C-RESCATE-GPS haya corrido y muestre en `durante` que el GPS rescata. Si el GPS tampoco da posición, este plan no sirve y la causa es el teléfono o el lugar.
- Referencia de diseño: Traccar ya trae esa elección (ajuste `preferPlatformProviders`, clase `AndroidLocationSource`), Apache 2.0. [OBS código] Es inferencia que evite el pegado: no está probado.

**Segundo mejor:** montar Traccar Client SDK en una compilación de prueba con la fuente del sistema, como segunda opinión independiente. Gratis. Cerca de un día de sesiones más la medición [INF]. Riesgo: joven, otro protocolo, ajuste de Kotlin en la compilación.

**Sobre el plan B, aviso antes de gastar:**

- [DOC] La llave de prueba de 30 días es solo para evaluar; la licencia (3.5 y 3.6) no permite repartirla, ni tampoco compilaciones de depuración, a usuarios finales. Medir con conductores reales exige comprar, y no hay reembolso (5.4).
- [INF] No atacaría la parte de posición pegada.
- Recomendación: medir C-RESCATE-GPS antes de pagar.

## 10. Pruebas de aceptación

1. En rojo: fuente de Google simulada que repite una posición vieja; tras varios rescates el motor queda suscrito solo al GPS del sistema.
2. En rojo: pasado el plazo vuelve a Google; nunca dos suscripciones.
3. Con la ubicación apagada o sin permiso, no cambia nada y el aviso al conductor sale igual.
4. Emulador Android 16: con Google mudo, llegan posiciones nuevas moviéndose.
5. Teléfonos reales Tecno o Infinix, Honor y Redmi, 60 minutos en movimiento con pantalla apagada: comparar huecos contra la versión anterior y anotar consumo de batería.
6. Producción, 72 horas: baja el porcentaje de tiempo conectado sin posición fresca con internet bueno.

## 11. No comprobado

- Cómo funcionan por dentro las apps de terceros.
- Que el plan D cure el pegado; no hay ningún teléfono real medido.
- Que la causa del reporte de Samsung sea la misma que la nuestra.
- Precios reales de Google Mobility, Roam, Bluedot; descuentos y mínimos de Radar y HyperTrack.
- Cobertura y contratación desde Venezuela proveedor por proveedor; sanciones con abogado.
- Listas blancas de Transsion u Honor para desarrolladores.
- Reglas de Play para «mostrar sobre otras apps» en apps de conductores.

## 12. Tarea

`[para: desarrollador]` Medir C-RESCATE-GPS en teléfonos reales (incluida la distancia entre lo que da Google y lo que da el GPS en cada rescate) y, si el GPS rescata pero el pegado se repite, construir la fuente de respaldo sostenida (sección 9). Motivo: es el plan D sin costo y ataca la causa medida.
