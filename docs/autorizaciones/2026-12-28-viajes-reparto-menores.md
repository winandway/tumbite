# Autorización: viajes · Pago Móvil no cuenta a quien pide

Módulo: viajes
Tipo: normal
Autor: sesión «Documentos pedidos y reparto», rama fase-reparto-menores-28dic
Ordenó: Gerencia (28 dic 2026)
Cita: «Menores: en un paquete corto DETRÁS de este, sin mover el producto aprobado: las dos pruebas que faltan, las doce lejanas que tapan una racha, la etiqueta de «oferta_anterior» y Pago Móvil que cuenta a quien pide» y «Empieza el paquete corto de los cuatro menores en rama aparte, sin prisa y sin tocar este producto»
Commit: b771129d4ccd6e61d722108536d6e4b5e41e26cb

## Qué se cambia

Servidor, Venezuela (candado C-REPARTO-SIN-QUIEN-PIDE). Sin tablas nuevas y sin dinero.

Al cotizar y al pedir un viaje con Pago Móvil, quien pide no cuenta como la conductora que lo recibe, aunque también conduzca y tenga su Pago Móvil cargado. Si es la única, la opción sale apagada con su explicación y pedirlo se frena con el mensaje de siempre.

## Por qué

Su propio viaje nunca se le ofrece a ella (primer paquete del reparto). Sin este arreglo podía pedir con Pago Móvil un viaje que nadie más podía tomar.

## Riesgo y consecuencias

Solo cambia para la persona que pide y a la vez es conductora conectada con Pago Móvil. Para los demás pasajeros la respuesta es la misma. Una lectura por cotización, como antes.

## Cómo se vuelve atrás

Revertir el commit y publicar por el tren (unos minutos). No hay datos que deshacer.

## Respuesta del dueño

Contesta: jefe de operaciones (dueño del módulo), 28 dic 2026
Qué gana: a quien también conduce ya no se le ofrece Pago Móvil cuando la única persona que podría recibirlo es ella misma.
Qué puede romper: no encontré un caso en que se le apague a quien no debe. Solo descuenta la cuenta de quien pide, igual que el reparto.
¿Puede esperar a la 1.0?: Podría, porque es un caso raro. No conviene: hoy ese viaje se puede pedir y nadie puede tomarlo.
