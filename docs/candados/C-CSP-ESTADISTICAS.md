## C-CSP-ESTADISTICAS (30 oct 2026) — todos los países

- **Qué se rompió:** en cada pantalla que sirve el servidor la consola marcaba un error: el borde de Cloudflare inyecta su script de estadísticas (`static.cloudflareinsights.com`) y la política de seguridad lo bloqueaba. Hallado con REA en el repaso de pantallas (`docs/investigaciones-rea/2026-10-30-repaso-pantallas.md`).
- **Arreglo:** `apps/servidor/src/seguridad.ts` permite ese dominio en `script-src`, y nada más de afuera además de Stripe y Turnstile.
- **Candado:** `app.test.ts` («la política deja cargar las estadísticas de Cloudflare y nada más…») compara la lista exacta de `script-src`; comprobada en rojo.
- **Lección del recorrido del 30 oct:** el sitio de pruebas guarda las cuentas de corridas anteriores y tiene todos los servicios encendidos; toda prueba que registre cuentas usa teléfonos propios por corrida y no da por hecho qué servicio está «por venir».
