# Uber Driver frente a Divoox Driver: la pantalla del viaje (20 dic 2026)

Pedido de Richard: leer un video de Uber Driver, compararlo con nuestras pantallas y simular un viaje completo para encontrar los errores que vería un conductor. Aplica a todos los países, app Driver. No se cambió código.

## Referencia y evidencia

- **[OBS] Uber Driver.** Video público de un viaje de UberX en México (siete minutos, 175 pantallas distintas después de quitar repetidas). Empieza con el viaje ya aceptado: la tarjeta de la oferta no aparece. Solo observación: sin cuentas, sin abrir apps de terceros por dentro.
- **Nuestro código.** `apps/repartidor/src/viajes/ViajeActivo.tsx`, `apps/repartidor/src/piezas/Mapa.tsx`, `apps/repartidor/src/viajes/useRutaMapa.ts` y `rutaMapaLogica.ts`, y la ruta `/datos/conductor/operaciones/:id/ruta-mapa`, tal como están en `main` el 20 dic.
- **Simulación 1 (web, local).** Driver en su versión web contra el servidor local del recorrido, con base nueva. Carro en efectivo. Casos raros a propósito: «Llegué» lejos, código equivocado, terminar a mitad de camino.
- **Simulación 4 (iPhone, sitio de pruebas).** Driver compilado para el simulador de iPhone (`node scripts/tiendas/compilar.mjs repartidor ios simulador`), mismo viaje. Un viaje completo y un segundo viaje para repetir la aceptación y probar «Soltar el viaje».
- **Simulación 2 y 3 (Android, sitio de pruebas).** Driver en el emulador de Android contra el sitio de pruebas, con las cuentas fijas del guion de Carro, en El Vigía (Plaza Bolívar → aeropuerto, efectivo). El GPS se movió por las calles a velocidad normal. La tercera corrida usó la compilación firmada del perfil de pruebas, con el mapa de Google real.

### Límites

- El iPhone se corrió en el simulador, no en un teléfono. Nada se corrió en un teléfono real en la calle (GPS perfecto).
- El pasajero actuó por la API, no desde su pantalla.
- Solo Carro en efectivo. No se abrió la navegación externa.
- Una compilación firmada con la llave de depuración muestra el mapa en blanco: la llave de mapas de Android no acepta esa firma. Para ver el mapa hay que compilar con el perfil de pruebas (`node scripts/tiendas/compilar.mjs repartidor android pruebas`). El guion `scripts/tiendas/emulador-android.sh` deja el mapa en blanco por eso.
- Tras entrar con la cuenta del conductor en la app, el pase de sesión del guion deja de servir para esa cuenta (401): el conductor solo se maneja desde la pantalla.

## Cómo lo hace Uber [OBS]

- El mapa ocupa toda la pantalla durante todo el viaje. Gira con el rumbo, sigue al conductor y se acerca solo. El conductor es una flecha.
- Arriba, un letrero negro con la próxima maniobra, la distancia y la calle, y la dirección a la que va.
- Abajo, una hoja corta: tiempo y distancia, nombre del pasajero, teléfono, perfil y un solo botón de deslizar.
- A la izquierda: límite de velocidad, velocidad actual (en rojo al pasarse) y un escudo de seguridad (emergencias, grabar el viaje, compartirlo, código, reportar un accidente).
- A la derecha: reportar peligro, centrar y «Navegar» (Waze o Google Maps).
- Al acercarse: «Inicio de viaje en 90 m». Al llegar, la hoja pasa sola a «Esperando al usuario» con cuenta regresiva de dos minutos y «Se notificó al usuario».
- Si el conductor se detiene camino a la recogida: «¿Te detuviste?».
- Código del pasajero en pantalla completa, con la salida «El usuario no encuentra el código PIN».
- Chat con respuestas de un toque y «No envíes mensajes mientras conduces». Llamada por datos o por la línea.
- Cancelar pide motivo de una lista.
- Efectivo: «¿Cuánto efectivo recibiste?», otro monto, resumen y recién entonces «Completar».
- Calificación con motivos cuando la nota es baja, y bloquear al usuario.
- Agenda de viajes con «Detener nuevos pedidos».

## Lo que Divoox ya tiene

Visto funcionar: viaje en tres pasos con deslizador; oferta en un segundo con ganancia, cobro y sectores; código del pasajero con intentos contados; pregunta honesta al marcar «Llegué» lejos; pregunta «¿se bajó antes?» al terminar lejos; mensajes con aviso al teléfono; línea por las calles en Android que cambia sola al destino; acercamiento al llegar al destino con el nombre del lugar; rechazo de saltos imposibles del GPS.

Leído en el código, sin ejecutar: «no se presentó» y soltar, llamada por la app, Emergencia con seguimiento, bolívares, pago móvil, pago dividido, navegación externa, paradas, fotos de la puerta y pasos sin señal.

## Lo que está mal hoy

