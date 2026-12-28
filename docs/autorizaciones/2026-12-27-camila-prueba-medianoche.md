# Autorización: la prueba del visitante de Camila deja de fallar a medianoche

Módulo: camila
Tipo: normal
Autor: sesión de Camila (arquitectura)
Ordenó: Gerencia
Cita: «arreglen de raíz una prueba que falla sola y frena las verificaciones de todos» (27 dic 2026, transmitida por la sesión de reparto compartido, de parte de Gerencia). Dentro del congelamiento, Gerencia deja entrar «arreglos de fallos con prueba en rojo».
Commit: 977eb7a8de3eb00373f140d8ca89b35af050054a

## Qué se cambia

Solo pruebas. `camila.test.ts` corre su caso del visitante con el reloj parado a mediodía, y la base de pruebas gana la forma de parar su hora. Ni una línea de lo que usa Camila en producción cambia.

## Por qué

El 28 dic, a las 00:00:49 UTC, la prueba falló en la nube sin que el producto tuviera un fallo y frenó la verificación de otra rama. En el primer minuto de cada día UTC vuelve a pasar.

## Riesgo y consecuencias

Bajo: no toca clientes, dinero ni datos. Lo peor sería que la prueba dejara de vigilar los frenos del visitante; sigue comprobando los mismos, con las mismas cifras.

## Cómo se vuelve atrás

Se revierte el commit. No hay nada que apagar en producción.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: La prueba del visitante deja de fallar en el primer minuto del día UTC y de frenar la verificación de otras ramas, sin cambiar los frenos que vigila.
Qué puede romper: Nada de producción, porque solo cambia pruebas; una prueba futura que pare el reloj debe saber que CURRENT_TIMESTAMP sigue en la hora real.
¿Puede esperar a la 1.0?: No, porque el fallo vuelve cada día en ese minuto y frena las verificaciones de todos.
