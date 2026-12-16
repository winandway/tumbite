## C-PRUEBAS-TIEMPO-NUBE · las pruebas del servidor no se caen por una máquina lenta de la nube (9 dic 2026) — todos los países · servidor (solo pruebas)

- **Qué se rompió:** el verify de main del 9 dic (corrida 48241745677, commit 772da32a96) quedó en rojo y sin publicar por «Test timed out in 5000ms» en `codigoCanales.test.ts`. El primer arreglo, que solo le daba más tiempo a esa prueba, cayó en su propia verificación (corrida 48250810323) por lo mismo en otra prueba, `whatsappFalta.test.ts`. Esas corridas tardaron cerca de 40 minutos; el mismo código pasa verde en otras.
- **Causa real:** las pruebas del servidor arman bases enteras en memoria. En la Mac tardan uno o dos segundos, pero en una máquina de la nube varias veces más lenta pasan de los 5 s que vitest trae por defecto. No es un fallo del código probado.
- **Qué se hizo:** el bloque «servidor» de `vitest.config.mts` lleva `testTimeout: 20_000`. Las pruebas con un límite propio mayor (`lecturasCatalogo`, 120 s) lo conservan.
- **Cómo se comprueba (vista en ROJO antes):** `npx vitest run apps/servidor/src/pruebasTiempoNube.test.ts`: sin el `testTimeout` del bloque falla con «falta testTimeout en el bloque servidor».
- **Qué NO tocar:** no quitar ni bajar de 20 s ese límite; si otro bloque empieza a caer por tiempo en la nube, darle el suyo, en vez de poner límites prueba por prueba.
