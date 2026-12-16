## C-STRIPE-ES419 (31 oct 2026) — EE. UU. (app de iPhone del cliente)

- **Qué se veía:** en la hoja de pago, en español, «permites que {Divoox} cargue en tu tarjeta…» (con llaves).
- **Causa real:** la traducción es-419 del SDK de Stripe para iPhone trae «{%@}» (la es-ES está bien). Nuestro `merchantDisplayName` es correcto.
- **Arreglo:** `plugins/stripe-espanol.js` agrega al `post_install` del Podfile un paso que cambia «{%@}» por «%@» en las traducciones de StripePaymentSheet. Comprobado: después de `pod install` el texto sale sin llaves. Prueba `packages/compartido/src/stripeEspanol.test.ts`. Se quita cuando Stripe corrija su traducción.
