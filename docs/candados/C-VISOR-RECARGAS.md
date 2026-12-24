# C-VISOR-RECARGAS · Comprobantes dentro del panel en celular

La miniatura era visible pero al ampliarla se podía abrir una pestaña en blanco.
La API devuelve una imagen data: mediante FileReader. Recargas intentaba navegar a
esa dirección y Gerencia abría una ventana después de esperar la descarga.

CapturaRecarga muestra la imagen en un diálogo de la misma página. Conserva
verFotoAgente con su zona y api.verFoto en Gerencia. No cambiar la autorización,
no navegar al contenido de la imagen ni vincular el visor con la aprobación.

Comprobar con recargasPagoMovil.test.tsx. La prueba falló con el enlace anterior.
A 375 px, forzar una imagen dañada, reintentar y abrir la captura. Debe verse la
imagen completa con desplazamiento si es larga. Cerrar vuelve a la solicitud sin
otra pestaña ni petición de aprobación. En Gerencia la carga empieza al tocar.
Localizar el commit con git log --diff-filter=A -- apps/panel/src/CapturaRecarga.tsx.
