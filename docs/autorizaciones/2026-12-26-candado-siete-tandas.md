# Autorización: el recorrido de la nube pasa de cinco a siete tandas (C-RECORRIDO-TANDAS)

Módulo: candado
Tipo: normal
Autor: desarrollador
Ordenó: Gerencia
Cita: «siete tandas pasa a prioridad uno de la compuerta… sube hoy la rama de siete tandas, pásala por el revisor y mándame los cuatro datos: firmo en el momento» (Gerencia, sesión de control, 26 dic 2026, a la sesión de trenes)

## Qué se cambia

Del módulo solo se toca `.github/workflows/verify.yml`, en el trabajo `recorrido`:

- Líneas 104 a 108 (comentario): se quita la descripción vieja («en CINCO tandas», «la 3 y la 4 se reparten todo lo demás», «Camila y el correo pasan a la 5») y quedan las líneas 104 a 109 con lo vigente: siete tandas, armadas por los segundos medidos en la nube, margen de 10 minutos de pruebas, qué dos cosas se cambian juntas y que la tanda que no alcanza lo dice.
- Línea 114, que pasa a ser la 115: `tanda: [1, 2, 3, 4, 5]` pasa a `tanda: [1, 2, 3, 4, 5, 6, 7]`.

No cambia ningún otro trabajo, condición, comando ni el tope de 20 minutos. `verify-listo` sigue exigiendo el recorrido entero en verde: junta el resultado de todas las tandas, sean cinco o siete.

Fuera del módulo, en el mismo cambio: `scripts/recorrido/tandas.mjs` (siete tandas y margen de 600 segundos en vez de 750), su prueba, su candado y la bitácora.

## Por qué

No puede esperar a la 1.0 porque frena los trenes, y por ahí sale todo lo demás:

- El 26 dic 2026 la tanda 3 del tren 29 se cortó a los 20 minutos (verify 51971407891), por la prueba 76 de 88 y sin ninguna rota. Había una versión de tienda esperando.
- El reparto por tiempo medido quitó el corte, pero con cinco tandas cada una suma unos 712 segundos de pruebas contra un margen de 750: quedan unos 38 segundos por tanda.
- Un archivo nuevo sin medir pesa 67 segundos. Con tres archivos nuevos la prueba del reparto se pone en rojo y frena el tren que los lleve. Con siete tandas (unos 509 segundos, margen de 600) caben unos nueve.

## Riesgo y consecuencias

- Cada verificación con pantallas (main, trenes, cola y ramas que las piden) usa dos máquinas más de la nube. Si la cola está llena, alguna tanda puede esperar turno.
- Al repartir de nuevo, pruebas que no compartían base pasan a compartirla, y una puede estorbar a otra. Ya pasó una vez en cinco tandas y se arregló. Se ve en la verificación de esta rama, antes de entrar.
- Si la lista de `verify.yml` y el número de `tandas.mjs` no coinciden, la prueba `recorridoTandas.test.ts` queda en rojo: ninguna tanda se pierde en silencio.
- No toca la app, los datos, el dinero ni a ningún usuario.

## Cómo se vuelve atrás

Revertir el commit del cambio y publicarlo por el tren: vuelven las cinco tandas con el mismo reparto por tiempo medido y el margen de 750 segundos. Revertir también toca `verify.yml`, así que lleva su papel y su firma, o la marca de emergencia si está frenando.

## Respuesta del dueño

<!-- La contesta Gerencia al firmar. El autor no la llena. -->

Contesta: Gerencia
Qué gana: la verificación deja de cortarse por tiempo sin ninguna prueba rota. El 26 dic 2026 la tanda 3 se cortó a los 20 minutos tres veces (verify 51994589794, 52000758081 y 52011782787) y frenó la rama de Android del chat de soporte. Con siete tandas la más lenta usó 10,4 minutos de pruebas (corrida 52012124972).
Qué puede romper: dos máquinas más por verificación; pruebas que pasan a compartir base pueden estorbarse (se ve en la verificación del tren, antes de entrar). La tanda 6 salió más lenta de lo previsto con una sola corrida: se vuelve a medir en el tren siguiente. No toca la app, los datos, el dinero ni a ningún usuario.
¿Puede esperar a la 1.0?: No. Frena los trenes, y por los trenes sale todo lo demás.
