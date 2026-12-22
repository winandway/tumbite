# Divoox Flex: guía pública «Publicar una ruta como bloque abierto» (C-FLEX-BLOQUES-ABIERTOS)

Módulo: web
Tipo: normal
Autor: sesión Flex China (Claude)
Ordenó: Richard
Cita: «lo que falta para terminar Divoox Flex, ¿lo puedes comenzar a hacer ahora?»
Commit: 7ef313a146

## Qué se cambia

En la web pública solo Docs. Una guía nueva de Divoox Flex, «Publicar una ruta como bloque abierto para los conductores Divoox», en español y en inglés, con dos capturas reales del panel de la empresa por idioma (`apps/panel/src/sitio/docs/guias.ts`, medidas en `capturasMedidas.json`). Los ejemplos no nombran ciudades (C-DOCS-SIN-DATOS-REALES) y dicen «Motodrivers» (C-MOTODRIVER).

## Por qué

La regla de Docs pide que toda función para terceros tenga su guía con capturas. Los bloques abiertos son lo que la importadora usa para repartir en los estados donde no tiene conductores propios.

## Riesgo y consecuencias

Una captura que no cargue o un texto que no coincida con la pantalla. Los candados de Docs pasan (medidas, textos públicos, sin datos reales). No toca dinero ni datos.

## Cómo se vuelve atrás

Revertir el commit por el tren (unos minutos); la guía desaparece de Docs.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: Un tercero (la importadora) tiene su guía en Docs, en español y en inglés, con capturas reales del panel en el idioma de cada guía, y el texto coincide con la pantalla (botones, horario de 1 h 30 min a 5 horas, 40 km / 25 mi, Mis rutas > Próximas > Bloques disponibles).
Qué puede romper: Nada de dinero ni de datos. Solo Docs públicos; las pruebas de la carpeta del sitio pasan (97 archivos, 578 pruebas) y las medidas de las cuatro capturas están en el archivo de medidas. Una guía mal hecha se revierte por el tren.
¿Puede esperar a la 1.0?: No. La regla de Docs exige guía con capturas para todo lo que ve un tercero, y la entrega a la importadora es por orden de Richard.
