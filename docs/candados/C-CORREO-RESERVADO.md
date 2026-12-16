## C-CORREO-RESERVADO — no se gastan correos en direcciones que no existen (2 nov 2026) — todos los países

- **Qué se rompió:** la respuesta de soporte a un restaurante real (formulario de contacto) no salió: «Hoy ya se enviaron los 1000 correos incluidos de tu plan». El cupo es de la cuenta y lo gastó el sitio de pruebas: el recorrido creó 333 cuentas en `recorrido.test` y `prueba.invalid` y les mandó bienvenidas, recibos y avisos.
- **Qué se hizo:** `esCorreoDePrueba` en `apps/servidor/src/correo.ts` (terminaciones `.test`, `.invalid`, `.example`, `.localhost`; dominios `example.com/net/org` y `ejemplo.com`). `enviarCorreo` responde `ok` con id `omitido-de-prueba` sin llamar al servicio. Con un transporte simulado (pruebas) no se omite, salvo `usarTransporteCorreo(t, { omitirDePrueba: true })`.
- **Prueba:** `correoReservado.test.ts` (en rojo sin el freno).
- **Qué NO tocar:** no cambiar las cuentas del recorrido a dominios reales.
