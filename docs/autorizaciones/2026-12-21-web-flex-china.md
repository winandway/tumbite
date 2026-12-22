# Divoox Flex: guía pública «Enviar desde China» y letras de la marca servidas desde nuestro dominio (C-FLEX-MANIFIESTO, C-LETRAS-PROPIAS)

Módulo: web
Tipo: normal
Autor: sesión Flex China (Claude)
Ordenó: Richard
Cita: «si hay algo que no esté listo para crear ese perfil, de inmediato comienza a crearlo… para mañana tenemos que entregarle una cuenta a una empresa que se llama Somos China»
Commit: d2c97fd3b8

## Qué se cambia

En la web pública solo Docs y una prueba. Una guía nueva de Divoox Flex, «Enviar desde China (u otro país) y repartir en todo el país», en español y en inglés, con tres capturas reales del panel de la empresa por idioma (`apps/panel/src/sitio/docs/guias.ts`, medidas en `capturasMedidas.json`). En español los ejemplos son de Valencia; en inglés, de Novi, Michigan. Y la prueba `letrasPropias.test.ts`, que exige que las letras de la marca se sirvan desde nuestro dominio y no desde Google, que no abre en China.

## Por qué

La importadora trabaja desde China: la regla de Docs pide que toda función para terceros tenga su guía con capturas, y en China los servicios de Google están bloqueados, así que con las letras cargadas desde Google el panel se veía roto o tardaba en abrir.

## Riesgo y consecuencias

Una guía con capturas que no correspondan al idioma, o una captura que no cargue. Los candados de Docs pasan (medidas de cada captura, versión nítida subida al almacén de pruebas y de producción, textos públicos). La prueba de letras solo lee archivos. No toca dinero ni datos.

## Cómo se vuelve atrás

Revertir el commit por el tren (unos minutos); la guía desaparece de Docs.

## Respuesta del dueño

Contesta:
Qué gana:
Qué puede romper:
¿Puede esperar a la 1.0?:
