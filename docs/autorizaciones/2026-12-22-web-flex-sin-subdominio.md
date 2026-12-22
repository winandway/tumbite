# Divoox Flex: la página pública vuelve a llevar al panel en divoox.com

Módulo: web
Tipo: normal
Autor: sesión Flex China (Claude)
Ordenó: Richard
Cita: «ese panel es importante que tenga como su software aparte, como en unas carpetas aparte, por cuestiones de seguridad, separarlo»
Commit: 550f329f63

## Qué se cambia

En la web pública solo se deshace lo del subdominio que entró el 21 dic con a3ef4aff22. Los tres botones de la página de Flex («Crear cuenta» dos veces y «Rastrear») vuelven a ser enlaces internos a /panel/business y a /track. La guía «Empieza con Divoox Flex» deja de decir que el panel está en flex.divoox.com, en español y en inglés. Los dos archivos quedan, en esas líneas, igual que antes del 21 dic.

## Por qué

Richard cambió la orden el 22 dic por Gerencia: el panel de empresas va como software aparte, en su propia carpeta y su propio sitio. El sitio de divoox.com ya no sirve flex.divoox.com. Si los botones siguieran llevando ahí, rebotarían a divoox.com. La importadora entra hoy por divoox.com/panel/business.

## Riesgo y consecuencias

Bajo: es volver al estado que ya estuvo en producción. Pasan las 579 pruebas de la carpeta del sitio, con los candados de textos públicos.

## Cómo se vuelve atrás

Revertir el commit por el tren, en unos minutos.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: Los tres botones de Flex y la guía «Empieza con Divoox Flex» dejan de apuntar a un subdominio que divoox.com ya no sirve. Así nadie rebota a la portada al tocar «Crear cuenta» o «Rastrear».
Qué puede romper: Casi nada. Comparé Flex.tsx y guias.ts entre antes de a3ef4aff22 y el commit 550f329f63: la diferencia es cero líneas en los dos y ninguna menciona flex.divoox.com. Corrí las pruebas de la carpeta del sitio: 97 archivos y 579 pruebas pasan.
¿Puede esperar a la 1.0?: No. Los botones ya están rotos en producción mientras el sitio no sirva ese subdominio, y la importadora entra hoy por divoox.com/panel/business.
