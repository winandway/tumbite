# Web pública de Divoox · Accesos de cabecera

Módulo: web
Tipo: normal
Autor: sesión SEO Actualización de Web, rama fase-tren-accesos-cabecera-24dic
Ordenó: Richard
Cita: «arriba tienen que estar los dos botones como estaban antes»
Commit: 3910248e5f21a5dc7df24b5ae4d6400e3d399c89

## Qué se cambia

En la cabecera pública, Panel y Descargas vuelven a estar visibles sin abrir el menú. En pantallas pequeñas el botón de descarga conserva su nombre accesible y muestra el símbolo de Google Play. El componente de Google Play usa cuatro colores también en el pie y las descargas. Se mantienen los enlaces del idioma, el selector y el menú.

## Por qué

La cabecera ocultaba Panel hasta 600 px y Descargas hasta 760 px. El símbolo de Google Play aparecía en un solo color. El registro anterior muestra ambos accesos con ancho cero a 375 px.

## Riesgo y consecuencias

Los controles pueden superponerse en pantallas pequeñas o quedar inaccesibles por idioma. El cambio de marca compartida afecta otras zonas públicas de descarga. La aplicación iOS debe seguir ocultando el acceso a Google Play. No se modifican las sesiones, el panel privado, los pagos ni las bases.

## Cómo se vuelve atrás

Revertir solo 3910248e5f21a5dc7df24b5ae4d6400e3d399c89 a través de Trenes. Verificar en las dos portadas la cabecera y los destinos del menú. La reversión devolvería los accesos al menú en pantallas pequeñas.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: los visitantes encuentran el panel y las descargas sin abrir el menú y reconocen Google Play en ambos idiomas.
Qué puede romper: la cabecera puede desbordarse, ocultar el idioma o exponer Google Play dentro de la aplicación iOS.
¿Puede esperar a la 1.0?: No. Es una regresión observable de dos accesos existentes en la entrada pública y Richard pidió restaurarlos.

## Revisión independiente

APROBADO por revisor-calidad para 3910248e5f21a5dc7df24b5ae4d6400e3d399c89. Revisé el cambio respecto a 904450663e6. Repetí las comprobaciones en Chrome local en quince anchos de 320 a 1440 px y dos idiomas, sin fallos de visibilidad, superposición, destinos ni color. Verifiqué el nombre accesible del botón de descarga y simulé la clase de la aplicación iOS en las portadas y páginas de descarga. Google Play se oculta y Panel permanece visible. Revisé las capturas y los registros locales de enlaces y pruebas. No se verificaron sesiones reales ni un dispositivo iOS físico. La comprobación pública corresponde al tren.
