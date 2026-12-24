## C-MAPA-COMO-GOOGLE · el mapa de manejo de Driver se mueve como Google Maps (22 dic 2026, Richard tras manejar en Novi) — todos los países · Driver

- **Qué se rompió:** con Driver 0.1.160 el mapa del viaje iba plano, lejos (cada avenida, una raya fina tapada por la línea negra) y claro a las diez de la noche. Sus palabras: «el mapa hace zoom, se estira, alarga… Google lo hace».
- **Causa real:** el zoom era fijo (17, y 17,6 al llegar); la cámara se corregía solo si quedaba girada, nunca si quedaba plana o lejos; y el tema del mapa estaba fijo en claro (C-MAPA-SIEMPRE-CLARO).
- **Qué se hizo:** `zoomDeManejo` (de cerca despacio y antes de cada giro o al llegar, más lejos a más velocidad) con `suavizarZoom` (de a poco, sin temblor); `camaraFueraDeLugar` vuelve a poner la cámara si quedó girada, plana o en otro zoom; los mapas de manejo se oscurecen solos de noche por el sol del lugar (`temaMapaManejo`, `useTemaMapaManejo`) y de noche cada nivel de vía tiene su tono (`VIAS_DE_NOCHE_AL_MANEJAR`). El ajuste «Colores del mapa» de Driver lo explica.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `npx vitest run apps/repartidor/src/viajes/mapaComoGoogle.test.ts` (nueve fallas antes). En la calle: carrera en Novi con video, como manda la regla del 21 dic.
- **Qué NO tocar:** no volver al zoom fijo ni quitar la revisión de la inclinación; no apagar la noche automática del mapa de manejo (los demás mapas siguen claros); no multiplicar `strokeWidth` por la densidad (react-native-maps 1.27 ya lo hace). Ficha: docs/investigaciones-rea/2026-12-22-mapa-de-manejo-como-google.md.

### 24 dic 2026 · Contraste nocturno y controles de viaje

En Android las calles locales apenas se distinguían de las manzanas (1,58 a 1 en la paleta) y la ruta blanca dominaba la vista. El viaje solo ofrecía zoom automático y gestos. El cambio se localiza con `git log -1 --diff-filter=A -- apps/repartidor/src/viajes/ZoomViaje.tsx`.

- El estilo de manejo de Google usa grises claros por tipo de vía, texto blanco con contorno y una ruta azul bordeada de negro. El día y las demás paletas quedan intactos. Apple conserva su cartografía nativa.
- Con el mapa del viaje visible, − y + quedan debajo del letrero a la izquierda. Cada toque vuelve a seguir al conductor y suma un ajuste temporal al zoom automático, entre −3 y +1,5 niveles. A los 10 segundos del último toque se elimina el ajuste. No sustituir el cálculo por velocidad, giro o llegada.
- Pruebas de regresión en mapaComoGoogle.test.ts, estiloMapaManejo.test.ts y llegadaNoQuedaOcupada.test.ts. Las vías deben contrastar al menos 3 a 1 con suelo y manzanas. Verificar en teléfono al anochecer, con giros, desplazamiento manual y los dos botones. La vista local simulada no certifica el renderizado del proveedor.

### 24 dic 2026 · Azul petróleo con vías claras en Driver

Richard eligió la segunda captura de Android. El mapa de manejo conserva las vías claras sobre fondo #31444B, parques #133E36 y rótulos #C3C6CA. Durante el viaje, MarcoViaje usa el mismo ajuste de manejo que el mapa. La paleta de coloresViaje.ts aplica el letrero petróleo, ruta cian, puntero y controles oscuros. El mapa base en iPhone usa los colores de Apple. El día conserva Google sin estilo personalizado.

En Cuenta → Mis datos y vehículo → Colores del mapa, «Oscuro» mantiene este tema de día. «Automático» sigue el sol del lugar y «Claro» mantiene el día. Cambiar el color debe conservar la cámara montada y el zoom por velocidad y maniobra. Comprobar con coloresViaje.test.ts, mapaComoGoogle.test.ts y estiloMapaManejo.test.ts. Para localizar el cambio usar `git log -1 --diff-filter=A -- apps/repartidor/src/viajes/coloresViaje.ts`.

### C-DRIVER-REINICIO · 24 dic 2026

En el emulador Android 36 recién iniciado, Driver se cerró en primer plano durante el viaje simulado. En la reproducción, Google Play Services pasó de 25.08.34 a 26.49.34. A las 00:02:35.238 el propio proceso 2796 registró `DynamiteLoaderV2Impl: Module config changed, forcing restart due to module googlecertificates` y `Sending signal. PID: 2796 SIG: 9`. El motivo SIGNALED por sí solo no demuestra que otro cierre tenga la misma causa.

Para probar el mapa, deja terminar la actualización de Google Play Services antes de abrir el viaje de prueba. Con ANDROID_SERIAL apuntando al emulador, ejecuta `bash scripts/tiendas/vigilar-driver-emulador.sh 120` desde la raíz y alterna entre el mapa y la pantalla de inicio. Verifica la ruta y el zoom. Si el proceso cambia, la prueba falla aunque vuelva a verse el mapa. No bloquear las actualizaciones de Google ni relanzar la pantalla a la fuerza.

Al reabrir, Inicio recupera la copia local vigente del viaje. Antes, una consulta temporalmente fallida podía convertirse en una respuesta de viaje vacío y borrar esa copia. Ahora falloConsultaViaje propaga los errores de red, 408, 429 y 5xx. El sondeo vuelve a consultar. Conservar el manejo de denegaciones y la eliminación cuando el servidor confirma que no hay viaje. Pruebas en rechazoNoSePierde.test.ts y viajeSinSenal.test.ts. Localizar el cambio con `git log -1 --diff-filter=A -- scripts/tiendas/vigilar-driver-emulador.sh`.

Prueba local en Android con Google Maps real y viaje simulado. Tras actualizar Google, 12 ciclos de segundo plano y regreso conservaron el proceso. En una compilación aislada se guardó una vez el viaje de prueba, se forzó el cierre dos veces y en cada apertura se simuló un 503 con el manejador de Driver. Ambas recuperaron el viaje desde el almacenamiento del emulador. Esta prueba no cubre el inicio de sesión ni una carrera real.

En Android angosto, los dos botones de ZoomViaje admiten reducir sus 50 puntos hasta 48 cada uno y el separador se centra en la fila. El control de filas fallaba con dos botones rígidos. Repetir candadoFilaCabe.test.ts y mapaComoGoogle.test.ts antes de firmar.

### 24 dic 2026 · Los botones de zoom también esperando carreras (Richard) — todos los países · Driver

Los − y + solo salían con un viaje activo. Ahora salen también en el inicio cuando el conductor está conectado y esperando, con la hoja recogida, en el mismo lugar que en el viaje (arriba a la izquierda) y con la misma pieza (`ZoomViaje`, `marca="inicio"`). Cada toque vuelve a seguir al conductor y suma un ajuste a `ZOOM_ESPERANDO`; a los 10 segundos del último toque se quita solo. Desconectado, en pausa o con la hoja abierta no salen: ahí no manda el mapa. En la web tampoco.

Cómo comprobar: `npx vitest run apps/repartidor/src/rediseno/zoomEnLaEspera.test.ts` (en rojo antes). En teléfono: conectado y sin carrera, tocar − y +, mover el mapa con el dedo y volver a tocar. No duplicar la pieza ni dejar el ajuste fijo.
