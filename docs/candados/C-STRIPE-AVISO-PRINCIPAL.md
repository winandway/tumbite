## C-STRIPE-AVISO-PRINCIPAL · El aviso principal es el que recibe los pagos

- Qué: `POST /datos/interno-stripe/avisos/principal/eventos` busca el aviso de este sitio que escucha `payment_intent.succeeded` (aunque también escuche `account.updated`, como el de staging creado a mano) y le agrega los eventos que falten; nunca quita ninguno ni toca avisos de otros negocios de la cuenta.
- Candado: `rutas/stripeAvisos.test.ts`, comprobado en rojo con la regla vieja (que lo confundía con el de cuentas conectadas).
