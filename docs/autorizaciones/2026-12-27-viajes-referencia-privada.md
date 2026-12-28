# Autorización: la referencia privada en «viajes» (C-REFERENCIA-PRIVADA)

Módulo: viajes
Tipo: normal
Autor: sesión de la fila de main (tren)
Ordenó: Gerencia
Cita: «Antes de aceptar, el conductor ve la dirección sin la referencia; al aceptar, completa. […] ALCANCE: también Comida.» (Gerencia, 27 dic 2026)
Commit: 36bd206d184

## Qué se cambia

La oferta de viaje sale sin la referencia y sin nombres cuando viaja un menor u otra persona (`rutas/viajes.ts`, `viajeTercero.ts`). El historial y el recibo del conductor, y el recibo por enlace, salen sin la referencia (`rutas/viajesHistorial.ts`).

## Por qué

Antes de aceptar, cualquier conductor que recibía la oferta podía leer cómo entrar a una casa («portón negro», un código) y, en la oferta de viaje, el nombre de un menor o de otra persona. Se vio leyendo el código el 27 dic 2026. No se midió en producción cuántas ofertas llevan referencia: esa cuenta la hace Gerencia.

## Riesgo y consecuencias

Si saliera mal, quien aceptó no vería cómo llegar a la puerta. Lo cuidan las pruebas de aceptar y de viaje completo. El recibo que el pasajero recibe por correo, WhatsApp o enlace ya no trae su propia referencia; dentro de la app sí.

## Cómo se vuelve atrás

Revertir el cambio C-REFERENCIA-PRIVADA y publicar. No hay migraciones ni datos que deshacer: solo cambia lo que se muestra. Tarda lo que tarda una publicación.

## Respuesta del dueño

Contesta: jefe-operaciones, dueño de «viajes». Leí el código (a3b38ba006d..e88f2e3d667) sin correr pruebas y sin mirar producción.
Qué gana: antes de aceptar ya no se ven la referencia (portón, código) ni el nombre del menor o de quien viaja. Al aceptar sale todo (rutas/viajes.ts:880). El historial y el recibo del conductor dejan de mostrar la referencia. Las Driver instaladas siguen mostrando el aviso: «Recoges a un menor: nombre al aceptar» y «Pasajero: nombre al aceptar».
Qué puede romper: (1) si la referencia era la única pista clara del lugar, el conductor decide solo con dirección, mapa, distancia y sector (rutas/viajes.ts:644-645). (2) Para devolver un objeto olvidado ya no ve la referencia en el historial (rutas/viajesHistorial.ts:263 y 346). (3) Solo se quita lo que va tras « · Ref.: » (packages/compartido/src/puntoExacto.ts:267); lo escrito dentro de la dirección se sigue viendo. (4) La oferta ya no dice quién paga en efectivo; las Driver instaladas muestran «Paga quien pidió».
¿Puede esperar a la 1.0?: No. Es privacidad de la casa y de menores, hoy, ante conductores que no han aceptado. No se contó cuántas ofertas llevan referencia.

Nota del autor: el dueño leyó la punta e88f2e3d667. Después cambió esto en el producto, en 2f950138052: el conductor de confianza tampoco ve el nombre de quien pide si viaja un menor u otra persona. Y por una pregunta de Gerencia al revisar: el historial y el recibo del conductor sí traen la referencia mientras todavía lleva el viaje.
