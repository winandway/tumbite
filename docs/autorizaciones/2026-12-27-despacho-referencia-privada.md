# Autorización: la referencia privada en «despacho» (C-REFERENCIA-PRIVADA)

Módulo: despacho
Tipo: normal
Autor: sesión de la fila de main (tren)
Ordenó: Gerencia
Cita: «Antes de aceptar, el conductor ve la dirección sin la referencia; al aceptar, completa. […] ALCANCE: también Comida.» (Gerencia, 27 dic 2026)
Commit: 2f950138052

## Qué se cambia

La oferta de reparto sale sin la referencia, las indicaciones, las alergias ni los datos de quien recibe un regalo (`rutas/operacion.ts`). La pantalla del viaje perdido sale sin la referencia (`unViajeUnConductor.ts`). No cambia quién recibe la oferta ni cómo se acepta.

## Por qué

Antes de aceptar, cualquier conductor que recibía la oferta podía leer cómo entrar a una casa («portón negro», un código) y, en la oferta de viaje, el nombre de un menor o de otra persona. Se vio leyendo el código el 27 dic 2026. No se midió en producción cuántas ofertas llevan referencia: esa cuenta la hace Gerencia.

## Riesgo y consecuencias

Si saliera mal, el repartidor que aceptó no tendría las indicaciones para entregar. Lo cuidan las pruebas de aceptar y soltar un pedido.

## Cómo se vuelve atrás

Revertir el cambio C-REFERENCIA-PRIVADA y publicar. No hay migraciones ni datos que deshacer: solo cambia lo que se muestra. Tarda lo que tarda una publicación.

## Respuesta del dueño

Contesta: jefe-operaciones, dueño de «despacho». Leí el código (a3b38ba006d..e88f2e3d667) sin correr pruebas y sin mirar producción.
Qué gana: la oferta de reparto y la pantalla del viaje perdido dejan de mostrar la referencia. La oferta tampoco lleva indicaciones, alergias ni datos de quien recibe un regalo. No cambia quién recibe la oferta, cuánto dura ni cómo se acepta.
Qué puede romper: todo conductor que mira una oferta recibe la dirección recortada y esos campos vacíos (rutas/operacion.ts:3296-3299). La tarjeta instalada no muestra esos campos; solo la dirección (apps/repartidor/src/grandes/Oferta.tsx:259). El viaje perdido recorta la recogida (unViajeUnConductor.ts:257). Quien acepta recibe el pedido completo por /repartidor/estado.
¿Puede esperar a la 1.0?: No. La fuga ocurre en cada oferta que lleve esos datos y el arreglo solo recorta lo que se muestra.
