# El mapa del pasajero durante el viaje: investigación y decisión

**Fecha:** 26 dic 2026 · **Rama:** sin rama todavía (código leído de `origin/main`, `9a8272bc817`) · **Quién pidió:** Richard, tras un viaje de Carro en Novi.
**Aplica a:** todos los países · app del cliente (Carro, Moto, Envíos), web del cliente y página de viaje compartido.

Pedido: «que el cliente tenga un botón para ver una vista parecida a la del conductor… en Uber el cliente puede ver por dónde va en su mapa con más facilidad».

## 1. Referencia estudiada

Uber y Lyft (espera y viaje; enlace compartido), DiDi e inDrive (compartir viaje, por Venezuela), Google «Consumer SDK» (la pieza que Google vende para dibujar el mapa del pasajero) y nuestro propio Driver.

## 2. Evidencia y límites

### Lo que dicen las fuentes

| #   | Hallazgo                                                                                                                                                                                                                                                                            | Etiqueta y fuente                                                                                                                                                                                                          |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Lyft: al aceptar el conductor se ven nombre, foto, carro y calificación, y el pasajero mira el ETA y **cómo el carro se acerca en el mapa** a la recogida.                                                                                                                          | [DOC] [lyft.com/blog](https://www.lyft.com/blog/posts/how-does-lyft-work)                                                                                                                                                  |
| 2   | Uber: el pasajero sigue al conductor en la pantalla del mapa; al acercarse, nombre, placa, color y modelo pasan a primer plano, con el tiempo que falta y dónde encontrarse.                                                                                                        | [DOC] [uber.com/newsroom/seamless-pickups](https://www.uber.com/us/en/newsroom/seamless-pickups/) (artículo antiguo)                                                                                                       |
| 3   | Uber: en viaje, la app muestra la hora estimada de llegada al destino y la va actualizando.                                                                                                                                                                                         | [DOC] [help.uber.com · ETA](https://help.uber.com/en/riders/article/how-do-etas-work?nodeId=6a4dbe13-0a86-4d11-a0ab-cc88f8171fb8)                                                                                          |
| 4   | Uber, enlace compartido: nombre del conductor, datos del carro y **mapa en vivo** con la ubicación. No dice si dibuja ruta ni ETA.                                                                                                                                                  | [DOC] [ayuda](https://help.uber.com/riders/article/sharing-eta-and-trip-status?nodeId=e1f8ed2b-c0e5-4456-9c73-552cf11c5581) · [share-status](https://www.uber.com/us/en/ride/how-it-works/share-status/)                   |
| 5   | Lyft, enlace compartido: recogida y destino, ubicación aproximada del viaje, conductor con foto, vehículo y placa; y cuánto va del trayecto.                                                                                                                                        | [DOC] [contactos](https://help.lyft.com/hc/en-us/all/articles/360051084234-Sharing-your-ride-details-with-trusted-contacts) · [Send ETA](https://help.lyft.com/hc/en-us/all/articles/115013081988-How-to-share-route-info) |
| 6   | inDrive: sobre el mapa hay un botón «Ayuda durante el viaje»; desde ahí se comparte un enlace con ubicación, conductor, marca y placa.                                                                                                                                              | [DOC] [indrive.com/ayuda](https://indrive.com/es-mx/help/passengers/how-to-track-rides)                                                                                                                                    |
| 7   | DiDi: se comparte desde el Centro de Seguridad; el contacto ve la ubicación en tiempo real.                                                                                                                                                                                         | [DOC] [DiDi Perú](https://web.didiglobal.com/pe/seguridad/pasajeros/compartir-viaje/)                                                                                                                                      |
| 8   | Google Consumer SDK (estándar de la pieza): dibuja la **ruta del vehículo y la va actualizando con el avance**; el vehículo va ajustado a la calle y se ve desde la asignación hasta que baja el pasajero; recogida, destino y paradas siempre; ETA, distancia que falta y tráfico. | [DOC] [developers.google.com · on-demand](https://developers.google.com/maps/documentation/mobility/journey-sharing/on-demand)                                                                                             |
| 9   | La ruta de Google Routes **no se puede usar junto a un mapa que no sea de Google** (cláusula 20.2); solo se pueden guardar latitud y longitud hasta 30 días (20.3).                                                                                                                 | [DOC] [términos](https://cloud.google.com/maps-platform/terms/maps-service-terms)                                                                                                                                          |
| 10  | Maps SDK para iOS: el uso en celulares es ilimitado.                                                                                                                                                                                                                                | [DOC] [uso y cobro](https://developers.google.com/maps/documentation/ios-sdk/usage-and-billing). Confirmar el precio en la consola antes de encender.                                                                      |

### Lo que NO está publicado

- **Mapa a pantalla completa con hoja abajo en Uber, Lyft, DiDi e inDrive** [INF]. Es el patrón conocido de esas apps y el que Richard describe; ninguna página pública leída lo dice.
- **Mover, acercar, botón de recentrar en el mapa del pasajero** [INF] para Uber y Lyft. [NV] cuánto tarda en volver solo.
- **Ruta por calles en las dos etapas** [INF] para Uber y Lyft; [DOC] solo en el SDK de Google (hallazgo 8).
- **Cambio de color o estilo entre etapas** [NV].
- **Ícono del carro, giro según rumbo, movimiento suave** [INF]. Los artículos técnicos de terceros describen giro por rumbo e interpolación entre lecturas; Uber no lo publica para su app de pasajero.
- **Qué muestran sin ruta o sin señal** [NV]. Uber Eats (reparto, no viajes) solo dice que el repartidor puede no moverse por tráfico o GPS y que se espere ([ayuda](https://help.uber.com/ubereats/restaurants/article/delivery-partner-does-not-move-on-the-map?nodeId=44077948-ae58-42fc-9206-880d965c2b7d)) [DOC].
- Los dos estudios de Richard (PDF) no detallan el mapa del pasajero de un viaje. Del seguimiento de comida dicen: si el mapa se congela, decirlo, y un ETA viejo no se presenta como en vivo [DOC] (ya aplicado en `2026-11-02-seguimiento-honesto.md`).

### REA y límites

- [REA] Nuestra página `/ride/<código>` en el sitio de pruebas, con un código inexistente: pide `GET /datos/publico/viaje/<código>`, recibe 404 y muestra «This link doesn’t exist or is incomplete». `ev_16ada8f8e92d965aafb9c9f46c4cdd3acce7341fa8a239dda8aaa39c087c2a97`.
- [REA] Primer intento con la ruta `/trip/…` (no existe): muestra la portada. `ev_835ae33c6bd7fdfd6e785df775154b1e20f9c90b68f4fd43853940323f4acb77`.
- Paquete fuera del repositorio: `~/Divoox-privado/estudios/rea/evidencia-rea-2026-12-26-mapa-del-pasajero.json` (3 registros; el SHA-256 va al final).
- [NV] La pantalla del viaje en curso **no** se corrió en vivo (ni app ni página con un viaje real). La comparación de abajo sale de leer el código.
- No se descompiló ninguna app, no se usaron cuentas de terceros ni se capturó tráfico ajeno.

## 3. Diagrama

```mermaid
flowchart LR
  D[Driver manda ubicación] --> S[(Servidor: llegadas_estimadas<br/>ETA + línea por calles, ya pagada)]
  S -->|hoy: solo ETA| C[App del cliente, sondeo 4 s]
  S -.->|nuevo: línea de la etapa, solo si cambió| C
  C --> T[Tarjeta del mapa]
  T -->|tocar o botón| F[Pantalla completa + hoja corta]
  S -.->|nuevo| W[Página /ride con mapa]
```

```mermaid
stateDiagram-v2
  asignado --> conductor_llego: línea conductor a recogida
  conductor_llego --> en_curso: sin línea, carro y punto de encuentro
  en_curso --> terminado: línea conductor a parada o destino
```

## 4. Comparación con Divoox (leído en `origin/main`)

| Pieza                   | Estándar                      | Divoox hoy                                                                                                                                                                                             | Veredicto                                      |
| ----------------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------- |
| Tamaño del mapa         | Grande [INF]                  | Tarjeta de 260 puntos dentro de la pantalla que se desplaza (`MapaEntrega.tsx`, `alto = 260`); no se abre                                                                                              | ❌                                             |
| Mover y acercar         | Sí [INF]                      | Hay gestos, pero `fitToCoordinates` se repite con **cada ubicación nueva** (dependencias `latMovil`/`lngMovil`) y deshace lo que la persona movió; además compite con el desplazamiento de la pantalla | ❌                                             |
| Recentrar               | Sí [INF]                      | No hay botón                                                                                                                                                                                           | ❌                                             |
| Ruta por calles         | [DOC] SDK de Google           | Recta punteada del conductor al **destino**, incluso cuando viene a buscarte (`ruta = [repartidor ?? restaurante, casa]`)                                                                              | ❌                                             |
| Línea hasta la recogida | [DOC]                         | No existe; en `asignado` la línea apunta al destino                                                                                                                                                    | ❌                                             |
| Vehículo                | Carro que gira y avanza [INF] | Isotipo que salta cada 4 s, sin giro                                                                                                                                                                   | 🟡                                             |
| ETA y hora de llegada   | [DOC]                         | `llegadaEnVivo` en la tarjeta del conductor                                                                                                                                                            | ✅                                             |
| Placa, carro, foto      | [DOC]                         | `PerfilConductor`                                                                                                                                                                                      | ✅                                             |
| Compartir y seguridad   | [DOC]                         | `compartir()` y emergencia                                                                                                                                                                             | ✅ (ubicarlos también en la pantalla completa) |
| Sin señal               | Decirlo [DOC estudio]         | `SenalDebilConductor` avisa, pero el mapa no recibe `sinSenal`: el carro se ve como en vivo                                                                                                            | 🟡                                             |
| Enlace compartido       | Mapa en vivo [DOC]            | Sin mapa: un enlace que abre un punto en Google Maps (`ViajeCompartido.tsx`)                                                                                                                           | ❌                                             |

Lo que ya tenemos y se reutiliza:

- El servidor **ya pide y guarda la línea por calles** con tráfico de cada viaje (`llegadaEstimada.ts`, `llegadas_estimadas.ruta`), a la recogida mientras viene y al destino con paradas en el viaje. Al cliente no se la manda (`LlegadaEnVivo` no lleva `ruta`).
- `decodificarRuta` (compartido), `distanciaALinea` (hoy en `rutaMapaLogica.ts` de Driver) y la idea de pantalla completa de `MapaViaje.tsx` / `PantallaViajeMapa.tsx`.

**Choque que decide la arquitectura:** en iPhone nuestras apps dibujan el mapa de **Apple** (no hay `PROVIDER_GOOGLE` ni llave de iOS; `useRutaMapa` solo pide la línea en Android), y los términos de Google prohíben poner esa línea ahí. El candado `C-MAPA-GOOGLE-AL-MANEJAR` dice «Android y iPhone», pero en el código del mapa del viaje de Driver consta «iPhone, el de Apple»: conviene que el desarrollador lo revise.

## 5. Decisión recomendada

1. **Una sola pieza «mapa del viaje del pasajero»**: la tarjeta actual más alta, y al tocarla o con el botón «Ver mapa», pantalla completa con hoja corta abajo (minutos y hora de llegada, conductor, carro, placa, código cuando toque, chat, llamar, compartir, seguridad). Botón para cerrar.
2. **Línea por calles desde la que ya se guarda**: la respuesta del viaje la incluye solo cuando cambió (con su marca de tiempo), para no repetir kilobytes cada 4 s. **Cero consultas nuevas a Google.** Etapas: `asignado`, conductor a recogida; `conductor_llego`, sin línea; `en_curso`, conductor a la parada que toca y destino.
3. **Se borra lo ya recorrido** y, si el carro está a más de 150 m de la línea, se oculta hasta el siguiente cálculo. Sin línea (tope, sin llave, fórmula): solo puntos y carro. **Nunca una recta que parezca ruta.**
4. **La cámara respeta a la persona**: encuadra al abrir y al cambiar de etapa; si la toca, deja de moverse y aparece «Volver a centrar». Norte arriba y plano, sin girar como el del conductor (es para mirar, no para manejar).
5. **Vehículo**: dibujo de carro o moto visto desde arriba, girado según las dos últimas lecturas, con animación entre lectura y lectura; detenido si no se movió. Sin señal: apagado y con «hace X min».
6. **Estilo entre etapas**: un solo color oscuro para la línea; cambian el punto de llegada (recogida o destino) y el texto. No copiamos un cambio de color que no está verificado.
7. **iPhone**: el mapa del viaje del cliente usa **Google Maps** (llave de iOS restringida a la app y compilación nueva). Mientras no esté, iPhone no dibuja la línea. Si la llave no está guardada en `~/.config`, es 👤 de Richard.
8. **Web del cliente y `/ride/`**: el mismo mapa sobre Google (ya disponible), con la línea. Sin Google (Leaflet), sin línea.
9. **No se toca:** C-MAPA-SIEMPRE-CLARO, C-MAPA-LLEGADA, los mapas de Driver y de comida, el mapa de vista previa, el precio y el tope de consultas.

**Riesgos:** la línea se recalcula como mucho cada 90 s, así que tras un desvío puede tardar; pasado el tope del día no hay línea; la compilación de iOS y Android debe llegar a las tiendas el mismo día (regla del 1 dic).

### Tarea `[para: desarrollador]`

Construir los puntos 1 a 8 con la prueba primero en rojo. Motivo: el pasajero no puede ver por dónde va su carro. (No se escribió en `FILA.md`: el encargo permitía tocar solo esta ficha.)

## 6. Pruebas de aceptación

1. `asignado`: la línea por calles va del carro a la **recogida**, no al destino. `en_curso`: a la parada que toca o al destino.
2. Sin línea del servidor: no se pinta ninguna recta.
3. La respuesta del viaje no repite la línea si la app ya tiene la vigente; mirar no dispara ninguna consulta a Google (contador sin cambios).
4. Solo el pasajero del viaje, y quien tenga el enlace compartido vigente, reciben la línea; terminado el viaje, no.
5. Tocar la tarjeta o el botón abre la pantalla completa; atrás de Android la cierra sin salir del viaje.
6. Mover o acercar: tres ubicaciones nuevas no mueven la cámara; «Volver a centrar» la recupera.
7. El carro gira hacia donde avanza y se desliza entre lecturas; sin señal se ve apagado.
8. iPhone: ninguna línea de Google sobre un mapa de Apple (prueba con la plataforma simulada).
9. Botones inferiores visibles en Android con barra de tres botones y en 375 puntos de ancho.
10. `/ride/<código>` muestra carro, puntos y línea; con viaje terminado, solo el aviso.
11. En vivo: viaje en el sitio de pruebas en Novi, en Android y iPhone, con video. Guía pública de Docs y capturas en español (ciudad hispana) e inglés (Novi). Candado nuevo en `CANDADOS.md` (sugerido: C-MAPA-DEL-PASAJERO).

SHA-256 del paquete REA: `fc54fe88cbe761db29c6d1b2b6ca603adfdc7e59176147165292fddfa49626e3`
