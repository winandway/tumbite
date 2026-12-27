# Cómo se desconecta un conductor: Uber Driver, Lyft Driver y Dasher (27 dic 2026)

Encargo de Gerencia: que ningún conductor se desconecte sin querer. Todos los países, app Driver.

**Etiquetas:** [DOC] documentación publicada · [OBS] observación · [INF] inferencia · [NV] no verificable.

**Límites:** solo páginas públicas leídas el 27 dic 2026. No se abrió ninguna app de terceros por dentro ni se usaron cuentas. REA no se ejecutó: no hay artefacto autorizado de estas apps, y el fallo propio salió de nuestro código. Que una página no mencione una confirmación no prueba que la app no la tenga.

## Qué hacen

| App         | Conectarse                        | Desconectarse                                                                                                                           | ¿Pide confirmar?                      |
| ----------- | --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| Uber Driver | Un toque en «GO» [DOC 1, 2]       | Un toque en «Go Offline», sobre el mapa [DOC 1]                                                                                         | La página no menciona ninguna [DOC 1] |
| Lyft Driver | Un toque en el volante [DOC 3, 4] | Otro toque en el mismo volante: queda gris y dejan de llegar solicitudes al momento; durante un viaje, ese pasa a ser el último [DOC 3] | La página no menciona ninguna [DOC 3] |
| Dasher      | «Dash Now» [DOC 5]                | Dentro del menú de arriba a la izquierda, junto a pausar y extender [DOC 5]                                                             | No está documentado [NV]              |

- Deslizar, en Uber, queda para los pasos del viaje (empezar y completar), no para desconectarse [DOC 1, 2].
- Dasher ofrece pausar antes que terminar: hasta 35 minutos, y si no vuelve, la app termina sola [DOC 6].
- Con viajes entrando, la captura de la competencia del 20 dic muestra «Desconectarme» abajo, a la vista [OBS, ficha `2026-12-20-uber-driver-pantalla-del-viaje.md`].
- El sitio exacto del botón en la versión de hoy de Uber y de Lyft, y si sale una ventana, no se pudo comprobar [NV]. Páginas de terceros que hablan de deslizar o de confirmar se descartaron: no son oficiales.

## Comparación con Divoox Driver

- Conectarse y desconectarse se deslizan: es más difícil hacerlo sin querer que con el toque de Uber o de Lyft.
- Conectado, la hoja recogida dejaba «Desliza para desconectarte» como una barra negra maciza: el botón más fuerte de la pantalla, donde un momento antes se deslizó para conectarse. En las tres apps, desconectarse no es la acción principal mientras se espera [INF].
- Al desconectar todo no salía ningún aviso; al desconectar un solo servicio, sí.
- **Fallo propio:** las dos barras llamaban a la misma función, que hacía lo contrario del estado guardado en el teléfono. Con las dos lecturas del servidor cruzadas, la barra hacía lo contrario de lo que decía.

## Decisión

1. Cada barra manda su propia orden (C-CADA-BARRA-SU-ORDEN).
2. Desconectarse sigue a la vista y deslizando, sin ventana de confirmar: ninguna de las tres la documenta y sería una traba. Con lector de pantalla se sigue preguntando, porque ahí no hay gesto que hacer.
3. **Propuesta, espera a Richard:** que la barra de desconectarse sea secundaria (blanca con borde) y que, al desconectarse, un aviso corto lo diga. Está en la rama local `fase-driver-desconectarse-aparte-27dic` y no va en esta versión de Driver.
4. No se movió al menú, como Dasher: C-ESPERA-EN-MAPA la quiere en la hoja recogida. Si la medida no baja, es lo siguiente que se puede probar.

## Qué no se sabe

- Muchas desconexiones voluntarias ocurren dentro del primer minuto, pero muy pocas en los primeros segundos: un doble deslizamiento inmediato no lo explica todo. La causa de ese grupo no está demostrada.
- Que la barra negra empuje a desconectarse es una hipótesis [INF]. Se comprueba comparando, antes y después de la versión, qué parte de las conexiones se corta por el propio conductor en el primer minuto (`historial_conexion`, motivo «conductor»).

## Fuentes

1. Uber, «How to take trips»: https://www.uber.com/gr/en/drive/basics/how-to-take-trips/
2. Uber, «Driver app»: https://www.uber.com/us/en/drive/driver-app/
3. Lyft, «Go online»: https://www.lyft.com/hub/posts/go-online
4. Lyft, «Explore the Lyft Driver app»: https://www.lyft.com/hub/posts/explore-the-lyft-driver-app
5. DoorDash, «Dasher App Overview»: https://help.doordash.com/en-us/dashers/article/dasher-app-overview
6. DoorDash, «How do I pause a Dash?»: https://help.doordash.com/en-us/dashers/article/how-do-i-pause-a-dash
