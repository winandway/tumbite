# Driver: cuántos megas gasta por hora y cómo bajarlos (17 dic 2026)

Pedido: conductores de El Vigía (Venezuela) con internet flaco: «consume demasiado mega… así no vamos a desconectar más». Alcance: todos los países · app Driver y servidor. Candado: C-DRIVER-POCOS-MEGAS.

Etiquetas: [REA] evidencia de REA con hash · [OBS] observación propia medida · [DOC] documentación pública · [INF] inferencia o cálculo · [NV] no verificable.

## Evidencia y límites

- [REA] Apertura de `https://staging.tumbite.com/driver/` sin sesión con la red capturada: `evidencia-rea-2026-12-17-driver-megas.json` (sha256 `4b75d51cb5f98d992aa33ee2c4c506520ea85b4810e6d3b017b035d3ac01c635`). Solo cubre la carga de la web de Driver, no el consumo del uso.
- [OBS] Todo lo demás se midió con herramientas propias sobre NUESTRA app y el sitio de pruebas (staging, cuenta demo, Stripe en prueba): HTTP/2 en el cable con `socket.bytesRead` (`scripts/devex/medir-megas-driver.mjs`), Chrome por CDP con el mismo JavaScript del Driver web, y `/proc/net/dev` en el emulador Android. No es REA y no se presenta como REA.
- [NV] Los mosaicos del mapa de Google NO se pudieron medir: el emulador no instala `maps_core` y el mapa sale en blanco. No se afirma ahorro en mosaicos. Pendiente: medir en un teléfono real.
- De DiDi e inDrive no se investigó nada nuevo: no se descompila ninguna app de terceros y no hay documentación pública de su consumo.
- La app del emulador fue el APK de pruebas de octubre; la app de tienda apunta a producción y no se usó.

## Qué consume hoy (antes) — [OBS]

Bytes reales en el cable, 12 llamadas seguidas, HTTP/2 con TLS, cuenta demo de staging:

| Llamada              | Bajada                         | Subida |
| -------------------- | ------------------------------ | ------ |
| pregunta corta       | 537 B                          | 82 B   |
| estado del conductor | 874 B                          | —      |
| ofertas              | 507 B                          | —      |
| operación actual     | 499 B                          | —      |
| ofertas de viaje     | 479 B                          | —      |
| billetera            | 2776 B (10,6 KB sin comprimir) | —      |
| panel de servicios   | 827 B                          | —      |
| rutas de Flex        | 487 B                          | —      |

- Con «Pregunta corta» apagada (nace apagada), cada 5 s se piden las siete llamadas de «todo»: ≈ 6,45 KB de bajada y ≈ 0,55 KB de subida por vuelta → ≈ 4,6 MB/hora de bajada con el conductor quieto.
- Chrome, 90 s quieto, mismo JavaScript: 5,4 MB/h desconectado y 5,7 MB/h conectado de bajada; ≈ 1,8 MB/h de subida (sin compresión de cabeceras). La billetera se pedía 16 veces en 90 s.
- Emulador: app cerrada ≈ 1,9 MB/h de bajada de ruido base; app conectada y quieta 4,4 MB/h. Coincide con el cable: 2,5 a 5 MB/h por conductor quieto.
- Cada respuesta `/datos` llevaba ≈ 225–270 B más que una respuesta de borde sin nuestras cabeceras (CSP larga, Permissions-Policy, Referrer-Policy).

## Qué se hizo y cuánto baja — [INF] calculado con los bytes medidos

1. Vuelta de siempre más liviana: todo menos la billetera (estado, ofertas, viaje, ofertas de viaje, panel de servicios, Flex) cada 5 s; la billetera, una vez por minuto. ≈ 4,6 → 2,8 MB/h → **≈ −39 %**. Primer intento (servicios y Flex también por minuto): −58 %, pero rompió los recorridos `flexBloque` y `serviciosConectados` porque el conductor ve esos cambios en segundos; se descartó.
2. Cabeceras cortas en las respuestas de datos: ≈ −225 B por llamada (≈ −0,7 a −1,5 MB/h en la vuelta de siempre).
3. **Palanca principal, ya construida y apagada:** el interruptor «Pregunta corta de las apps» en Configuración. Encendido: ≈ 0,6 MB/h → **≈ −87 %**. Es decisión de configuración de Gerencia; esta rama no la toca.
4. Mapa al abrir y ruta al pasajero: no ahorran megas por sí solos; la ruta cuesta una consulta por etapa, con tope.

Las cifras «ahora» salen de multiplicar bytes medidos por la frecuencia nueva. El número real en el cable se obtiene con `scripts/devex/medir-megas-driver.mjs` cuando la rama esté en staging.

## Mapa al abrir y ruta al pasajero — estándar de los grandes

- [OBS] Antes: hueco gris hasta que el GPS contestaba (`getCurrentPositionAsync` con espera de hasta 15 s) y solo una recta recogida → destino.
- [DOC] Google Routes API: la ruta sin tráfico (`TRAFFIC_UNAWARE`) se cobra en la categoría más barata y la línea (`polyline`) viaja en ella. Los términos de Google piden dibujar su ruta solo sobre un mapa de Google: por eso solo Android; iPhone y web conservan la recta del conductor al punto.
- Decisión: centro inmediato con la última posición guardada (hasta 30 días) o la del sistema; el punto de apertura jamás cuenta como ubicación del conductor para ofertas.

## Pruebas de aceptación

- `preguntaCorta.test.ts` (rojo con 3 fallos antes del arreglo), `driverPocosMegas.test.ts`, `mapaAlAbrir.test.ts`, `rutaAlPasajero.test.ts`, `seguridad.test.ts`, `rutaMapaConductor.test.ts`.
- Pendiente fuera de esta rama: medir mosaicos en teléfono real; medir el cable en staging con la rama desplegada.
