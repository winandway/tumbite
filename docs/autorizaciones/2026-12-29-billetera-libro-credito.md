# Billetera · la alarma del libro reconoce el crédito permitido del conductor

Módulo: billetera
Tipo: normal
Autor: sesión «Mantenimiento del historial de sesiones» (rama fase-libro-credito-29dic)
Ordenó: Richard
Cita: «Autorizo» a «¿Autorizas corregir la alarma del libro, que está en un módulo congelado?», el 29 de diciembre de 2026, después de leer qué cambia, qué se puede romper, qué no se toca y cómo se vuelve atrás.
Commit: ver la firma

## Qué se cambia

La pieza «libro» de la salud deja de marcar error cuando el prepago negativo de un conductor está dentro del crédito que Divoox le permite. Cambian `internacional/libro.ts` (solo `saludLibro`) y `finanzas/reloj.ts` (solo el conteo `libroNegativos`). La regla vive en una pieza nueva, `deudaPermitida.ts`.

## Por qué

El canario de producción está en rojo desde el 28 de diciembre por un solo conductor que usó su crédito permitido. Mientras siga en rojo, tapa cualquier fallo de verdad.

## Riesgo y consecuencias

Si la regla quedara mal, la alarma podría callar un saldo negativo real. Lo cubren pruebas de los dos lados: en el límite está bien y un centavo más allá es error. No mueve dinero: no cambia saldos, cobros, comisiones, límites ni quién puede trabajar. No escribe nada nuevo en la base.

## Cómo se vuelve atrás

Revertir el commit por el tren. No hay datos ni tablas que deshacer. La alarma vuelve a contar todo negativo como error.

## Respuesta del dueño

Contesta: tesorero
Qué gana: la alarma del libro deja de marcar error por el crédito permitido y vuelve a distinguir fallos reales.
Qué puede romper: no mueve dinero. Puede callar un negativo de prepago que no venga de comisión, hasta el límite de la ciudad o el tope de flota. Puede volver a rojo si el límite baja después de tomada la deuda.
¿Puede esperar a la 1.0?: no. Con la alarma siempre en rojo no se ven los fallos de verdad.

## Firma

Firma: Richard, el 30 de diciembre de 2026 (UTC), en el chat de esta sesión.
Cita: «Firmo la alarma», en respuesta a la pregunta que explicaba qué cambia, que no mueve dinero, que se puede volver atrás y el riesgo de que un cobro doble dentro del crédito no dé aviso.
Condición: verificación completa de la nube en verde sobre la punta final.
