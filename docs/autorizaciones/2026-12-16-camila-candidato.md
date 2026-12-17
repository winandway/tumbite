# Autorización para tocar un módulo congelado

Módulo: camila
Tipo: normal
Autor: sesión de Verificaciones y candidatos (rama fase-candidato-gerente-capital)
Ordenó: Gerencia, por orden de Richard
Cita: «Escribirle: la conversación vive en la ficha… las respuestas vuelven al hilo de la ficha y suena la campana. Va con todo lo demás, en tu rama»
Commit: ae9cf5244d

## Qué se cambia

La entrada de correo de Camila (`apps/servidor/src/camila/correoEntrante.ts`) mira primero si el correo va a la dirección de respuesta de un candidato a Gerente de Zona (`support+g<clave>@divoox.com`). Si la clave es buena, guarda la respuesta en la ficha del candidato y Camila no lo contesta. Todo lo demás sigue igual. Además, el texto de Docs que Camila lee (`docsPublicos.ts`) se regeneró con la guía nueva del Gerente de Zona.

## Por qué

Richard aprobó que el equipo le escriba a cada candidato desde su ficha por el correo de Divoox, y que la respuesta vuelva a la misma conversación. Sin este paso, la respuesta del candidato le llegaba a Camila como si fuera un cliente pidiendo soporte.

## Riesgo y consecuencias

Si la revisión de la clave fallara, una respuesta de candidato podría ir a Camila como antes; ningún cliente deja de ser atendido porque el desvío solo toca direcciones con «+g» y una clave que sale del secreto del servidor. No toca dinero.

## Cómo se vuelve atrás

Se revierte el commit de la rama (unos minutos más la publicación por Trenes). Las respuestas ya guardadas quedan en la ficha.
