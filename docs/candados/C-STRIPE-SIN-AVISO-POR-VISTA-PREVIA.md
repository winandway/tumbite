## C-STRIPE-SIN-AVISO-POR-VISTA-PREVIA · ninguna vista previa gasta un aviso de Stripe: trae sus eventos por la API y solo procesa los suyos (22 dic 2026, sesión DevEx por orden de Gerencia) — todos los países · vistas previas por rama (producción no cambia)

- **Qué se rompió:** Stripe de prueba admite 16 avisos (webhooks) por cuenta y cada vista previa creaba el suyo. Con más de 16 ramas abiertas, la siguiente no podía abrir, y la poda vivía en rojo: el 22 dic había 15 de 16, todos de ramas abiertas. La poda (C-STRIPE-AVISOS-PODA) solo podía soltar avisos; no podía hacer lugar para siempre.
- **Causa real:** un aviso por vista previa no cabe en un tope fijo de 16.
- **Qué se hizo:** se eligió la vía más segura de las dos estándar. La otra, un solo aviso que reparte los eventos, exige un Worker nuevo, un secreto compartido y una puerta abierta más.
  - Todo lo que una vista previa crea en Stripe lleva `metadata[vista_previa] = <su nombre>`: intentos de pago, suscripciones, transferencias, intentos de configuración y sesiones de pago, con lo que la sesión crea. Lo pone `conMarcaVistaPrevia` en `stripe.ts`, por la que pasan las 52 llamadas; nadie tiene que acordarse.
  - En el dominio de una vista previa, con llave de PRUEBA, el servidor trae sus eventos de `GET /v1/events` como mucho cada 3 segundos (`stripeEventosVistaPrevia.ts`).
  - Solo se queda con los suyos: por la marca del objeto o por la de su intento de pago o su suscripción. Los demás son de otra vista previa o del sitio compartido y nunca se tocan. Un evento en modo real frena todo.
  - Se los entrega a su PROPIO receptor `/datos/stripe/aviso`, firmados con un secreto que el guion hace al azar y nunca sale de la vista previa. El receptor es el mismo de producción, con su firma y su idempotencia, así que el cobro no cambia.
  - Si el receptor no acepta uno, la marca de avance se queda antes de él y la vuelta siguiente lo repite.
  - El guion ya no crea avisos. Sigue borrando los viejos, de antes de este cambio, también el suyo.
- **Cómo comprobar (vista en ROJO antes del arreglo):**
  - `npx vitest run apps/servidor/src/stripeEventosVistaPrevia.test.ts`: con el código anterior la prueba no carga.
  - Con el arreglo pasan 11 pruebas: dos vistas previas en la misma cuenta, firma válida, marca que avanza y que se queda ante un 409, y un evento en modo real que frena.
  - En vivo: la vista previa de la rama del arreglo abre sin crear aviso y sus guiones de pago acreditan.
- **Qué NO tocar:**
  - No volver a crear un aviso por vista previa.
  - No procesar eventos sin la marca de la vista previa.
  - No traer eventos fuera del dominio de una vista previa ni con una llave que no sea de prueba.
  - No saltarse el receptor ni su firma.
