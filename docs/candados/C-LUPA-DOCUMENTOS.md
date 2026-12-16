## C-LUPA-DOCUMENTOS y C-CALIDAD-DOCUMENTOS · El documento se lee entero (1 dic 2026, Richard con una póliza de seguro que no se podía leer) — todos los países

- **Lupa.** `FotoGrande`, en `KycPiezas.tsx`, es el visor único de Verificaciones y de las fichas. Abre el ORIGINAL: la misma dirección del archivo, sin achicar.
  - Un toque lo agranda ×2, otro ×4 y el tercero vuelve al tamaño normal.
  - Agrandado se mueve arrastrando. En el celular se pellizca; con el ratón, la rueda.
  - Los botones «−», la escala, «+», «Original» y «Cerrar» quedan siempre a la vista, también a 375.
  - `FotoConLupa` lleva la misma lupa a Soporte (las capturas y las imágenes de la conversación de los fallos) y a las fotos del vehículo de la ficha completa.
- **Calidad: lo que se encontró.**
  - El servidor guarda cada foto tal como llega, sin comprimir, y el panel abre ese original.
  - El problema estaba al tomarla. Driver en el navegador pedía la cámara sin medida, y el navegador da 640 × 480. Driver como app tomaba los documentos con calidad JPEG de 0,6 a 0,7.
  - Además, muchas fotos de la galería ya llegan achicadas por el propio celular o por WhatsApp.
- **Calidad: lo que se hizo.**
  - La cámara web pide hasta 3840 × 2160.
  - Driver toma los documentos con `CALIDAD_FOTO_DOCUMENTO` (0,9) en Verificación, Papeles y el alta de Pasajeros.
  - Driver Android y iPhone lo llevan en la próxima compilación.
- **Las fotos viejas.** Quedan como se subieron: la resolución que no llegó no se puede recuperar. La lupa sirve igual. Si una no se lee, «Pedir de nuevo» le pide una foto nueva al conductor.
- **Candado.** `lupaDocumentos.test.tsx`, con 7 pruebas, todas comprobadas en rojo sin el cambio.
