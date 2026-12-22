## C-FLEX-ETIQUETA-EMPRESA · Toda etiqueta de Divoox Flex lleva el logo de Divoox y el nombre de la empresa (21 dic 2026, Richard por Gerencia) — todos los países · panel de la empresa

- **Qué pidió Richard:** que el nombre de la empresa que usa el software vaya en texto plano y pequeño en la etiqueta, para saber de quién es el paquete, junto al logo de Divoox, en las dos etiquetas: la del panel y la térmica de 4 × 6.
- **Qué se hizo:** la etiqueta del panel (`Etiqueta` en `apps/panel/src/panel/flex/PantallasEnvios.tsx`, también la compacta) lleva el nombre bajo el logo (`etiqueta-empresa`); la térmica 4 × 6 (`pdfEtiquetas.ts`) lo dibuja en 6,5 puntos y gris bajo el logo. El «Remitente» de abajo sigue igual.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `apps/panel/src/panel/flex/etiquetaEmpresa.test.tsx`.
- **Qué NO tocar:** el logo va una sola vez, arriba (C-ETIQUETA-UN-LOGO); la etiqueta nunca lleva el teléfono del destinatario (C-FLEX-ETIQUETA).
