# Autorización: camila · Ninguna respuesta de Camila niega una ciudad que la base da por abierta (commit 2f51d8fdb1)

Módulo: camila
Tipo: normal
Autor: desarrollador (rama fase-camila-ciudad-abierta-24dic)
Ordenó: Gerencia
Cita: «Lo dice el código, no el modelo: si la respuesta niega servicio en una ciudad que la base da por abierta (la de la cuenta o la que la persona nombra), no sale. Se cambia por la verdad, con la pieza de dondeFunciona.»
Commit: 2f51d8fdb1

## Qué se cambia

Hay una pieza nueva (apps/servidor/src/camila/ciudadAbierta.ts) que lee las ciudades abiertas con la misma lista de siempre (dondeFunciona.ts, la de la web). Hace dos cosas. Antes de salir, mira cada respuesta que escribió el modelo y cada respuesta aprobada guardada: si niega una ciudad abierta, en su lugar sale «Divoox ya funciona en …» con los servicios de esa ciudad, en español, inglés o chino. Por chat se cambia el mensaje entero; en un correo o en un reporte de fallo, solo esa frase. Y antes de llamar al modelo, las respuestas viejas nuestras del hilo que niegan una ciudad abierta viajan con esa frase corregida. En la base no se borra ni se edita nada. No se cambian, y salen tal cual, una ciudad que de verdad no está abierta, un servicio que ahí está cerrado, otra cosa que no es la ciudad y lo condicional («si todavía no llegamos…»). En cerebro.ts solo quedan las llamadas.

## Por qué

El 24 de diciembre a las 01:18 UTC, con Valencia abierta en la base y la instrucción nueva ya en producción, un conductor de allá escribió que no salían carreras y Camila le contestó que la ciudad «aún no está abierta». En su hilo había cinco respuestas viejas de ella que decían lo mismo, y le llegaban al modelo como propias. Quien recibe eso no se conecta.

## Riesgo y consecuencias

Si el guardián se equivoca de más, una respuesta por chat se cambia por la frase con los servicios de la ciudad: es cierta, pero se pierde lo demás que decía ese mensaje. Si se equivoca de menos, sale una negación con una forma de decirlo que no conoce. No toca dinero, cuentas ni permisos, y no manda ningún dato nuevo al proveedor: sin el permiso de la app, la ciudad de la cuenta la usa solo el código. Las lecturas de más ocurren solo cuando un texto tiene forma de negar. Si la lectura falla, la respuesta sale como hoy y el fallo queda en el registro.

## Cómo se vuelve atrás

Se revierte el commit 2f51d8fdb1 y se publica por el tren. No hay cambios en la base. Al revertir, las respuestas viejas vuelven a llegar al modelo y puede repetirlas.

## Respuesta del dueño

Contesta:
Qué gana:
Qué puede romper:
¿Puede esperar a la 1.0?:
