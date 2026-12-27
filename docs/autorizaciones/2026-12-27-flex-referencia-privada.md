# Autorización: la referencia privada en «flex» (C-REFERENCIA-PRIVADA)

Módulo: flex
Tipo: normal
Autor: sesión de la fila de main (tren)
Ordenó: Gerencia
Cita: «Antes de aceptar, el conductor ve la dirección sin la referencia; al aceptar, completa. […] ALCANCE: también Comida.» (Gerencia, 27 dic 2026)
Commit: 2f950138052

## Qué se cambia

Las instrucciones y referencias de cada parada salen al conductor solo con la ruta aceptada, en carga o en curso (`flex/rutasComun.ts`). La empresa las ve siempre.

## Por qué

Antes de aceptar, cualquier conductor que recibía la oferta podía leer cómo entrar a una casa («portón negro», un código) y, en la oferta de viaje, el nombre de un menor o de otra persona. Se vio leyendo el código el 27 dic 2026. No se midió en producción cuántas ofertas llevan referencia: esa cuenta la hace Gerencia.

## Riesgo y consecuencias

Si saliera mal, el conductor con una ruta activa no sabría cómo entregar. Lo cuidan las pruebas de aceptar, cancelar y terminar una ruta.

## Cómo se vuelve atrás

Revertir el cambio C-REFERENCIA-PRIVADA y publicar. No hay migraciones ni datos que deshacer: solo cambia lo que se muestra. Tarda lo que tarda una publicación.

## Respuesta del dueño

Respuesta del dueño (revisor-calidad, módulo flex, color AMARILLO, riesgo medio)
Qué gana: las instrucciones y referencias de cada parada (cómo entrar a una casa, códigos de puerta) solo las ve el conductor mientras la ruta está aceptada, en carga o en curso. Antes de aceptar, cancelada o terminada (completada o con incidencias) no salen. La empresa las sigue viendo siempre.
Qué puede romper: si esa lista falla, el conductor con una ruta activa no sabe cómo entregar. Un estado nuevo quedará oculto hasta sumarlo a la lista. En una ruta asignada directamente, las ve después de confirmarla. Al cerrar la ruta deja de verlas; los reintentos y las devoluciones se hacen antes, con la ruta en curso.
Si puede esperar a la 1.0: No. Expone datos de acceso a casas a quien no aceptó o ya no lleva la ruta, y el cambio en el módulo es pequeño.
Lo que no comprobé: no medí en producción cuántas rutas tienen estas instrucciones, ni revisé hoy la salud ni los errores del módulo. Las pruebas en la nube no habían terminado.
