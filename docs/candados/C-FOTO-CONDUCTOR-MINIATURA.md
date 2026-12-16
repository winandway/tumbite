## C-FOTO-CONDUCTOR-MINIATURA · El pasajero ve solo una miniatura de la foto del conductor (14 nov 2026) — todos los países

- **Qué se rompió:** `GET /datos/viajes/:id/conductor/foto` servía la selfie ORIGINAL de la verificación (evidencia de identidad, pesada) y sin `nosniff`.
- **Cómo funciona:** un Worker no tiene con qué reducir fotos, así que al aprobar la verificación el panel (`SuperKyc.tsx` → `miniaturaWebp` de `SubirFoto.tsx`) reduce la selfie a WebP de 200 px y la sube a `POST /datos/admin/kyc/:id/miniatura` (solo WebP, lado ≤ 200 y ≤ 40 KB, solo con la verificación aprobada; guarda `kyc.selfie_miniatura`). La ruta del pasajero sirve SOLO esa miniatura, `image/webp`, `private, no-store` y `X-Content-Type-Options: nosniff`; sin miniatura, 404 y `conductor.foto` falso. Liberar la foto borra también la miniatura.
- **Prueba:** `rutas/carroVenezuela.test.ts` (sin miniatura 404 —antes servía la original—, JPEG grande 422, WebP 201, cabeceras).
- **No tocar:** nunca volver a servir `kyc.selfie` fuera del panel del equipo.
