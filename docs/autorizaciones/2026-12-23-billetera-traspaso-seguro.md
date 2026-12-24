# Solicitud de revisión de billetera · traspaso seguro

Módulo: billetera
Tipo: normal
Autor: Astra (codex/driver-traspaso-seguro-23dic)
Ordenó: Gerencia
Cita: «Propuesta: idempotency-key como en los pasos del viaje, releer al fallar, prueba en rojo en servidor y app. Rama aparte, después de C069; no frena este tren.»
Commit: 0d3f2c609d1f3d7bdfd1e3a703507da7b3a22ce2, 7cf46e2a946bbd6d46bd3d32fcf43e74a2f1718e

## Qué se cambia

Cada confirmación de «Pasar a mi saldo» de Driver identifica la solicitud. La app conserva la clave hasta recibir el resultado y relee ambos saldos si falla la respuesta. El servidor vincula la clave con el conductor autenticado. Repetir el traspaso devuelve el comprobante de la operación anterior sin otro descuento. Una clave ya usada con otro importe se rechaza. Si el importe disponible cambia, una solicitud con clave requiere confirmar el monto disponible. Los clientes anteriores sin clave y el paso interno de crédito mantienen su comportamiento.

## Por qué

En el ensayo local del 23 de diciembre, de 314 centavos se pasaron 50. Reenviar la misma solicitud dejó 214 en ganancias en vez de 264. La app tampoco avisaba si la consulta del saldo tras un retiro fallaba. No hay un caso real identificado ni se modificó una cuenta de producción.

## Riesgo y consecuencias

Un error puede convertir ganancias retirables en saldo para comisiones dos veces, ocultar un traspaso legítimo o mostrar un monto desactualizado. La protección requiere el servidor y Driver actualizados. Las apps anteriores sin clave siguen expuestas a una respuesta perdida. Probar los asientos, la secuencia servidor antes de Driver y la app instalada antes de anunciar el cambio. Sin migración de tablas.

## Cómo se vuelve atrás

Antes de integrar, dejar esta rama fuera de Trenes. Si ya se publicó, detener la distribución de la nueva app y conservar el servidor compatible para las instalaciones con clave. Coordinar con Trenes la reversión del cambio de interfaz y la verificación en pruebas antes de volver a publicar. No eliminar asientos ni corregir saldos a mano. Conservar la protección del servidor mientras haya clientes que envíen la clave.

## Respuesta del dueño

Contesta: tesorero
Qué gana: si se pierde la respuesta al pasar ganancias a saldo, repetir la misma solicitud ya no descuenta dos veces. El conductor no pierde ganancias retirables, y la app vuelve a leer sus saldos y avisa cuando no pudo confirmarlos.
Qué puede romper: el traspaso de ganancias a saldo de los conductores en todos los países. Si se cambia el identificador fijo del ajuste, dos envíos a la vez descuentan dos veces y acreditan una. «Pasar todo» puede ser rechazado si parte de las ganancias tiene su cobro pendiente. Las apps sin clave siguen expuestas. El servidor se publica antes que la app.
¿Puede esperar a la 1.0?: No, porque el doble descuento está reproducido y convierte ganancias que el conductor puede retirar en saldo que ya no puede retirar. No hay un caso real identificado, así que no es una emergencia y va por el tren normal.

## Visto bueno y firma

El tesorero devolvió 0d3f2c609d (C083) y dio el visto bueno a 7cf46e2a94 el 23 de diciembre: 181 pruebas en verde en una copia local, y la prueba de concurrencia vista en rojo al cambiar el identificador del ajuste.

Gerencia leyó el cambio completo del servidor y de `traspasar.ts` y lo firma en este commit. La firma no autoriza a publicar: faltan la verificación completa en la nube y la app instalada. El servidor va antes que Driver.

Queda anotado y no impide: el monto del aviso 409 y la casilla de la app dividen siempre entre cien. Hay que corregirlo antes de ofrecer este traspaso en monedas sin decimales (Colombia, Chile, Paraguay).
