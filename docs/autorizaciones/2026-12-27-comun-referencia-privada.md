# Autorización: la referencia privada en «comun» (C-REFERENCIA-PRIVADA)

Módulo: comun
Tipo: normal
Autor: sesión de la fila de main (tren)
Ordenó: Gerencia
Cita: «Antes de aceptar, el conductor ve la dirección sin la referencia; al aceptar, completa. […] ALCANCE: también Comida.» (Gerencia, 27 dic 2026)
Commit: 2f950138052

## Qué se cambia

Una pieza nueva, `sinReferencia` (`packages/compartido/src/puntoExacto.ts`), quita de una dirección la referencia que escribió la persona. Nada de lo que ya existía en ese archivo cambia.

## Por qué

Antes de aceptar, cualquier conductor que recibía la oferta podía leer cómo entrar a una casa («portón negro», un código) y, en la oferta de viaje, el nombre de un menor o de otra persona. Se vio leyendo el código el 27 dic 2026. No se midió en producción cuántas ofertas llevan referencia: esa cuenta la hace Gerencia.

## Riesgo y consecuencias

Si saliera mal, una dirección se vería cortada donde se usa la pieza. Lo cuidan sus pruebas.

## Cómo se vuelve atrás

Revertir el cambio C-REFERENCIA-PRIVADA y publicar. No hay migraciones ni datos que deshacer: solo cambia lo que se muestra. Tarda lo que tarda una publicación.

## Respuesta del dueño

Respuesta del dueño (revisor-calidad, módulo comun, color AMARILLO, riesgo alto)
Qué gana: una sola pieza (sinReferencia, en packages/compartido/src/puntoExacto.ts) quita de una dirección la referencia que escribió la persona. La usa el servidor para que no salga donde no debe. Una dirección sin referencia sale igual.
Qué puede romper: corta todo lo que venga desde « · Ref.: ». Hoy la referencia se agrega al final, después del apartamento. Si algún día se agrega algo detrás, también se cortaría. Si alguien escribe esa marca a mano, el resto de su texto no se ve donde se usa la pieza. No quita el apartamento ni lo escrito dentro de la misma dirección.
Si puede esperar a la 1.0: No. Sin esta pieza la referencia, que puede llevar un código de puerta, se ve antes de aceptar.
Lo que no comprobé: no revisé hoy la salud ni los errores del módulo, ni medí el peso de la web. Las pruebas en la nube no habían terminado.
