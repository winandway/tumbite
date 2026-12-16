## C-DOCS-BARRA-SIN-MEDIDAS · los íconos de la barra de Docs no repiten su tamaño en cada página (12 dic 2026) — todos los países · web (Docs)

- **Qué se rompió:** el octavo tren (puntos, corte de la promoción de Guayana y El Aguinaldo) pasó su verificación y entró a main, pero la publicación se frenó: el paquete pesaba 112,4 MB (tope 112) y las páginas prearmadas 30,1 MB (tope 30). Producción se quedó en el tren anterior.
- **Causa real:** las guías nuevas sumaron páginas, y cada una de las 759 páginas repite la barra lateral con unos 80 íconos. Cada ícono llevaba escrito `width="15" height="15"`.
- **Qué se hizo:** `IconoGuia` (`apps/panel/src/sitio/docs/Docs.tsx`) acepta el tamaño como opcional. La barra lo omite y el tamaño va una sola vez en `estilos.css` (`.docs-barra li a .icono-guia`). Se ve igual. Las páginas bajaron a 29,3 MB y el paquete pasa.
- **Prueba (vista en rojo):** `docsLiviana.test.tsx`, «los íconos de la barra no repiten su ancho y alto».
- **Cómo se comprueba:** `npm run build && bash scripts/empaquetar.sh pruebas` termina con «Paquete de pruebas revisado».
- **Qué NO tocar:** no subir los topes. Ojo: el margen de las páginas es de 0,7 MB. La siguiente tanda grande de guías necesita otra dieta: el resto de la barra todavía repite textos y enlaces en cada página.
