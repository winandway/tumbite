# La página de seguimiento del paquete ya no dice «sin compartir tu número» (C-FLEX-NUMERO-VERAZ)

Módulo: web
Tipo: normal
Autor: sesión de tiendas y Flex comprador (Claude)
Ordenó: Gerencia
Cita: «4) haz lo mismo con Divoox, con el mismo arreglo. Avísame en una línea con las versiones subidas.» (Gerencia, 22 dic 2026). El auditor de tiendas dio NO APTO a Divoox 0.1.105 porque lo que lee el comprador del paquete promete que su número no se ve, y el conductor sí lo ve.
Commit: 31fc51db39

## Qué se cambia

En la web solo cambia una frase de la página pública de seguimiento de un paquete de Flex (`apps/panel/src/sitio/Seguimiento.tsx`), en español y en inglés. Antes: «… y mensajes y llamadas con él sin compartir tu número.» / «… and messages and calls with them without sharing your number.». Ahora: «… y mensajes y llamadas con él por la app.» / «… and messages and calls with them through the app.». No cambia el diseño, ni lo que la página pide al servidor, ni ninguna otra página. Fuera de la web, el mismo cambio corrige la pantalla del paquete en la app Divoox, la guía de Docs del paquete y su copia para Camila, y hace que el servidor le diga la verdad al comprador en la pantalla de la llamada.

## Por qué

Con la ruta en curso, Driver le muestra al conductor el teléfono de quien recibe el paquete, para la entrega. La política de privacidad ya lo dice desde C-FLEX-MODERACION. La página de seguimiento prometía lo contrario. Google Play pide no dar información engañosa sobre el manejo de datos, y el auditor de tiendas frenó por eso la app Divoox 0.1.105.

## Riesgo y consecuencias

Es una frase de texto. Lo peor que podría pasar es que el texto nuevo prometa algo falso, y no promete nada sobre números. La prueba `packages/movil/src/chatPaqueteModeracion.test.ts` (C-FLEX-NUMERO-VERAZ) no deja volver la frase vieja; se vio en ROJO antes del cambio. No toca dinero, datos ni direcciones. La ve cualquiera que abra el enlace de seguimiento de un paquete.

## Cómo se vuelve atrás

Revertir el commit 31fc51db39 por el tren (unos minutos). Ojo: eso devuelve la promesa falsa en la app, la web y Docs, y la app Divoox 0.1.106 no pasaría el auditor.
