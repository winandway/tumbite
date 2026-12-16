## C-ACCESO-ENLACES-CENTRADOS (13 nov 2026, Richard) — todos los países

- **Qué se veía:** en la entrada del panel, «¿Olvidaste tu contraseña?» quedaba corrido a la izquierda mientras el enlace de crear cuenta salía centrado.
- **Causa:** los dos son botones con aspecto de enlace; el largo ocupaba todo el ancho y se centraba solo, el corto se quedaba al inicio de la línea.
- **Arreglo:** `apps/panel/src/estilos.css`, regla `.acceso > .enlace` (bloque, ancho completo, texto centrado).
- **Cómo se comprueba:** `e2e/recorrido/accesoCentrado.spec.ts` (el centro del texto de cada enlace coincide con el del botón, en computadora y celular). Visto en rojo con la compilación anterior.
