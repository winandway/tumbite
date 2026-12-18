# Marca de agua en las pantallas que se capturan (17 dic 2026)

Pedido de Richard: _«cuando se hagan esas capturas, obligar a tener gotas de agua… del logo de nosotros… no sé si eso se puede»_. Todos los países · Divoox, Driver y la web. Candado C-MARCA-DE-AGUA.

## Referencia y evidencia

- [DOC] Android: desde Android 14 una app puede enterarse de que se tomó una captura (`Activity.ScreenCaptureCallback`, permiso `DETECT_SCREEN_CAPTURE`), pero solo recibe el aviso: nunca la imagen, así que no la puede marcar. Fuente: developer.android.com, «Screenshot detection» (Android 14).
- [DOC] iPhone: `UIApplication.userDidTakeScreenshotNotification` avisa DESPUÉS de la captura y no trae la imagen. Apple no ofrece forma pública de impedirla ni de cambiarla. Fuente: developer.apple.com (UIKit) y foros de Apple Developer.
- [DOC] Bloquear la captura (FLAG_SECURE en Android, `expo-screen-capture` en Expo) existe, pero deja la pantalla negra en la captura. Para Divoox está PROHIBIDO: la gente comparte su viaje por seguridad.
- [DOC] Las empresas que marcan lo que se comparte (Lark/Feishu, DingTalk) lo resuelven con una **marca de agua visible, siempre dibujada sobre la pantalla**, tenue y repetida, para que toda captura o foto la lleve. Se configura en su consola de administración (Lark: Seguridad → Protección de información → Marca de agua). Fuentes: larksuite.com, centro de ayuda («Watermark settings», «Turn on screen capture protection»); help.dingtalk.io («global visible watermark»).
- [OBS] Uber y DiDi ponen su logo en el recibo y en la página del viaje compartido, en la cabecera. Un recorte de la captura (lo que más se pasa por WhatsApp) pierde la cabecera.
- [INF] Por eso una sola marca grande o solo en la cabecera no basta: el estándar que sobrevive a un recorte es la rejilla tenue.

## Decisión

- El isotipo oficial (vector 05, para fondo claro), sin inclinarlo ni deformarlo (manual de marca), de 36 puntos, en rejilla abierta (128 × 148, filas corridas medio paso), con opacidad 0,07. Todo vive en `packages/compartido/src/marcaDeAgua.ts`.
- Va ENCIMA del contenido, sin recibir toques y oculto para los lectores de pantalla. En la web va fija sobre toda la pantalla visible.
- Pantallas: viaje en curso del cliente (Moto, Carro, envíos), recibo del viaje, oferta del conductor (la hoja común de viajes y pedidos) y «Compartir mi viaje».
- El isotipo de las apps sale del vector con `node scripts/marca/generar-marca-agua.mjs`; la web usa los mismos trazos dentro de un fondo SVG.

## Pruebas de aceptación

- `packages/compartido/src/marcaDeAgua.test.ts`: tenue (entre 0,04 y 0,1), cubre la pantalla de 375 × 812, cualquier recorte de un cuarto lleva un isotipo entero, filas corridas, la web usa los trazos oficiales tal cual y sin inclinar.
- `packages/movil/src/marcaDeAgua.test.ts`: las cuatro pantallas la llevan y nada en el repositorio bloquea la captura (rojo comprobado quitándola de la hoja de la oferta y agregando FLAG_SECURE).
- Capturas reales: candado visual de la nube (viaje del tercero en curso, enlace compartido, oferta del conductor), en español y en inglés.
