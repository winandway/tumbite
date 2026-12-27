# Autorización: la referencia privada en «comida» (C-REFERENCIA-PRIVADA)

Módulo: comida
Tipo: normal
Autor: sesión de la fila de main (tren)
Ordenó: Gerencia
Cita: «Antes de aceptar, el conductor ve la dirección sin la referencia; al aceptar, completa. […] ALCANCE: también Comida.» (Gerencia, 27 dic 2026)
Commit: 2f950138052

## Qué se cambia

Ningún archivo de producto de Comida cambia. Cambia su comportamiento desde `rutas/operacion.ts`: el repartidor ve las indicaciones, las alergias y los datos de un regalo solo al aceptar.

## Por qué

Antes de aceptar, cualquier conductor que recibía la oferta podía leer cómo entrar a una casa («portón negro», un código) y, en la oferta de viaje, el nombre de un menor o de otra persona. Se vio leyendo el código el 27 dic 2026. No se midió en producción cuántas ofertas llevan referencia: esa cuenta la hace Gerencia.

## Riesgo y consecuencias

Si saliera mal, el pedido llegaría sin indicaciones ni alergias a quien lo aceptó. Lo cuida la prueba del circuito de comida.

## Cómo se vuelve atrás

Revertir el cambio C-REFERENCIA-PRIVADA y publicar. No hay migraciones ni datos que deshacer: solo cambia lo que se muestra. Tarda lo que tarda una publicación.

## Respuesta del dueño

Contesta: jefe-operaciones, dueño de «comida». Leí el código (a3b38ba006d..e88f2e3d667) sin correr pruebas y sin mirar producción.
Qué gana: el teléfono y el mensaje de un regalo, las alergias, las indicaciones y la referencia de la casa solo los ve quien acepta el pedido.
Qué puede romper: nada que el repartidor viera en la tarjeta para decidir: siguen restaurante, entrega, distancias, minutos, artículos y cobro. Al aceptar llega todo (aPedido, rutas/pedidos.ts:591-600). Queda un límite: el apartamento va pegado a la dirección y se sigue viendo en la oferta (rutas/pedidos.ts:951-952 y 2353). Está anotado en FILA.md.
¿Puede esperar a la 1.0?: No. Incluye el teléfono de una tercera persona, visible para quien no ha aceptado.
