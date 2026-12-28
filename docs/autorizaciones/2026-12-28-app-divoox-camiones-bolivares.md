# App Divoox · al pagar el camión sale el monto en bolívares

Módulo: app-divoox
Tipo: normal
Autor: desarrollador (rama fase-camiones-bolivares-28dic)
Ordenó: Richard, por Gerencia
Cita: «ahí no sale el monto en bolívares en BCB que yo voy a pagar. Debería de actualizar esa parte ahí rapidito… si pusimos el monto al BCB, ¿por qué no nos sale?» (28 dic 2026)
Commit: 36fa175c9ad

## Qué se cambia

En `apps/cliente/src/camiones/`, la pantalla de pago del flete muestra los bolívares, la tasa oficial con su fecha y un botón para copiar el monto. En `apps/servidor/src/camiones/cliente.ts`, el contrato vivo manda ese dato. Nada fuera de Camiones cambia.

## Por qué

Richard pagó la primera mudanza real y la pantalla le pedía pagar «el equivalente en bolívares» sin decirle cuánto era.

## Riesgo y consecuencias

Solo se muestra: el precio en dólares, la comisión y los saldos no se tocan. Si la tasa saliera mal, el cliente pagaría de más o de menos; por eso es la misma lectura que usan los viajes, con su control de cordura, y sin tasa vigente no sale ningún número.

## Cómo se vuelve atrás

Revertir el commit por el tren. La pantalla vuelve a la frase de antes.

## Respuesta del dueño

Contesta: (falta: la escribe el dueño o el suplente)