| #   | Qué pasa                                                                                                                                                                                                                                                                                                                   | Dónde se vio         |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| 1   | El viaje es un formulario de entre 1,4 y 1,7 pantallas de alto. Dirección, navegación, soltar y Emergencia quedan abajo.                                                                                                                                                                                                   | Web, Android, iPhone |
| 2   | El letrero «Estás llevando un pasajero» sale también camino a la recogida y en la espera.                                                                                                                                                                                                                                  | Web y Android        |
| 3   | Camino a la recogida el mapa encuadra recogida, destino y conductor: el tramo real queda pequeño.                                                                                                                                                                                                                          | Web y Android        |
| 4   | El mapa no sigue al conductor ni gira; marcador sin rumbo. Cada lectura del GPS vuelve a encuadrar (pelea con el dedo).                                                                                                                                                                                                    | Android y código     |
| 5   | La línea por las calles solo se pide en Android; en iPhone sale una raya recta. No hay tiempo ni distancia restantes, aunque la ruta del servidor ya los devuelve.                                                                                                                                                         | iPhone y código      |
| 6   | Al marcar la llegada se abre el teclado y tapa el contador de la espera y el mapa. Con el código completo, el deslizador sigue detrás del teclado.                                                                                                                                                                         | Android              |
| 7   | Tras un código equivocado, el aviso rojo se queda mientras se escribe el correcto.                                                                                                                                                                                                                                         | Web                  |
| 8   | «Soltar el viaje» es un texto que suelta con un toque, sin confirmar, sin motivo y sin aviso: el conductor vuelve al inicio y el pasajero queda buscando.                                                                                                                                                                  | iPhone               |
| 9   | Emergencia está al final del desplazamiento en las tres etapas.                                                                                                                                                                                                                                                            | Web y Android        |
| 10  | La barra de abajo sigue durante el viaje.                                                                                                                                                                                                                                                                                  | Web y Android        |
| 11  | La pregunta «¿Llegaste?» sale como ventana del sistema, sin el estilo de la app.                                                                                                                                                                                                                                           | Android              |
| 12  | Las estrellas miden unos 22 puntos de ancho (58 píxeles en una pantalla de 1080).                                                                                                                                                                                                                                          | Android              |
| 13  | La línea no se recorta al avanzar; durante el viaje sigue naciendo en la recogida.                                                                                                                                                                                                                                         | Android              |
| 14  | Recogida y destino llevan el mismo pin rojo; el de recogida sigue en el mapa durante el viaje.                                                                                                                                                                                                                             | Android              |
| 15  | El marcador del conductor sale cortado en el borde del mapa (oferta y recién aceptado).                                                                                                                                                                                                                                    | Android              |
| 16  | En la recogida el mapa no se acercó; sobre el pin del destino se acercó tanto que quedó gris, sin calles.                                                                                                                                                                                                                  | Android              |
| 17  | Destino dentro de un lugar grande: por la carretera, a unos 180 m del pin del aeropuerto, la app pregunta si el pasajero se bajó antes. Para revisar.                                                                                                                                                                      | Android              |
| 18  | El mapa del iPhone es otro: Apple en vez de Google, pines distintos (negro la recogida, rojo el destino) y sin línea por las calles. Las plataformas no se ven igual.                                                                                                                                                      | iPhone               |
| 19  | Oferta con el conductor a 2,4 km: el mapa de la oferta muestra solo al conductor; la recogida queda fuera del cuadro.                                                                                                                                                                                                      | iPhone               |
| 20  | Una vez, tras aceptar la primera oferta, la pantalla del viaje no respondió a toques (ni desplazar, ni Mensajes, ni pestañas) por más de un minuto, hasta reabrir la app. El mapa seguía moviéndose y el sistema sí entregaba los toques a la ventana. No se repitió en el segundo viaje. Por confirmar en un iPhone real. | iPhone, una vez      |

En iPhone también se vieron los puntos 1, 2, 3, 4, 9, 10, 16 y 17. Diferencia a favor del iPhone en el punto 6: al completar los cuatro dígitos el teclado se cierra solo y aparece el deslizador; mientras tanto el teclado no tiene tecla para cerrarlo y la instrucción del código queda escondida bajo la barra de arriba.

## Lo que falta frente a Uber

Mapa a pantalla completa con hoja inferior; letrero de maniobra; tiempo y distancia a la vista; rumbo, seguimiento y tráfico; velocidad y límite; llegada automática con cuenta regresiva a la vista; «¿Te detuviste?»; código a pantalla completa; escudo de seguridad sobre el mapa; respuestas de un toque en el chat; perfil y calificación del pasajero; motivos al cancelar; efectivo recibido antes de completar; calificación con motivos y bloqueo; agenda con «detener nuevos pedidos».

## Decisión

