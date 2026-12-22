# Vistas previas sin aviso de Stripe propio: lo que crean lleva su nombre (C-STRIPE-SIN-AVISO-POR-VISTA-PREVIA)

Módulo: billetera
Tipo: normal
Autor: sesión DevEx (Claude)
Ordenó: Gerencia
Cita: «con dieciséis avisos de prueba de Stripe como máximo, no puede haber un aviso por cada vista previa, porque se va a llenar siempre. Estudia la forma estándar… Elige la más segura, con prueba en rojo… Nada en modo vivo de Stripe.»
Commit: 9babdc1c91

## Qué se cambia

Del módulo solo cambia `apps/servidor/src/stripe.ts`, que es una dependencia de la billetera. Se agrega `conMarcaVistaPrevia`: cuando el servidor corre en el dominio de una vista previa por rama, a lo que crea en Stripe le suma `metadata[vista_previa] = <nombre de la vista previa>`. Eso cubre intentos de pago, suscripciones, transferencias, intentos de configuración y sesiones de pago, con lo que la sesión crea. La metadata que ya llevaba cada llamada (pedido, recarga, usuario) se conserva entera. Ninguna otra llamada cambia. Fuera de una vista previa la marca es nula y el cuerpo de cada llamada queda idéntico al de hoy.

El cambio entero, del que esto es una pieza: la vista previa ya no crea un aviso (webhook) en Stripe. En su dominio y con llave de prueba, trae sus eventos de la API de Stripe (`stripeEventosVistaPrevia.ts`, conectado en `app.ts`), se queda solo con los que llevan su nombre y se los entrega a su propio receptor `/datos/stripe/aviso`, firmados con un secreto al azar que nunca sale de ella. El receptor de cobros es el mismo de producción y no cambia.

## Por qué

Stripe de prueba admite 16 avisos por cuenta y cada vista previa creaba el suyo. El 22 dic había 15 de 16, todos de ramas abiertas. Con más de 16 ramas abiertas, la vista previa siguiente no puede abrir, y la poda diaria vive en rojo. Sin la marca, una vista previa que trae eventos no sabría cuáles son suyos y podría procesar el pago de otra rama de la misma cuenta de prueba.

## Riesgo y consecuencias

- **Producción:** no cambia nada. La marca solo se pone en el dominio de una vista previa (`esHostVistaPrevia`), y una prueba exige que fuera de ella el cuerpo de la llamada no lleve `vista_previa`.
- **Peor caso en una vista previa:** un evento se queda sin entregar. Entonces el pago de prueba no se acredita en esa vista previa y su guion sale en rojo. Nunca toca dinero real: solo corre con llave `sk_test_`/`rk_test_`, y un evento en modo real frena la vuelta.
- **Pruebas:**
  - `stripeEventosVistaPrevia.test.ts` (11 pruebas) cubre dos vistas previas en la misma cuenta, la firma que el receptor acepta y la marca que no avanza ante un 409.
  - Las 28 suites que usan Stripe o el receptor pasan (428 pruebas).
- **En vivo:** la vista previa de la rama corrió el circuito de pagos de prueba sin aviso propio. Dio «venta de saldo de 10 dólares: acreditada al instante, una sola vez», capturó al entregar, devolvió con un solo reembolso y la conciliación cuadró.

- **Riesgo que vio el tesorero:** si fallaba la consulta del pago padre por un corte de red, el evento se contaba como ajeno y se perdía sin reintento. Se arregló en este mismo cambio: un error que no sea «no existe» frena la vuelta y el evento se repite en la siguiente. La prueba «corte de red» falla con la versión anterior.

## Cómo se vuelve atrás

Revertir el commit por el tren, en unos minutos. La vista previa vuelve a crear su aviso propio, como antes del 22 dic. Producción no tiene nada que deshacer.

## Respuesta del dueño

Contesta: tesorero
Qué gana: Las vistas previas dejan de llenar el cupo de 16 avisos de Stripe de prueba; ya no se abre ni se cierra ningún aviso por rama. Cada vista previa solo procesa sus propios cobros, porque cada pago lleva su nombre en la metadata. Leí el código y el diff; la prueba en vivo de la rama pasó (venta de 10 dólares acreditada una sola vez, conciliación que cuadra).
Qué puede romper: Producción no cambia: la marca solo se fija en un dominio de vista previa que empieza por «divoox-preview-»; si no, es nula y el cuerpo de las llamadas queda igual, y el receptor no se toca. La metadata existente (pedido_id, recarga_id y demás) no se pisa: se copia y solo se suma `vista_previa`. Las claves de idempotencia no cambian. Un evento ajeno no se procesa y los de cuentas conectadas se descartan. Un evento en modo real corta la vuelta, y solo se activa con llave sk_test_ o rk_test_. Riesgo menor, solo en vistas previas: si falla la consulta al pago padre por un error de red, el evento se cuenta como ajeno y se perdería sin reintento.
¿Puede esperar a la 1.0?: Sí podría esperar, porque no toca dinero real. Pero el cupo lleno bloquea abrir vistas previas y esta solución es segura: conviene entrar ya.
