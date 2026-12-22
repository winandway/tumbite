## C-MAPA-SIGUE-AL-CONDUCTOR · El mapa del viaje se mueve con el carro, vuelve solo y deja la pantalla libre (21 dic 2026) — todos los países · Driver · necesita app nueva

- **Qué se rompió:** Richard manejó la noche del 21 dic con Driver 0.1.145 (Novi, viaje de prueba en producción). El mapa del viaje «no dirige»: iba a saltos, se torcía, el puntero era chico y la línea muy fina. Tocó el mapa, abrió Google Maps con «Navegar» y al volver «la aplicación iba muerta»: el mapa se había quedado donde aceptó la carrera, a 6 km. Además el letrero negro de arriba y la hoja de abajo ocupaban demasiado, y conectado el menú de abajo le quitaba mapa.
- **Causa real:**
  - La app abierta pedía la posición cada 10 segundos o 30 metros (`watchPositionAsync` de Inicio), con la cámara animando 0,7 s: el mapa saltaba de lectura en lectura.
  - El rumbo salía de dos lecturas seguidas (con 10 s entre ellas, se torcía en cada curva); no se usaba el rumbo del GPS.
  - Al mover el mapa con el dedo, `siguiendo` quedaba en falso para siempre: solo «Centrar» lo devolvía. Al volver de Google Maps nadie lo devolvía, y la posición de la vuelta solo iba al servidor, no al mapa.
  - El conductor iba en el centro de lo libre (poca calle por delante) y el puntero era un marcador del mapa que saltaba.
- **Qué se hizo:**
  - `ritmoGpsAlFrente` (navegacionLogica.ts): con trabajo en curso la app abierta lee cada segundo con precisión de navegación; esperando, cada 4 s u 8 m. Lo que se MANDA al servidor no cambia (`tocaMandarSegunModo`): no hay más escrituras.
  - `rumboDelConductor` usa el rumbo del GPS desde 2 m/s; la cámara llega a cada lectura en 1 s (`MS_CAMARA_SIGUIENDO`), corrido.
  - C-MAPA-VUELVE-A-SEGUIR: a los 6 s sin tocar el mapa vuelve solo a seguir (viaje y espera), al regresar a la app (AppState) y al cambiar de etapa; al volver, el mapa recibe la posición de ese momento.
  - C-CONDUCTOR-ABAJO: el conductor va al 70 % de lo libre, con la calle por delante (`lugarDelConductor` corre el margen de arriba del mapa). Siguiéndolo, en Android el puntero es una vista fija sobre el mapa (no salta); la punta es una flecha grande negra con borde blanco. La línea pasó a 10 de ancho.
  - C-LETRERO-COMPACTO: el letrero de arriba es de dos renglones (minutos, distancia y a dónde; abajo la dirección), alto máximo 84. Los minutos subieron al letrero y salieron de la hoja.
  - C-HOJA-MINIMA y C-HOJA-SE-DESLIZA: chat y llamada flotan a la derecha sobre el mapa; la hoja corta queda con el paso, el cobro en verde y el deslizador. El asa se arrastra (arriba abre detalles, abajo vuelve al mapa).
  - C-MENU-SE-ESCONDE-EN-ESPERA: conectado y esperando con la hoja recogida, el menú de abajo se esconde; la flecha de la hoja lo trae (`irAPestanaDriver` en las pruebas e2e).
- **Prueba (en rojo antes):** `apps/repartidor/src/viajes/navegacionLogica.test.ts` (rumbo del GPS, ritmo de lectura, vuelve a seguir, conductor abajo, línea gruesa), `viajeMapaCompleto.test.ts` (minutos en el letrero, hoja sin «lo que falta») y `rediseno/esperaEnMapa.test.ts` (menú escondido en la espera).
- **Cómo comprobar:** en el emulador con un viaje de prueba en movimiento (mover.sh), tocar el mapa y esperar 6 s: vuelve a seguir. Tocar «Navegar», abrir Google Maps, mover el GPS y volver: el mapa está en la posición nueva. El puntero queda abajo, quieto, y el mapa corre debajo.
- **Qué NO tocar:** no volver a 10 s / 30 m en la app abierta ni dejar `siguiendo` en falso sin reloj; no subir lo que se manda al servidor por leer más seguido; no quitar la vuelta al seguir con AppState. Los minutos van en el letrero, no en la hoja.
