## C-TIENDAS-FOTO-PROPIA para todos (NXT-8x, 3 nov 2026). Todos los países.

- **Qué faltaba (lo encontró el revisor):** la regla «nadie usa la foto de otro comercio» vivía solo en los productos; un restaurante podía guardar en un plato o en su portada la foto que subió otro.
- **Qué se hizo:** una sola pieza, `exigirFotoPropia` (`apps/servidor/src/fotoPropia.ts`), en crear y editar plato y en guardar el restaurante (`rutas/catalogo.ts`) y en los productos (`rutas/tiendas.ts`): 422 `campo: 'imagen'` con aviso es/en. Una cuenta sin restaurante tampoco estrena el suyo con la foto de otro.
- **Pruebas (comprobadas en rojo el 3 nov con `catalogo.ts` anterior):** `apps/servidor/src/fotoPropia.test.ts`; las de productos siguen en `rutas/tiendas.test.ts`.
- **Qué NO tocar:** toda ruta nueva que guarde una foto de un negocio pasa por `exigirFotoPropia`.
