# Autorización: billetera · fase-recarga-monto-recibido (commits 454b255bf2e, bc009add951 y c045dacf2fb)

Módulo: billetera
Tipo: normal
Autor: desarrollador (rama fase-recarga-monto-recibido)
Ordenó: Gerencia
Cita: «El registro en bolívares de la venta debe reflejar lo que llegó de verdad, para que la caja del Gerente cuadre con su banco.»
Commit: 454b255bf2e, bc009add951, c045dacf2fb

## Qué se cambia

En `apps/servidor/src/billeteraVentas.ts` cambia la comprobación del cuadre, que es solo de lectura. Una venta en bolívares que nació de una recarga por pago móvil cuadra si sus bolívares son los que el Gerente anotó como recibidos y si dan exactamente ese saldo a la tasa fijada, hacia abajo al centavo. Todas las demás ventas siguen con la igualdad exacta de siempre. Agregado después de la respuesta del tesorero, por su duda del monto mal escrito: al anular la venta, la recarga vuelve a esperar y se confirma con una venta nueva; por eso la venta anulada se compara con los bolívares que ella misma anotó, y la llave de la recarga se lee con su largo fijo. Fuera de este archivo, `venderSaldo` recibe los bolívares que llegaron y la tabla `recargas_pago_movil` suma dos columnas, `recibido` y `acreditado`.

## Por qué

El 24 de diciembre, en Valencia, un conductor pidió 2,00 dólares (Bs 1.897,93) y transfirió Bs 2.000,00. Se le acreditan 2,10 dólares y entraron Bs 2.000,00 al banco, pero 2,10 dólares por la tasa son Bs 1.992,83. Con la regla vieja, la billetera del Gerente marcaría esa venta como descuadrada siempre.

## Riesgo y consecuencias

Si la regla quedara mal, la billetera del Gerente mostraría un descuadre falso o dejaría pasar uno de una recarga. No mueve dinero. Lo que sí mueve dinero es la recarga, que ahora acredita lo que el Gerente escribe: por eso lleva tope del doble de lo pedido, venta mínima, máximo por venta, topes del día y saldo para vender. Toca a los Gerentes de países con pago móvil, hoy Venezuela.

## Cómo se vuelve atrás

Se revierten los tres commits, del más nuevo al más viejo (c045dacf2fb, bc009add951 y 454b255bf2e), y se publica por el tren. Advertencia: si ya hay ventas que reemplazaron a una anulada (su id termina en `-2`, `-3`…), la billetera vieja no las reconoce como de una recarga y las marcaría descuadradas cuando sus bolívares no sean el equivalente exacto. Las dos columnas pueden quedarse: son opcionales y nadie más las lee. Las ventas hechas con un monto corregido saldrían como descuadradas en la billetera hasta volver a poner el cambio. El saldo de los conductores no se toca.

## Respuesta del dueño

Contesta: tesorero
Qué gana: Se acredita al conductor lo que de verdad llegó al banco del Gerente (en el caso de Valencia, 2,10 USD por Bs 2.000,00 y no 2,00) y la billetera registra esos mismos bolívares, así que cuadra con el banco.
Qué puede romper: El cuadre de las ventas nacidas de una recarga admite menos de un centavo de dólar de bolívares sin asignar (hasta unos Bs 9,49 a la tasa del caso), que se queda el Gerente; y solo comprueba que lo anotado sea coherente, no que coincida con el banco, así que un monto mal escrito por el Gerente cuadra igual.
¿Puede esperar a la 1.0?: no, hoy un conductor que transfiere de más no recibe esa plata como saldo y la billetera del Gerente no refleja lo que entró a su banco.

Nota: El tesorero reconfirmó su respuesta el 24 dic tras el cambio de la venta anulada (bc009add951): las cuatro líneas no cambian.
