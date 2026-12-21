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