**Luz verde de Richard el 20 dic 2026, 6:33 p. m.:** «Vamos a hacerlo… que tengamos tiempo de publicarlo hoy mismo». Se construyó ese mismo día (candado C-VIAJE-MAPA-COMPLETO, `docs/candados/C-VIAJE-MAPA-COMPLETO.md`). Su indicación de diseño: nada de botones de pánico grandes ni cosas fuera del estándar; lo que el conductor necesita es el mapa grande para llegar. Orden seguido:

**Antes que todo:** repetir la aceptación de ofertas en un iPhone real para saber si el punto 20 le pasa a los conductores. Si pasa, va primero.

1. **La pantalla:** mapa a pantalla completa con hoja inferior en las tres etapas, letrero correcto por etapa, sin barra de abajo, código a pantalla completa. Cierra 1, 2, 6, 7, 9, 10 y 11.
2. **El mapa:** encuadre por etapa, seguir al conductor con rumbo, recortar la línea, pines distintos, acercamiento parejo, línea también en iPhone, tiempo y distancia. El mismo mapa y los mismos pines en Android y en iPhone. Cierra 3, 4, 5 y del 13 al 19.
3. **Lo que rodea al viaje:** escudo de seguridad, respuestas de un toque, motivos al soltar, efectivo recibido, calificación con motivos. Cierra 8 y 12.

## Pruebas de aceptación

- En las tres etapas el mapa ocupa la pantalla y el botón de la etapa, el nombre del pasajero y Emergencia se ven sin desplazar.
- El letrero dice a dónde va el conductor en cada etapa.
- Camino a la recogida el encuadre contiene solo al conductor y la recogida.
- Al avanzar 300 m, la línea dibujada empieza en el conductor.
- Recogida y destino se distinguen sin leer.
- Con el código completo, el deslizador de iniciar se ve con el teclado abierto.
- El viaje completo se repite en el emulador de Android con la compilación de pruebas y en iPhone.

## Lo construido el 20 dic 2026

- **Hecho (grupos 1 y 2, y del 3 el escudo y los motivos al soltar):** mapa a pantalla completa en las tres etapas, letrero con el lugar y lo que falta, hoja corta con lo que falta y el cobro en verde, sin barra de abajo, código a pantalla completa con teclas propias, seguir al conductor con rumbo, línea recortada, pin negro de recogida y rojo de destino, acercamiento al llegar, tiempo y distancia, escudo de seguridad pequeño, soltar con motivo y deslizando.
- **La flecha de la próxima vuelta está construida y APAGADA** (`VUELTAS_EN_EL_LETRERO`). La app la calcula con la geometría de la línea (giro de 40 grados o más) [INF]. Se apagó antes de publicar por los términos de Google Maps Platform [DOC]: el punto 3.2.3 (d) (iv) prohíbe «combine data from the Directions API, Geolocation API, and Maps SDK for Android to create real-time navigation functionality substantially similar» a Google Maps; el producto de Google para eso es el Navigation SDK. El riesgo es la llave del mapa, que también usa la app del cliente. Apagada, el letrero dice a dónde va y cuánto falta, y «Navegar» abre la app de mapas del conductor. Encenderla es decisión de Richard; el camino limpio es el Navigation SDK.
- **Requisitos de seguridad de Google para apps que se usan manejando** [DOC] (términos de servicio, Maps SDK 11.1.1): la entrada de texto se simplifica en marcha. El código del pasajero se escribe con teclas grandes y solo detenido en la recogida; el chat queda para revisar.
- **Límite en iPhone:** el mapa es Apple Maps y los términos de Google no dejan dibujar su línea ahí. El iPhone muestra la recta al punto y el letrero sin vueltas, con «Navegar». Para igualarlo hay que pasar el iPhone a Google Maps (cambio de compilación y de llave) o pedir la ruta a Apple.
- **Queda del grupo 3:** respuestas de un toque en el chat, «efectivo recibido» al cerrar y calificación con motivos.

## La espera de carreras y el mapa inclinado (20 dic 2026, segunda orden de Richard)

- **Referencia:** captura de una app de la competencia que mandó Richard [OBS]: mapa inclinado a pantalla completa con edificios en relieve, el carro en el centro, un menú arriba, y abajo solo «Desconectarme» y una franja corta con lo del día. Uber Driver hace lo mismo en su inicio conectado (video de esta ficha) [OBS].
- **Comparación con Divoox:** al conectarse, nuestra hoja tapaba todo el mapa y el mapa iba plano. El conductor no veía por dónde rodaba.
- **Decisión:** conectado y esperando, la hoja va recogida (estado, buscar y desconectarse) y el resto queda en una solapa que se abre y se cierra de un toque. El mapa sigue al conductor, mira hacia donde va y va inclinado. La misma inclinación va en el viaje. El relieve de edificios no sale en Android con el estilo claro de Divoox (visto en el emulador en Miami); queda en la fila con un estilo propio para manejar. Candado C-ESPERA-EN-MAPA.
- **Versión:** Richard pidió frenar la 0.1.134 (ya enviada a Google) para no hacer actualizar dos veces a la gente. Se retiró de la revisión en la consola y se manda una sola versión con todo.
