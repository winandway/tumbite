# Billetera · la venta de saldo a un comercio baja el saldo prepago del Gerente

Módulo: billetera
Tipo: normal
Autor: sesión principal de Gerencia (rama fase-venta-comercio-prepago)
Ordenó: Richard
Cita: «Sí, arregla ese bug de dinero», el 30 de diciembre de 2026, en respuesta a la pregunta que explicaba el fallo, que nadie lo ha usado, que toca la billetera congelada y qué se afectaría si saliera mal.
Commit: c53a0f1758c

## Qué se cambia

`saldoPrepagoGerente.ts` (solo `filasVentaPrepagada`, que ahora también sirve para la venta a un comercio) y `ventaComercio.ts`. Donde la ciudad paga en bolívares, vender saldo a un comercio exige que al Gerente le alcance su saldo para vender, lo baja y no le deja deuda, todo en la misma tanda.

## Por qué

La venta a un conductor ya funciona así desde el 8 de diciembre; la venta a un comercio se quedó con la regla vieja. Al Gerente no le bajaba el saldo y le quedaba una deuda que no debe. Se encontró leyendo el código; en producción todavía no hay ninguna venta a un comercio.

## Riesgo y consecuencias

Si saliera mal, afectaría solo a la venta de saldo de un Gerente a un comercio en ciudades que pagan en bolívares. No cambia la venta a conductores, los saldos existentes, las comisiones ni las tablas.

## Cómo se vuelve atrás

Revertir el commit por el tren. No hay datos ni tablas que deshacer.

## Respuesta del dueño

Contesta: tesorero
Qué gana: donde la ciudad paga en bolívares, la venta a un comercio baja el saldo prepago del Gerente, no le deja deuda y no vende más de lo que tiene; queda igual que la venta a un conductor.
Qué puede romper: solo la venta del Gerente a un comercio (un rechazo por falta de saldo, o una venta equivocada que gasta saldo real y no tiene botón de anular).
¿Puede esperar a la 1.0?: no. Es un error de dinero y conviene arreglarlo antes de la primera venta real a un comercio, para no tener que corregir libros después.

## Firma

Firma: Richard, el 30 de diciembre de 2026, en el chat de la sesión principal de Gerencia.
Cita: «Sí, arregla ese bug de dinero», en la tarjeta que explicaba el fallo, el módulo congelado y el riesgo.
