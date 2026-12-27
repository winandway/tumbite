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
- Al abrir la app se quitan de la bandeja los avisos de viaje («ya no es tuya»); los de oferta, ver
  «La oferta salía muda», abajo.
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

## La oferta salía muda al arrancar Driver encima del bloqueo (27 dic 2026)

- **Qué se rompió:** Driver quitada de recientes y celular bloqueado: ni se veía ni sonaba, tres de tres
  en el emulador.
- **Causa (medida):** Driver arranca sin la oferta y la trae unos 3 segundos después. En ese hueco
  «no hay oferta» se tomaba por «se cerró» y volvía el bloqueo, y la limpieza de la bandeja quitaba el
  aviso que estaba sonando. Con la app detrás, la alarma propia ya no empieza.
- **Qué se hizo:**
  - `crearGuardiaBloqueo` no suelta el bloqueo hasta que la oferta se vio. Si no carga en 35 segundos,
    lo suelta.
  - El aviso del sistema se quita solo cuando la alarma propia ya suena (`playing` de verdad) con la app a
    la vista, al aceptar, rechazar o vencer, o cuando el servidor dice que ya no hay ofertas. No haber
    podido leerlas no cuenta como «no hay».
  - Con la app detrás, el aviso se queda.
- **Comida, envíos y cargas** usan el mismo camino (`Inicio.tsx`, `useAlarmaOferta`).
- **La tapa (lo pidió el revisor):** mientras Driver está encima del bloqueo, con el teléfono bloqueado y
  sin oferta a la vista, `TapaBloqueo.tsx` cubre toda la app con la marca y «Cargando la oferta…». No deja
  pasar toques, y las ventanas que quieran abrirse esperan (`VentanasEnEspera` en `Hoja.tsx`). Si aceptó y
  canceló su clave, dice «Desbloquea para seguir» y al tocarla la pide.
  Envuelve la app entera en `_layout.tsx`: permisos, versión nueva (también la obligatoria), foto y
  divulgación de ubicación salen cuando la tapa se quita.
- **Abierta por una oferta:** la primera carga pide las ofertas a la vez que el estado y sale sin esperar la
  pregunta corta; una vez y solo en esa apertura. El tope es lo que dura la oferta (35 segundos). Una de
  tres ofertas medidas tardó unos 23 segundos en salir: la causa está **sin confirmar**.
- **Sin oferta, no se espera:** si el servidor contestó bien que no hay ninguna, vuelve el bloqueo ya. Una
  lectura fallida, hecha con la app detrás o de antes de volver al frente no cuenta
  (`cargaDiceQueOfertasHay`).
- **Vista en ROJO** con cada fallo puesto de nuevo, uno por uno. **SIN MEDIR** en Android con este arreglo.

## Con el volumen multimedia en cero (C-OFERTA-CON-VOLUMEN-EN-CERO, 27 dic 2026)

- **Qué se rompió (medido en el emulador):** multimedia en cero y notificaciones en cinco: cero segundos de
  sonido. Driver quitaba el aviso y su alarma sale por el volumen multimedia; silenciada, Android igual dice
  que «suena».
- **Qué se hizo:** por debajo del 20 % de multimedia (`VOLUMEN_MINIMO`) la alarma propia ni empieza y suena el
  aviso, por el volumen de notificaciones. Si ya está puesto se deja; con la app a la vista no hay ninguno y
  se pone. Se quita al aceptar, rechazar, vencer o perderla. Nunca suenan los dos.
- **Límites:** el tono del aviso dura unos 29 segundos y la oferta 35. Con los dos volúmenes en cero solo
  vibra. En iPhone no se puede leer ese volumen. El volumen del conductor nunca se sube.

## Cómo comprobar

- `apps/repartidor/src/ofertaBloqueo.test.ts`, `apps/repartidor/src/viajes/mapaCuadraAlAceptar.test.ts`
  y `apps/servidor/src/ofertaCanal.test.ts` (C-OFERTA-SOBRE-BLOQUEO). Las tres se vieron en rojo sin
  el arreglo.
- En el teléfono:
  1. Conectado, se bloquea la pantalla.
  2. Llega una oferta: se enciende la pantalla y sale la hoja de la oferta encima del bloqueo.

## Qué NO tocar

- No quitar el aviso de la oferta al abrir la app ni soltar el bloqueo porque «todavía no hay oferta».
- Nada de `SYSTEM_ALERT_WINDOW` (C-SIN-VENTANA-ENCIMA): la prueba lo revisa en el módulo.
- Driver no queda siempre sobre el bloqueo: solo con la oferta.
- La declaración de Play Console del permiso `USE_FULL_SCREEN_INTENT` se contesta con la verdad:
  la app no es de llamadas ni de alarmas; el permiso lo activa el conductor.
