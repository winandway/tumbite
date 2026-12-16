## C-IDENTIDAD-DIVOOX: la identidad visual sale solo de los vectores aprobados (23 oct 2026)

- **Archivos maestros:** `identidad-divoox/` (manual de marca v1, seis SVG aprobados, PNG, favicon). No se editan.
- **Generador:** `node scripts/marca/generar-identidad.mjs` produce TODAS las piezas: logo y variantes SVG de la web (`apps/panel/public/marca/divoox-*.svg`), favicon, íconos de la web, tarjeta para redes (`og.png`), íconos de las tres apps (cliente fondo rojo, repartidor negro, restaurante blanco; adaptativos y monocromo de Android), logo de la cabecera de cada app y la mascota vieja reemplazada por el isotipo. Todo con `object-fit: contain`: nada se estira.
- **Dos ajustes, sin tocar trazos:** (1) la «palabra sola» se guarda sin los trazos del isotipo que el SVG tenía fuera del recuadro (aparecían si se estiraba); (2) sobre fondo rojo, el isotipo para fondo oscuro perdía el punto rojo (su anillo es transparente): se pone un disco blanco solo dentro del hueco, como el ícono rojo del manual.
- **Regla del manual:** el logo completo para fondo oscuro lleva la X roja: nunca sobre rojo (en la portada, las placas rojas llevan solo el isotipo blanco).
- **Colores:** rojo `#F20D20`, acento `#C20A1A`, negro `#101010`, gris `#666B73` (`packages/compartido/src/marca.ts` y CSS).
- **Fotos de marketing con la marca vieja** (banners, cartel, local, entrega, repartidor): ya no se muestran; en su lugar van placas con el logo (`PlacaMarca` en `Landing.tsx`) hasta que marketing entregue fotos nuevas.
- **Capturas:** rehechas con `npm run recorrido:capturas` (158 capturas para Docs y la portada).
