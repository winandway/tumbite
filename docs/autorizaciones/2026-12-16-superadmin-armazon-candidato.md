# Autorización para tocar un módulo congelado

Módulo: superadmin-armazon
Tipo: normal
Autor: sesión de Verificaciones y candidatos (rama fase-candidato-gerente-capital)
Ordenó: Gerencia, por orden de Richard
Cita: «Escribirle: … las respuestas vuelven al hilo de la ficha y suena la campana»
Commit: ae9cf5244d

## Qué se cambia

La campana del superadmin (`apps/panel/src/panel/armazon/avisosCampana.ts`) suma un aviso nuevo: «Un candidato a Gerente de Zona respondió», con el enlace a la ficha de ese candidato. Se apaga solo cuando el equipo le responde.

## Por qué

Richard aprobó que el equipo converse con cada candidato desde su ficha. Sin el aviso, una respuesta del candidato quedaba guardada sin que nadie se enterara.

## Riesgo y consecuencias

Si el texto o el enlace fallaran, el aviso saldría sin texto o abriría la lista de candidatos en vez de la ficha. No toca dinero ni otros avisos de la campana; solo lo ven quienes tienen alcance total.

## Cómo se vuelve atrás

Se revierte el commit de la rama (unos minutos más la publicación por Trenes).
