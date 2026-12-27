# C-OFERTA-SOBRE-BLOQUEO y C-MAPA-CUADRA-AL-ACEPTAR (21 dic 2026) — todos los países, Android

## Qué se rompía

- Prueba de Richard en Novi (21 dic 2026, videos IMG_5951 e IMG_5952): con el celular bloqueado la
  oferta solo sonaba y aparecía en la lista de avisos. Tuvo que poner el PIN y abrir Driver: la oferta
  salió con cuatro segundos.
- El aviso «Esta carrera ya no es tuya, no vayas» se quedaba pegado en la pantalla bloqueada.
- Al aceptar, con el carro quieto, el mapa quedaba con el norte arriba y la línea saliendo por
  detrás. Tuvo que tocar «centrar» para que mirara hacia donde iba.

## Causa real

- La oferta era un aviso normal de Expo. Android no abre una app encima del bloqueo sin un intent
  de pantalla completa.
- El rumbo solo se recalculaba cuando cambiaba la posición. Quieto, la línea llegaba después y nadie
  volvía a girar la cámara. Además, en Android el primer giro se pierde mientras el mapa carga.

## Qué se hizo

- Módulo propio `packages/oferta-bloqueo` (Kotlin):
  - Pone un aviso con `setFullScreenIntent`, categoría llamada, prioridad máxima, canal «ofertas» y
    `setTimeoutAfter` con lo que dura la oferta.
  - El oyente de la actividad pone `setShowWhenLocked` y `setTurnScreenOn` SOLO cuando Driver se abre
    desde ese aviso.
  - Al cerrarse la oferta: si aceptó, pide desbloquear; si no, suelta el bloqueo.
- Servidor (`notificaciones.ts`):
  - Al teléfono con la capacidad `oferta-pantalla-completa`, la oferta va como aviso de DATOS
    (`tipo: oferta_pantalla`, con sus textos, su id y su vigencia).
  - A los demás, igual que antes.
- Driver declara la capacidad solo si trae el módulo y Android le deja (`canUseFullScreenIntent`).
- La tarea de fondo `divoox-despertar-rastreo` pinta la oferta. Si el aviso nativo falla, sale uno
  normal por el canal de ofertas.
- Hoja «Ve las ofertas con el celular bloqueado» (Android 14+, sin permiso). «Ahora no» la calla
  siete días. Nunca insiste.
- Al abrir la app se quitan de la bandeja los avisos de oferta y los de viaje («ya no es tuya»).
- Mapa:
  - `hayQueRecalcularRumbo` recalcula también al llegar la línea.
  - La cámara se repite a los 700 ms y a los 1800 ms de tener el mapa.

## Lo que salió en el emulador (21 dic 2026) y se arregló en el mismo trabajo

- **Bandeja llena:** con varias notificaciones sueltas, Android 16 las agrupa y las silencia, y la
  pantalla completa no salía. La oferta va en su propio grupo y quita las ofertas viejas antes de salir.
- **Aceptar encima del bloqueo:** Driver se iba detrás del bloqueo antes de que llegara el viaje.
  Ahora aceptar pide el PIN en el mismo toque, y el módulo no suelta el bloqueo mientras el conductor
  lo escribe.
- **El mapa al aceptar (C-MAPA-CUADRA-AL-ACEPTAR):** la cámara se vuelve a poner dos veces al cargar
  y al volver la app al frente. Después de cada movimiento se lee hacia dónde quedó y se corrige si no
  mira hacia donde va el conductor. Parado, el temblor del GPS ya no gira el mapa: manda la línea,
  mirando cincuenta metros adelante. Visto en el registro de la app de pruebas: rumbo 48, cámara 48.
- **El viaje recién aceptado:** si la primera lectura no lo trae, la app vuelve a preguntar a los
  1,5, 3,5 y 7 segundos. Antes, en el emulador, tardó casi un minuto en abrir la pantalla del viaje.

## Cómo comprobar

- `apps/repartidor/src/ofertaBloqueo.test.ts`, `apps/repartidor/src/viajes/mapaCuadraAlAceptar.test.ts`
  y `apps/servidor/src/ofertaCanal.test.ts` (C-OFERTA-SOBRE-BLOQUEO). Las tres se vieron en rojo sin
  el arreglo.
- En el teléfono:
  1. Conectado, se bloquea la pantalla.
  2. Llega una oferta: se enciende la pantalla y sale la hoja de la oferta encima del bloqueo.

## Qué NO tocar

