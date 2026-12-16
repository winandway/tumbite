## C-CORREOS-DIVOOX: remitente y plantilla de los correos (27 oct 2026)

- **Qué pasaba:** los correos salían de no-reply@tumbite.com con pie «tumbite.com» y una plantilla
  pobre (Richard: «confunde a la gente»; «las plantillas son feitas»).
- **Arreglo:** Richard activó «Correos desde tu dominio» para divoox.com en YaDominios Cloud. En
  `correo.ts`, `DOMINIO_CORREO = 'divoox.com'` y `remitente(env, de)` decide por `SITIO_URL`: en
  divoox.com (producción) sale de divoox.com; en staging.tumbite.com sigue tumbite.com (divoox.com no
  está conectado al sitio de pruebas y el envío sería rechazado). Plantilla única `aHtml`: logo real
  (`/marca/divoox-logo-correo.png`, generado del SVG con sharp), botón con etiqueta según la página
  (`etiquetaBoton`) y la dirección completa debajo, detalle «Etiqueta: valor» en tabla, pie con
  soporte y Windoce LLC. Commit 4208dc6 (producción, verificador «despues» en verde; correo real de
  recuperación enviado con el canario `correo: ok`).
- **Pruebas:** `recuperar.test.ts` (pie sin tumbite.com, remitente por sitio, botones y tabla,
  sin HTML colado) y `tickets.test.ts`. Comprobadas en rojo.
- **No tocar:** `DOMINIO_CORREO_PRUEBAS` mientras divoox.com no esté conectado al sitio de pruebas.
- **Revisión a fondo (27 oct 2026, pedido de Richard):** se sacaron los 28 tipos de correo que manda
  el sistema (todos pasan por `aHtml`; ninguno trae HTML propio) y se dibujaron en
  `docs/capturas/correos/`. Arreglos: el enlace al final de una frase o en la línea de abajo también
  es botón; botones «Ver la conversación» y «Responder en el panel»; idioma de botones y pie por
  `correo.idioma` o, si no viene, por `pareceEspanol` (acentos y palabras típicas), no por tres
  palabras sueltas. Para volver a revisarlos: correr las pruebas del servidor con una variable que
  vuelque cada envío a archivos y dibujarlos (procedimiento en este mismo candado).
- **De paso, el recorrido de staging:** la bandeja de dinero pagina 50 casos (los más viejos primero)
  y el inicio del cliente no muestra todos los restaurantes; staging acumulaba casos y restaurantes
  de corridas anteriores. El recorrido consulta el caso por su clave, lo resuelve al final y pausa
  los restaurantes de corridas de hace más de 30 minutos (nunca los de la corrida en curso).
