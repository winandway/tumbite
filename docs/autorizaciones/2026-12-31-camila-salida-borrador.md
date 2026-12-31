# Camila · la respuesta que se prepara para una gerencia tiene más sitio, y se sabe si llegó cortada

Módulo: camila
Tipo: normal
Autor: sesión de soporte de Gerentes (rama fase-soporte-ia-lecturas)
Ordenó: Gerencia (sesión de automatización de soporte, 31 de diciembre de 2026; Richard preguntó qué falta para lanzarlo)
Cita: «Probar el mismo DeepSeek con razonamiento y más salida, solo para casos_borradores. Es una hipótesis: comprobarla con el banco. Mirar si el tope de 700 explica la respuesta vacía de C-27. No proponer otro proveedor. Respetar el tope de 2 US$ al día.»
Commit: a25f5f83d59

## Qué se cambia

Solo `apps/servidor/src/camila/modelo.ts`: quien llama al modelo puede pedir más fichas de salida, y la respuesta dice si se quedó sin sitio. Sin pedirlo, todo sigue en 700, que es lo que usa Camila. Lo demás del cambio vive en casos de soporte, fuera de este módulo.

## Por qué

Con 18 mensajes reales de gerencias, una respuesta usó 694 de las 700 fichas. Forzando un corte, el error que sale es el mismo que se vio en producción con el caso C-27, y no decía que era un corte.

## Riesgo y consecuencias

Si el valor por defecto quedara mal, Camila contestaría más largo o más corto a clientes y conductores. El modelo, el proveedor, sus instrucciones y sus topes de gasto no cambian. El borrador conserva su tope de 2 dólares al día.

## Cómo se vuelve atrás

Revertir el commit por el tren. No hay tablas ni datos que deshacer.

## Respuesta del dueño

Contesta: revisor-calidad, dueño de `camila`. No puede esperar. Apruebo solo estas dos adiciones a `modelo.ts`.
Qué gana: El borrador de un Gerente puede pedir más de 700 fichas, y una respuesta cortada se reconoce como cortada en vez de leerse como vacía.
Qué puede romper: Si fallara el valor por defecto, cambiaría el largo de lo que Camila contesta a clientes y conductores; sigue en 700 y `modelo.test.ts` lo comprueba. El borrador puede gastar más por respuesta, y las respuestas largas pueden chocar con el límite de 20 segundos de la llamada, que no medí.
¿Puede esperar a la 1.0?: No. Según el papel, ya hay respuestas reales al borde del tope (694 de 700) y un caso que quedó vacío, y el arreglo no cambia nada para quien no lo pide. Esas cifras no las comprobé en producción.

## Firma

Revisado-por: revisor-calidad, dueño del módulo camila (31 de diciembre de 2026), sobre a25f5f83d59, revisado dentro de 0a6e6d55271.

Firmo solo las dos adiciones a `camila/modelo.ts`: pedir más fichas de salida y saber si la respuesta llegó cortada. Sin pedirlo, Camila sigue en 700. Comprobé que ningún commit posterior de la rama toca ese archivo y que sus pruebas pasan en dacff63a627. Richard no escribió la frase de romper el congelamiento: el cambio pasa porque el dueño contesta que no puede esperar. No miré la salud de Camila en producción ni medí el límite de 20 segundos con respuestas largas.
