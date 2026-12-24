# Autorización: camila · Ninguna respuesta de Camila niega una ciudad que la base da por abierta (commits 2f51d8fdb1, 7b355e2889 y a3dbd9540e)

Módulo: camila
Tipo: normal
Autor: desarrollador (rama fase-camila-ciudad-abierta-24dic)
Ordenó: Gerencia
Cita: «Lo dice el código, no el modelo: si la respuesta niega servicio en una ciudad que la base da por abierta (la de la cuenta o la que la persona nombra), no sale. Se cambia por la verdad, con la pieza de dondeFunciona.»
Commit: a3dbd9540e (solo la prueba del fallo de lectura; el código está en 7b355e2889, que corrige y reemplaza lo que hacía 2f51d8fdb1)

## Qué se cambia

Hay una pieza nueva (apps/servidor/src/camila/ciudadAbierta.ts) que lee las ciudades abiertas con la misma lista de siempre (dondeFunciona.ts, la de la web). Hace dos cosas. La principal: antes de llamar al modelo, en las respuestas viejas nuestras del hilo, la oración que niega una ciudad abierta viaja corregida; en la base no se borra ni se edita nada. Y detrás queda una red: si la respuesta que escribió el modelo, o una respuesta aprobada guardada, tiene una oración que niega una ciudad abierta, esa oración sale cambiada por «Divoox ya funciona en …» con los servicios de esa ciudad, en español, inglés o chino.

Nunca se cambia el mensaje entero, en ningún canal: solo esa oración. Si después queda una que solo esperaba esa apertura («te avisamos apenas abramos», «toca Avísame cuando llegue»), también se quita, salvo que traiga algo de la persona (un número, su cuenta, sus papeles, su saldo). Una oración niega solo si dice el lugar (una ciudad abierta, «tu ciudad», «allá», «aquí») y, pegado a él, que no está abierto, que Divoox no ha llegado o que no hay servicio de Divoox. Sin lugar no salta: «no hay viajes en tu historial», «no salen carreras porque tu cuenta está en revisión» y «no hay carreras cerca de ti» salen igual. «Servicio de grúa», o de cualquier otra cosa, tampoco es negar la ciudad. «Tu ciudad» es la de la cuenta o, si la cuenta no tiene, la que dijo la persona; si no hay ninguna, o la cuenta es de una zona que no está abierta, no se cambia nada. En cerebro.ts solo quedan las llamadas.

## Por qué

El 24 de diciembre a las 01:18 UTC, con Valencia abierta en la base y la instrucción nueva ya en producción, un conductor de allá escribió que no salían carreras y Camila le contestó que la ciudad «aún no está abierta». En su hilo había cinco respuestas viejas de ella que decían lo mismo, y le llegaban al modelo como propias. Quien recibe eso no se conecta.

## Riesgo y consecuencias

Ante la duda no salta, así que lo más probable es que se equivoque de menos: que salga una negación dicha de una forma que no reconoce, por ejemplo «aún no hay viajes en Valencia» o el nombre de la ciudad traducido al chino. Por eso lo principal es el historial corregido. Si se equivocara de más, se cambia una sola oración por una frase cierta y el resto del mensaje sale igual; lo que iba en esa misma oración se conserva si sigue a un «pero» o si trae un número, la cuenta, los papeles, el saldo o una emergencia, y lo demás de esa oración se pierde. No toca dinero, cuentas ni permisos, y no manda ningún dato nuevo al proveedor: sin el permiso de la app, la ciudad de la cuenta la usa solo el código. Las lecturas de más ocurren solo cuando un texto habla de abrir, llegar o dar servicio. Si cualquiera de las lecturas falla, la respuesta sale como la escribió el modelo y el error queda en el registro.

## Cómo se vuelve atrás

Se revierten los commits a3dbd9540e, 7b355e2889 y 2f51d8fdb1 y se publica por el tren. No hay cambios en la base. Al revertir, las respuestas viejas vuelven a llegar al modelo y puede repetirlas.

## Respuesta del dueño

Contesta:
Qué gana:
Qué puede romper:
¿Puede esperar a la 1.0?:
