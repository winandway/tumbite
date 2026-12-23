# Solicitud de revisión de billetera · traspaso seguro

Módulo: billetera
Tipo: normal
Autor: Astra (codex/driver-traspaso-seguro-23dic)
Ordenó: Gerencia
Cita: «Propuesta: idempotency-key como en los pasos del viaje, releer al fallar, prueba en rojo en servidor y app. Rama aparte, después de C069; no frena este tren.»
Commit:

## Qué se cambia

Cada confirmación de «Pasar a mi saldo» de Driver identifica la solicitud. La app conserva la clave hasta recibir el resultado y relee ambos saldos si falla la respuesta. El servidor vincula la clave con el conductor autenticado. Repetir el traspaso devuelve el comprobante de la operación anterior sin otro descuento. Una clave ya usada con otro importe se rechaza. Si el importe disponible cambia, una solicitud con clave requiere confirmar el monto disponible. Los clientes anteriores sin clave y el paso interno de crédito mantienen su comportamiento.

## Por qué

En el ensayo local del 23 de diciembre, de 314 centavos se pasaron 50. Reenviar la misma solicitud dejó 214 en ganancias en vez de 264. La app tampoco avisaba si la consulta del saldo tras un retiro fallaba. No hay un caso real identificado ni se modificó una cuenta de producción.

## Riesgo y consecuencias

Un error puede convertir ganancias retirables en saldo para comisiones dos veces, ocultar un traspaso legítimo o mostrar un monto desactualizado. La protección requiere el servidor y Driver actualizados. Las apps anteriores sin clave siguen expuestas a una respuesta perdida. Probar los asientos, la secuencia servidor antes de Driver y la app instalada antes de anunciar el cambio. Sin migración de tablas.

## Cómo se vuelve atrás

Antes de integrar, dejar esta rama fuera de Trenes. Si ya se publicó, detener la distribución de la nueva app y conservar el servidor compatible para las instalaciones con clave. Coordinar con Trenes la reversión del cambio de interfaz y la verificación en pruebas antes de volver a publicar. No eliminar asientos ni corregir saldos a mano. Conservar la protección del servidor mientras haya clientes que envíen la clave.

## Respuesta del dueño

<!-- Pendiente del dictamen independiente solicitado en A080. La autoría del cambio no puede llenar ni firmar esta sección. -->
