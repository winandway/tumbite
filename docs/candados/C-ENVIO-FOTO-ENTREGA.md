## C-ENVIO-FOTO-ENTREGA · Foto opcional al entregar un envío, además del PIN (14 nov 2026) — todos los países

- **Cómo funciona:** `POST /datos/conductor/operaciones/:id/foto-paquete?momento=entrega` (solo con el viaje `en_curso`; antes, 409) guarda `envios_persona.foto_entrega`, limpia y con su GPS aparte, como la de recogida. Quien envía ve `paquete.fotoEntrega`. Driver: «Agregar foto de la entrega» junto al PIN, por la pieza común `fotoConCamara` («Tomar foto» o «Subir desde archivos»). El PIN sigue siendo lo que cierra la entrega.
- **Prueba:** `rutas/envios.test.ts` (409 antes de salir, 201 a bordo, `fotoEntrega: true`).
- **Guía:** el texto para Docs está en `apps/panel/src/sitio/docs/borradores/viajesProgramadosYEnvios.ts` (lo publica con capturas el desarrollador de guías).
