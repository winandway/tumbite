# Autorización: la prueba del visitante de Camila deja de fallar a medianoche

Módulo: camila
Tipo: normal
Autor: sesión de Camila (arquitectura)
Ordenó: Gerencia
Cita: «arreglen de raíz una prueba que falla sola y frena las verificaciones de todos» (27 dic 2026, transmitida por la sesión de reparto compartido, de parte de Gerencia). Dentro del congelamiento, Gerencia deja entrar «arreglos de fallos con prueba en rojo».
Commit:

## Qué se cambia

Solo pruebas. `camila.test.ts` corre su caso del visitante con el reloj parado a mediodía, y la base de pruebas gana la forma de parar su hora. Ni una línea de lo que usa Camila en producción cambia.

## Por qué

El 28 dic, a las 00:00:49 UTC, la prueba falló en la nube sin que el producto tuviera un fallo y frenó la verificación de otra rama. En el primer minuto de cada día UTC vuelve a pasar.

## Riesgo y consecuencias

Bajo: no toca clientes, dinero ni datos. Lo peor sería que la prueba dejara de vigilar los frenos del visitante; sigue comprobando los mismos, con las mismas cifras.

## Cómo se vuelve atrás

Se revierte el commit. No hay nada que apagar en producción.

## Respuesta del dueño

Contesta:
Qué gana:
Qué puede romper:
¿Puede esperar a la 1.0?:
