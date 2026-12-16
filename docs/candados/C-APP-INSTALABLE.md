## C-APP-INSTALABLE (13 nov 2026, Richard) — todos los países

- **Qué faltaba:** la versión web de las tres apps (`/app`, `/driver`, `/restaurant`) no se podía «Agregar a la pantalla de inicio» como aplicación: no tenía manifiesto ni ícono de Apple. Richard la quiere para quien tiene iPhone mientras Apple revisa y para arrancar en países donde casi nadie usa la tienda.
- **Qué se hizo:** `apps/cliente/scripts/instalable.mjs` corre al final de `build:app-web`, `build:repartidor-web` y `build:restaurante-web`: escribe `manifest.json` (nombre de `app.json`, `display: standalone`, inicio y alcance en la base de la app, color de cada app), los íconos de 180, 192 y 512 desde `assets/icon.png` y enlaza todo en `index.html`. Sin trabajador de servicio a propósito: no guarda copias viejas de la app.
- **Cómo se comprueba:** `e2e/recorrido/instalable.spec.ts` (corre en cada verificación y contra el sitio de pruebas). Comprobado en rojo quitando el enlace del manifiesto de la app del cliente.
- **Qué NO hay que tocar:** el orden `claro.mjs` → `instalable.mjs` en los tres guiones de `package.json`.
- **Límites de la versión instalada desde la web en iPhone:** recibe avisos solo si se permiten y, en iPhone, solo agregada a inicio (C-AVISOS-WEB); no manda la ubicación con la pantalla apagada; el código de recogida se escribe, no se escanea.
