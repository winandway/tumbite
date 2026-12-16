## C-CSP-VISTA-PREVIA · La vista previa del comprobante se ve y el mapa web de Google tiene paso (14 nov 2026) — todos los países

- **Qué se rompió:** en el panel de Flex, «Pago local», la vista previa de la foto del comprobante salía rota: la política de seguridad no admitía imágenes `blob:`.
- **Arreglo:** `apps/servidor/src/seguridad.ts` agrega `blob:` SOLO a `img-src`, y deja permitidos `https://maps.googleapis.com` y `https://maps.gstatic.com` en `script-src` y `connect-src` (el pendiente anotado en C-MAPA-GOOGLE-WEB para cuando exista la llave del mapa web).
- **Prueba:** `apps/servidor/src/seguridad.test.ts` (blob en imágenes y en ninguna otra directiva; Maps en script y connect).
