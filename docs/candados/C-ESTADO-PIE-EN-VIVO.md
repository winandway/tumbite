## C-ESTADO-PIE-EN-VIVO · el punto del estado real en el pie de todas las páginas públicas (16 dic 2026, Richard por Gerencia) — todos los países · servidor y web pública

- **Qué se rompió:** el pie solo tenía el enlace «Estado del sistema»; quien veía una falla no sabía si era general sin abrir la página.
- **Causa real:** no existía una lectura liviana del estado para todas las páginas.
- **Qué se hizo:** `GET /datos/estado-publico/resumen` (`responderResumenEstado`, `apps/servidor/src/rutas/estadoPublico.ts`) da solo `general` y `comprobado` de la MISMA caché de 45 s que la página: ni una consulta más a la base. `EstadoPie` (`apps/panel/src/sitio/EstadoPie.tsx`), en `Pie.tsx`, muestra el punto verde «Todos los sistemas funcionan» / «All systems operational», amarillo, rojo o gris, y lleva a /status o /es/status, como Stripe y Atlassian. Sin respuesta queda en gris «Estado del sistema»: nunca inventa el verde.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `npx vitest run apps/panel/src/sitio/EstadoPie.test.tsx apps/servidor/src/estadoPublico.test.ts -t "PIE-EN-VIVO|mirar la página"` (seis fallan sin el punto).
- **Qué NO tocar:** el pie no pide la página entera ni consulta en bucle; nunca verde sin respuesta.
- **16 dic, en vivo:** en computadora el texto se partía en dos renglones dentro de la fila del pie; ahora va en uno (`white-space: nowrap`), con su prueba en rojo.

- **16 dic 2026, aire con los derechos:** en computadora el texto del punto salía pegado al de derechos («lentosreservados»). `.pie-estado` lleva 24 px de margen a la derecha; prueba en `EstadoPie.test.tsx` (en rojo con el margen en cero).
