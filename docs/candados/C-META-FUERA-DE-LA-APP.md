## C-META-FUERA-DE-LA-APP — las apps no cargan el píxel de Meta en su vista web (1 dic 2026) — todos los países · servidor, web y las tres apps

- **Qué se rompió:** las apps abren dentro de su vista web (PaginaEnApp) privacidad, términos, guías de Docs, recuperar la clave, borrar la cuenta y soporte. Producción ponía ahí el píxel de Meta. Divoox, Driver y también Merchant (que no lleva el SDK) mandaban a Meta, desde la app, la cookie, la IP, la página vista y los toques. Eso volvía falsas la declaración de Google («no se comparte nada» en Merchant) y la de Apple («nada para rastrear»). Lo encontró el auditor de tiendas el 1 dic 2026 (dictamen 2026-12-01-divoox-driver-meta-sdk-play-datos.md, en la carpeta de auditorías de Gerencia).
- **Qué se hizo:**
  1. Servidor (`llevaPixel` en apps/servidor/src/medicionMeta.ts): esas direcciones van sin la etiqueta del píxel, en inglés y en /es. Se decide por dirección y no por agente, porque la página se guarda en caché cuatro horas y la misma copia la ven todos. Esto cubre las compilaciones viejas.
  2. Apps (PaginaEnApp.tsx): la vista web agrega «DivooxApp» al agente.
  3. Web (medicion.js): con «DivooxApp» en el agente no carga Meta, en ninguna página. No se usa «wv»: Instagram y Facebook también lo traen y se perdería la medición de los anuncios.
- **Pruebas que se vieron en rojo antes del arreglo:**
  - en medicionMeta.test.ts, «las páginas que abren las apps van sin píxel»;
  - en medicion.test.ts, «dentro de la vista web de la app no carga Meta».
- **Política:** el píxel y el SDK de Meta salieron de la lista de proveedores «que no usan los datos para sus fines». Quedan solo en la sección 3, que dice que es compartir.
- **Cómo comprobar:** `curl -s https://divoox.com/privacy | grep -c divoox-meta-pixel` da 0. En la portada da 1.
- **Qué NO tocar:**
  - No quitar una dirección de SIN_PIXEL mientras alguna app publicada la abra en su vista web.
  - No cambiar la marca «DivooxApp» sin cambiar medicion.js en el mismo commit.
  - Si una pantalla nueva de la app abre otra página de divoox.com, esa dirección se agrega a SIN_PIXEL.
