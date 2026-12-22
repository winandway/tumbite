# La web, las guías del paquete y la política ya no prometen que nadie ve el número (C-FLEX-NUMERO-VERAZ)

Módulo: web
Tipo: normal
Autor: sesión de tiendas y Flex comprador (Claude)
Ordenó: Gerencia
Cita: «4) haz lo mismo con Divoox, con el mismo arreglo. Avísame en una línea con las versiones subidas.» (Gerencia, 22 dic 2026). El auditor de tiendas dio NO APTO a Divoox 0.1.105 porque lo que lee el comprador del paquete promete que su número no se ve, y el conductor sí lo ve.
Commit: 764c85026c

## Qué se cambia

Tres cosas de la web, en español y en inglés, sin tocar el diseño ni lo que la web pide al servidor:

- La página pública de seguimiento de un paquete de Flex (`apps/panel/src/sitio/Seguimiento.tsx`). Antes: «… y mensajes y llamadas con él sin compartir tu número.». Ahora: «… y mensajes y llamadas con él por la app.» (commit 31fc51db39).
- Las guías de Docs del paquete (`apps/panel/src/sitio/docs/guias.ts`). En la del comprador, «sin compartir tu número» y «sin que ninguno vea el número del otro» pasan a «Le escribes o lo llamas por la app.» y «Puedes escribirle o llamarlo por la app, y él a ti.». En la del conductor de Flex, «sin que ninguno vea el número del otro» pasa a «el cliente no ve tu número», que sí es cierto. Las capturas de la guía del comprador se rehicieron (9394644a3e). La copia que lee Camila se regeneró (31fc51db39 y 764c85026c).
- La política de privacidad (`apps/panel/src/sitio/legales.ts`), en la lista «con quién compartimos», agrega: «En un paquete de Divoox Flex, el conductor ve además, mientras hace la ruta, el teléfono de quien recibe que nos dio la empresa que lo envía, para la entrega.» La sección del chat ya lo decía; ahora también lo dice la lista (764c85026c).

Fuera de la web, el mismo cambio corrige la pantalla del paquete en la app Divoox y hace que el servidor le diga la verdad al comprador en la pantalla de la llamada.

## Por qué

Con la ruta en curso, Driver le muestra al conductor el teléfono de quien recibe el paquete, para la entrega. La política de privacidad ya lo dice desde C-FLEX-MODERACION. La página de seguimiento prometía lo contrario. Google Play pide no dar información engañosa sobre el manejo de datos, y el auditor de tiendas frenó por eso la app Divoox 0.1.105.

## Riesgo y consecuencias

Es una frase de texto. Lo peor que podría pasar es que el texto nuevo prometa algo falso, y no promete nada sobre números. Las pruebas `packages/movil/src/chatPaqueteModeracion.test.ts` y `apps/panel/src/sitio/legales.test.tsx` (C-FLEX-NUMERO-VERAZ) no dejan volver las frases viejas y exigen la nueva de la política; se vieron en ROJO con los textos como estaban. No toca dinero, datos ni direcciones. La ve cualquiera que abra el enlace de seguimiento de un paquete.

## Cómo se vuelve atrás

Revertir los commits 31fc51db39, 9394644a3e y 764c85026c por el tren (unos minutos). Ojo: eso devuelve la promesa falsa en la app, la web y Docs, y la app Divoox 0.1.106 no pasaría el auditor.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: la página de seguimiento, las guías de Docs del paquete, la copia que lee Camila y la política de privacidad dicen lo mismo y es cierto. El conductor de Flex ve, mientras hace la ruta, el teléfono de quien recibe, y nada de lo revisado promete lo contrario.
Qué puede romper: solo textos en la web. La primera revisión la devolví porque las guías seguían diciendo «sin que ninguno vea el número del otro»; quedó corregido en los dos idiomas. Corrí las pruebas del comprador, del chat del paquete, del sitio público y de Camila (1012 en verde). Comprobé que los textos anteriores traían las frases que el candado ahora prohíbe y no traían la frase nueva de la política. El servidor sigue sin mandar ningún número.
¿Puede esperar a la 1.0?: no. El chat y la llamada del paquete ya están en vivo y el auditor de tiendas dio NO APTO a Divoox 0.1.105 por esta promesa.
