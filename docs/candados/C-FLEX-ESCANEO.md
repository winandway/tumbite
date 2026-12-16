## C-FLEX-ESCANEO · La carga se hace escaneando, sin duplicar

- Qué: `POST /datos/v1/flex/conductor/rutas/{r}/escanear` acepta el QR `dvx:…`, el Code 128 (12 letras) o el código de seguimiento (`leerCodigoEscaneado`). Solo paquetes ACTIVOS de esa ruta (`ruta_paquetes`, un paquete en una sola ruta activa por `ruta_paquetes_activo`). Lo ajeno responde 404 sin pistas. Repetir responde `yaCargado` y el evento lleva idempotencia `escaneo:<ruta>:<paquete>`. Sin todo cargado (o marcado faltante) no se sale.
- Candado: `flexRutas.test.ts` («escaneo repetido no duplica…»). La app lee `qr` y `code128` (`apps/repartidor/src/flex/MiRuta.tsx`).
