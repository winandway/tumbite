## C-FLEX-OSCURO, C-FLEX-LISTA-UNIDA y C-FLEX-PANTALLA-COMPLETA (31 oct 2026, Richard con las capturas de Amazon Flex) — todos los países

- **Qué es:** «Mi ruta» va en fondo oscuro azul petróleo (no cansa la vista en horas de reparto), con texto blanco por defecto (`Texto` en `flex/piezas.tsx`, toda la paleta vive ahí) y botones secundarios con borde azul claro (`Boton oscuro`). Dentro de la ruta no va la cabecera del logo: la franja de Divoox Flex lleva la flecha para salir y «Ayuda de emergencia». La lista de paradas va unida por una línea que se pone verde a medida que se entrega, con el chulito verde, la hora y la siguiente parada resaltada.
- **No tocar:** no volver a `lienzo(...)` para `miRuta`, ni usar `C.secundario` (negro) como color de texto en Flex: sobre el fondo oscuro no se ve.
- **Prueba:** `flexMiRutaRepaso.test.ts` (comprobada en rojo). Captura original: `docs/capturas/flex-lista-unida-es.png`.