- Nada de `SYSTEM_ALERT_WINDOW` (C-SIN-VENTANA-ENCIMA): la prueba lo revisa en el módulo.
- Driver no queda siempre sobre el bloqueo: solo con la oferta.
- La declaración de Play Console del permiso `USE_FULL_SCREEN_INTENT` se contesta con la verdad:
  la app no es de llamadas ni de alarmas; el permiso lo activa el conductor.

## C-OFERTA-MUDA (26 dic 2026) — todos los países, Android, solo servidor

### Qué se rompía

- Con un aviso de Driver sin atender en la bandeja, la oferta de viaje llegaba **muda**.
- Le podía pasar a cualquier conductor con Android 16 sin el permiso de pantalla completa: su oferta iba
  como aviso normal.

### Causa real

- Android 16 junta a la fuerza el siguiente aviso normal de la misma app y lo marca silencioso
  (`FLAG_SILENT`).
- El servidor solo mandaba la oferta por datos al teléfono que declara `oferta-pantalla-completa`, y
  Driver la declara solo si Android le deja la pantalla completa. Ese permiso no hace falta: hace
  falta que la versión traiga el módulo.

### Medición (emulador, Android 16, registro del sistema `notification_alert`; la hizo la sesión que encargó este arreglo)

- Aviso normal con otro sin atender: silencioso.
- Oferta por datos, con uno y con dos avisos sin atender: suena.
- Oferta por datos con el permiso negado (`FSI_REQUESTED_BUT_DENIED`), con la app detrás y sin
  proceso: sale como aviso de la app y suena.
- **Sin medir:** el efecto en teléfonos reales de conductores después de publicar.

### Qué se hizo

- `pintaLaOferta` en `notificaciones.ts`: la oferta va por datos también a la Driver de Android
  0.1.160 o más nueva con el canal de ofertas, aunque no declare la capacidad. La versión se compara
  por números.
- Sin columnas ni consultas nuevas: la misma lectura de los teléfonos trae `app`, `plataforma` y
  `version`.

- **Nadie se queda sin oferta** (condición de Gerencia, `rescatarRechazadas`): si Expo rechaza la que iba
  por datos, ese teléfono recibe una sola vez el aviso normal. Si ya salió, o si no se sabe (corte de
  red, 5xx, respuesta rota), no se repite: serían dos avisos. Los reintentos de siempre no cambiaron.
- **Lo que no se puede rescatar desde el servidor:** Expo la tomó y Google falló después. Eso se sabe por
  el recibo, que se pide minutos más tarde, con la oferta ya vencida. Le pasa igual al aviso normal.

### Versiones comprobadas leyendo el código con que se compiló cada una

- 0.1.155 (`e9a05cecf0`): no trae el módulo. Queda fuera.
- 0.1.160 (`cdb885ce1b`), 0.1.164, 0.1.169, 0.1.174, 0.1.188 (`1b3950ce1d`), 0.1.192, 0.1.196, 0.1.197 y
  0.1.200 (`275ad199e9`): `ofertaBloqueo.ts` y el módulo de Android son idénticos en todas. Ninguna mira
  el permiso para pintar: `mostrar` solo pide que los avisos estén permitidos, y si falla, la app pone
  uno normal por el canal de ofertas.
- Con la app a la vista no hay aviso en la bandeja: la hoja de la oferta sale al instante con su alarma,
  igual que en quien ya declaraba la capacidad.

### Qué ofertas cubre

- **Sí** (llevan `oferta: true` y su número): viajes, envíos, carga, camiones y mudanzas
  (`avisoOfertaOperacion`), cliente fijo y viaje directo, comida (`AVISOS.ofertaNueva`), prueba de timbre
  y timbre de bienvenida.
- **No:** la ruta de Flex (`flex/avisosFlex.ts`): sale como aviso normal de tipo «flex» y puede llegar
  muda. La app no la sabe pintar por datos: hace falta una Driver nueva. Tampoco los avisos que no son
  una oferta («hay un cliente cerca», «hay mucha demanda»).

### Cómo comprobar

- `apps/servidor/src/ofertaCanal.test.ts` (C-OFERTA-MUDA): seis pruebas en rojo con el código de antes
  (corrida 52027949653, 26 dic 2026).

### Qué NO tocar

- No volver a pedir el permiso de pantalla completa para mandar la oferta por datos.
- No comparar versiones como texto: «0.1.99» quedaría por encima de «0.1.160» y esa oferta se pierde.
- No quitar las condiciones de `pintaLaOferta`: sin el módulo, sin el canal o sin el número de la oferta,
  la app no muestra nada.
- No quitar de Driver la tarea `divoox-despertar-rastreo` ni `ofertaDesdeFondo`: desde este cambio toda
  oferta de Android depende de ellas.
