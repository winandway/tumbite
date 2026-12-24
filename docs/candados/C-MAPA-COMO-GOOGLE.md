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
