## C-SMS-LEGAL — la privacidad explica los mensajes de texto (31 oct 2026, EE. UU.)

- **Por qué:** Twilio exige, para verificar el número gratuito (sin eso los SMS a EE. UU. fallan con el error 30034), que la política de privacidad diga cómo se aceptan los mensajes, STOP/HELP, tarifas y que el número no se comparte para publicidad. Rechazan si falta.
- **Qué hay:** sección 12 «Mensajes de texto (SMS)» con `id: 'sms'` en `PRIVACIDAD` (es y en) de `apps/panel/src/sitio/legales.ts`. Ancla pública: divoox.com/privacy#sms.
- **Prueba:** `legales.test.tsx` → «mensajes de texto (verificación de Twilio y CTIA)». Comprobada en rojo.
- **No tocar:** las cuatro piezas (opt-in, STOP, HELP, tarifas, no compartir) mientras haya un número verificado.
