## C-ICONOS-TRANSPARENTES — la barra de abajo del cliente salía con cuadros grises (2 nov 2026) — todos los países

- **Qué se veía:** en la app del cliente (web y iPhone, desde UX-3), los cuatro íconos de la barra de abajo eran cuadros grises y uno rojo.
- **Causa real:** UX-3 los pinta con `tintColor`, y los PNG `apps/cliente/assets/inicio/nav-*.png` tenían fondo blanco opaco: se pintaba el cuadro entero.
- **Arreglo:** los cuatro PNG ahora tienen fondo transparente (el trazo oscuro pasó a ser la opacidad).
- **Prueba:** `packages/compartido/src/iconosTransparentes.test.ts` revisa las esquinas de todos los íconos que se pintan (en rojo con los PNG viejos).
