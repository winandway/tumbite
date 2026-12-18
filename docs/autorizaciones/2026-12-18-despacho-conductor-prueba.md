# Autorización: despacho · conductor de prueba en zona de prueba

Módulo: despacho
Tipo: normal
Autor: sesión «Driver iPhone / mínimo por plataforma», rama fase-tren-conductor-prueba-zona-prueba
Ordenó: Gerencia (por orden de Richard, 18 dic 2026)
Cita: «es una herramienta del equipo para pasar la revisión de Apple… solo para cuentas ya marcadas como de prueba; a una cuenta real le responde 403… una cuenta de prueba en una zona de prueba nunca recibe ni ve viajes reales»
Commit:

## Qué se cambia

Tres piezas, todas solo en el servidor (candado C-CONDUCTOR-PRUEBA-ZONA-PRUEBA):

1. `PUT /admin/conductores/:id/ciudad` y `GET /admin/conductores/:id/ciudades-destino` (rutas/conductorPapeles.ts): en producción, el equipo puede pasar a una zona interna de pruebas («Novi (pruebas)») SOLO a una cuenta ya marcada como de prueba (`usuarios.es_prueba = 1`). A una cuenta real le responde 403 (antes 404) y la zona no se le ofrece. El cambio queda en la auditoría con quién lo hizo (la que ya existía, `conductor.ciudad`).
2. Reparto de viajes (operaciones.ts, `candidatosParaOperacion`): una condición más en la consulta: un conductor de prueba en zona de prueba solo es candidato de un viaje cuyo cliente también es de prueba.
3. Reparto de comida (rutas/operacion.ts): el mismo filtro (`quitarPruebaConReales`, pieza nueva en pruebaSinReales.ts) sobre los repartidores candidatos de un pedido.
4. Cierre de las dos brechas que señaló el dueño de despacho: el viaje directo con código (rutas/viajeDirecto.ts) y la oferta exclusiva al conductor de confianza (operaciones.ts) usan la misma regla (`sqlPruebaSinRealesDeCliente`). Con esto se cumple su condición de anotar la brecha: ya no hay brecha.

## Por qué

Apple pide (mensaje del 31 oct y dictamen del auditor de tiendas del 18 dic) un video en iPhone físico de un conductor que trabaja, en la zona de pruebas de Novi. Hoy no hay forma por el camino normal: el registro nunca asigna una zona «(pruebas)», el panel las esconde y rechaza en producción, y ningún conductor de Novi tiene carro aprobado. Sin esto, la cuenta de revisión no puede enseñar el flujo y Driver no sale en la App Store. La cuenta de revisión de Apple NO se toca (no se aprueba ni se mueve).

## Riesgo y consecuencias

Toca el reparto, que es de alto riesgo, pero el filtro solo aplica a cuentas marcadas de prueba EN una zona de pruebas: ningún conductor real (hoy ninguno está en una zona «(pruebas)») cambia de comportamiento. Si la condición estuviera mal escrita, el peor caso es que una cuenta de prueba no reciba un viaje de prueba, o que la consulta de candidatos falle (un viaje sin ofrecer): por eso la prueba cubre el reparto de punta a punta (conductor real y zona real siguen recibiendo igual). La zona de pruebas se reconoce por su nombre, igual que ya hacen el registro y el panel. Nada de dinero ni de tablas nuevas.

## Cómo se vuelve atrás

Revertir el commit y publicar por el tren (unos minutos). Para cerrar la puerta sin publicar: quitar la marca de prueba a la cuenta o sacarla de la zona de pruebas desde el panel.

## Respuesta del dueño

<!-- La escribe el dueño del módulo (jefe-operaciones) o su suplente, nunca el autor. Pendiente. -->

Contesta: jefe-operaciones (dueño del módulo despacho). Sin objeción, con dos condiciones escritas abajo.
Qué gana: Apple pide un video en iPhone físico de un conductor que trabaja, y hoy no hay camino normal para tenerlo; sin él Driver no sale en la App Store. Revisé el diff y no se afloja ninguna regla de reparto para conductores reales: el filtro nuevo solo actúa sobre una cuenta con es_prueba = 1 que además esté en una zona cuyo nombre diga «(pruebas)» o «(test)». La puerta del panel (conductorPapeles.ts) abre la zona de pruebas, en producción, únicamente si usuarios.es_prueba vale 1; a una cuenta real le responde 403 y la lista de ciudades no se la ofrece. El cambio queda en la auditoría que ya existía.
Qué puede romper: Comprobé en el código tres cosas. Uno, la consulta de candidatos (operaciones.ts) lleva ahora trece parámetros enlazados y trece signos de interrogación; el nuevo es el último en el texto y el último en la lista, así que el orden no se corre. Dos, un es_prueba en NULL o en 0, una zona sin nombre o un conductor sin zona hacen que el NOT EXISTS dé verdadero y el conductor siga siendo candidato: un conductor real nunca queda sin viajes por esta condición. Tres, el filtro de comida (operacion.ts) devuelve la lista intacta si no hay candidatos, si el cliente es de prueba o si ningún candidato es de prueba en zona de prueba. El riesgo que queda es un error de SQL en la consulta de candidatos, que dejaría a todo el reparto de viajes sin ofrecer: por eso la primera condición es que la rama pase la verificación completa de la nube y el tren antes de main, no solo la prueba nueva. Dos caminos que el cambio no cubre, menores: el viaje directo con código (viajeDirecto.ts, buscarConductorDirecto) y la oferta exclusiva al conductor preferido (turnoExclusivo en operaciones.ts) buscan al conductor sin pasar por el filtro nuevo. Un pasajero real en la zona «Novi (pruebas)» que tenga el código privado del conductor de prueba, o que lo tenga como conductor de confianza, podría pedirle un viaje; el candado ya lo reconoce para el directo. Es improbable y de impacto mínimo (un viaje a un conductor del equipo), pero la segunda condición es que se anote como brecha en el candado, con el caso del conductor preferido, y se cierre en una próxima vuelta con la misma pieza SQL_PRUEBA_SIN_REALES. No corrí las pruebas en esta Mac; me apoyo en el código y en que las pruebas corren en la nube.
¿Puede esperar a la 1.0?: En teoría sí, porque Driver iPhone no se envía hasta que Apple decida sobre Divoox y no hay urgencia de horas. En la práctica no conviene: el video es el requisito que falta para que Driver pueda enviarse, el riesgo está acotado a cuentas marcadas de prueba, y se revierte en minutos. Autorizo que entre ahora, siempre que se cumplan las dos condiciones de arriba (verificación completa verde y brecha anotada en el candado). Si la verificación sale roja por esta causa, el cambio sale del tren y espera a la 1.0.
Firma: jefe-operaciones, dueño del módulo despacho, 18 dic 2026.
