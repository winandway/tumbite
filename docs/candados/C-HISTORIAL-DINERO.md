## C-HISTORIAL-DINERO y C-CALCULADORA-EN-VIVO (29 oct 2026) — todos los países

- **Historial:** cada `PUT /datos/admin/config-dinero` (EE. UU.) y `PUT /datos/admin/paises/:pais` deja una fila en `auditoria_admin` (objeto `config-dinero` o `config-pais:XX`) con autor, antes y después (`anotarCambioDinero` en `rutas/dinero.ts`). `GET /datos/admin/config-dinero/historial` lo lista con los campos que cambiaron; se ve en Superadmin → Dinero, «Historial de cambios». Nunca se borra.
- **Calculadora en vivo:** la calculadora pública (`apps/panel/src/sitio/Calculadora.tsx`) lee `/datos/config-dinero` y usa esa comisión, envío y servicio; los nombres de los planes muestran el porcentaje real. Sin respuesta del servidor, usa `CONFIG_DINERO_INICIAL`.
- **Prueba:** `apps/servidor/src/historialDinero.test.ts` (rojo comprobado quitando el registro), `apps/panel/src/panel/AdminDinero.test.tsx` y `apps/panel/src/sitio/Calculadora.test.tsx`.
