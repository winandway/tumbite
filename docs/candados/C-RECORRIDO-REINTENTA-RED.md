## C-RECORRIDO-REINTENTA-RED: un corte de conexión del alojamiento no tumba el recorrido (22 oct 2026)

- **Qué pasaba:** en el sitio de pruebas, llamadas a la API del recorrido fallaban de vez en cuando con «read ECONNRESET» (corte de conexión del alojamiento, no de la app). El 22 oct falló dos veces seguidas el recorrido en inglés, en lugares distintos.
- **Qué se hizo:** `e2e/recorrido/fixtures.ts` envuelve el `request` de Playwright y agrega `maxRetries: 3` a cada llamada. Playwright reintenta SOLO errores de red, nunca una respuesta 4xx o 5xx: un fallo real de la app sigue fallando. `recorrido.spec.ts` e `internacional.spec.ts` importan `test` de ahí.
- **Ojo en local:** si se corre el recorrido varias veces sin preparar la base, se acumulan restaurantes con el mismo nombre y la prueba falla por «strict mode». Se arregla con `SIN_COMPILAR=1 node scripts/recorrido/preparar.mjs`.
