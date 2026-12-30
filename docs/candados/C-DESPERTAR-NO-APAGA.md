# C-DESPERTAR-NO-APAGA — el aviso de despertar no puede apagar el rastreo

- **Alcance:** todos los países · servidor y Driver Android.
- **Qué se rompió:** desde el 15 dic 2026 el servidor mandaba un aviso silencioso a los 5, 20, 35… minutos sin ubicación de un conductor en línea, para que Driver levantara el rastreo. En el teléfono, `rearmarDesdeFondo` primero DETENÍA la tarea de ubicación y después intentaba arrancarla con la app detrás. La librería de ubicación lo prohíbe (`LocationModule.kt`: lanza el error de «servicio en primer plano no permitido» cuando la app no está delante). Resultado: la tarea quedaba borrada, el pulso nativo creía al conductor desconectado y el rastreo solo volvía al abrir la app.
- **Evidencia:** ficha `docs/investigaciones-rea/2026-12-24-ubicacion-que-no-se-pierde.md` (REA sobre el instalador 0.1.192 y lectura del código). No se reprodujo en teléfono; no se midió cuántos casos de producción vienen de aquí.
- **Qué se hizo (24 dic 2026):**
  - Servidor: `DESPERTAR_ENCENDIDO = false` en `apps/servidor/src/despertarSinSenal.ts`. No se manda el aviso a ninguna versión.
  - Driver: `rearmarDesdeFondo` ya nunca detiene la tarea; solo la arranca si no está registrada, y manda la posición.
- **Cómo comprobar:** `npx vitest run apps/servidor/src/despertarNoApaga.test.ts`.
- **Qué NO tocar:** no volver a encender el aviso hasta que la versión MÍNIMA de Driver sea una con el arreglo y se haya probado en teléfono real que despertar no corta el rastreo.
- **Desde el 28 dic 2026 (C-SERVICIO-REVIVE):** el aviso, además de no apagar, levanta el servicio si murió. Papel: `docs/candados/C-SERVICIO-REVIVE.md`.
