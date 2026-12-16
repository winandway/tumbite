## C-PAGO-APPLE-PAY (31 oct 2026) — EE. UU. (app de iPhone del cliente)

- **Qué se rompió:** en el iPhone, al llegar al pago, la hoja de Stripe no abría y salía en rojo «`merchantIdentifier` is required…». No se podía pagar ni con tarjeta. Lo vio Richard en la compilación 8 (la que Apple revisaba).
- **Causa real:** `initPaymentSheet` pedía Apple Pay (`applePay`) y `initStripe` no recibía el identificador de comercio de Apple.
- **Arreglo:** Apple Pay solo se pide si la compilación trae `EXPO_PUBLIC_APPLE_PAY_COMERCIO` (el identificador `merchant.com.tumbite.cliente` ya dado de alta con su certificado de Apple Pay en Stripe); entonces va también a `initStripe`. Sin la variable: tarjeta y Google Pay. Prueba `packages/compartido/src/pagoApplePay.test.ts` (comprobada en rojo).
- **No tocar:** no se vuelve a poner `applePay` suelto en la hoja. Para encender Apple Pay: certificado en Stripe → variable en `eas.json` → compilar.
