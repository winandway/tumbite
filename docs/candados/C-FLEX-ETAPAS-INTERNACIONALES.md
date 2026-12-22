## C-FLEX-ETAPAS-INTERNACIONALES · la empresa marca las etapas internacionales del paquete y sube la foto del producto, y todo queda en `paquete_eventos` (21 dic 2026, Richard por Gerencia, para la importadora de China) — todos los países · servidor, panel de empresas (`/panel/business`), página pública de seguimiento

- **Qué faltaba:** una importadora que imprime las etiquetas en China no tenía cómo decirle a quien recibe «tu paquete ya está en el almacén de China», «va en el barco», «está en aduana», «llegó al país». Tampoco podía subir la foto del producto. La app Divoox del comprador (sesión «Flex en la app del cliente», `apps/servidor/src/flexComprador/`) necesita leerlo de `paquete_eventos`.
- **Qué se hizo:**
  - **Pieza común:** `ETAPAS_INTERNACIONALES` y `NOMBRES_ETAPAS` (es/en) en `packages/compartido/src/flex.ts`. Los cinco nombres son el contrato con la app del comprador: `origen_recibido`, `transito_internacional`, `aduana_entrada`, `aduana_liberado` y `llegada_pais`. La foto es `foto_producto` con `metadatos_json = {"clave": "flex/producto/<empresa>/<paquete>/<id>.<ext>"}`.
  - **Servidor** (`apps/servidor/src/flex/etapas.ts`):
    - `POST /empresas/:id/etapas` (permiso `paquetes.eventos`) marca una etapa a una importación, un lote, un manifiesto o una lista de códigos (seguimiento, etiqueta o la referencia de la empresa), hasta 10.000 paquetes. Lleva fecha opcional (no futura ni de hace más de seis meses), ciudad y nota.
    - Una etapa NO cambia el estado del paquete. Se anota UNA vez por paquete (idempotencia `etapa:<paquete>:<etapa>`), con `INSERT OR IGNORE … SELECT`: una sola sentencia para todo el lote.
    - `POST /empresas/:id/paquetes/:paquete/foto-producto` (permiso `envios.crear`): la imagen tal cual, hasta 3 MB, con el tipo real mirado en los bytes. Va al almacén privado con `guardarFoto` (sin GPS) y queda el evento.
    - `POST /empresas/:id/fotos-producto/enlaces`: hasta 20 filas `{codigo, url}` con enlaces https. Cada fila responde por su cuenta.
    - Todo queda en la auditoría (`paquete.etapa`, `paquete.foto_producto`).
  - **Panel:** «Etapas internacionales» en cada manifiesto y en las etiquetas de una importación. «Etapas y fotos del producto por CSV» en la lista de manifiestos (columnas `codigo, etapa, fecha, ciudad, foto_url`; agrupa por etapa en tandas de 2.000, y las fotos en tandas de 20). «Foto del producto» en la ficha del paquete. La trazabilidad del panel nombra las etapas y los eventos de manifiesto y traslado (`eventosFlex`), en vez de mostrar el código.
  - **Seguimiento público** (`apps/panel/src/sitio/Seguimiento.tsx`): muestra las etapas con su nombre. La foto del producto NO sale ahí, porque es privada. Los eventos se ordenan por fecha (`ORDER BY creado_en, id`) porque una etapa se puede marcar después con su fecha real.
- **Cómo comprobar (vista en ROJO):**
  - `apps/servidor/src/flex/etapas.test.ts`: con la idempotencia rota falla «marca una etapa … una sola vez».
  - `apps/panel/src/panel/flex/EtapasInternacionales.test.tsx`.
  - `apps/panel/src/sitio/Seguimiento.test.tsx`: sin `NOMBRES_ETAPAS` en el mapa falla la prueba de las etapas.
- **Qué NO tocar:** no cambiar los cinco nombres ni la forma de la clave de la foto: la app del comprador los lee. Una etapa nunca cambia el estado del paquete (eso lo hacen la recepción del manifiesto y la ruta). La foto del producto nunca va al seguimiento público. No quitar el tope de 10.000 paquetes por llamada.
