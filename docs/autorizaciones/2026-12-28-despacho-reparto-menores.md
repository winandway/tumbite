# Autorización: despacho · menores del reparto sin esperas

Módulo: despacho
Tipo: normal
Autor: sesión «Documentos pedidos y reparto», rama fase-reparto-menores-28dic
Ordenó: Gerencia (28 dic 2026)
Cita: «Menores: en un paquete corto DETRÁS de este, sin mover el producto aprobado: las dos pruebas que faltan, las doce lejanas que tapan una racha, la etiqueta de «oferta_anterior» y Pago Móvil que cuenta a quien pide» y «Empieza el paquete corto de los cuatro menores en rama aparte, sin prisa y sin tocar este producto»
Commit: b771129d4ccd6e61d722108536d6e4b5e41e26cb

## Qué se cambia

Servidor, todos los países (candados C-REPARTO-SIN-ESPERAS y C-REPARTO-SIN-QUIEN-PIDE). Sin tablas nuevas y sin dinero.

1. La racha de ofertas sin respuesta ya no queda tapada cuando hay más de doce ofertas lejanas entre las últimas leídas: solo en ese caso se lee más (hasta las ofertas de un día) y se corta apenas aparece una respondida.
2. Pago Móvil (Venezuela): la consulta de «hay un conductor que lo recibe» acepta a quien pide y no la cuenta.
3. Dos pruebas que faltaban, sin cambio de producto: la tarea del reloj deja encargada la pasada al vencer, y a quien no falló no se le manda al final de la fila.
4. Cuando había candidatos y todos se descartaron, el rastro del viaje guarda además qué pasaba con los demás conductores conectados del radio (Gerencia, por el caso de Guayana del 28 dic).

## Por qué

El revisor de calidad dejó los puntos 1 a 3 como menores al aprobar el reparto sin esperas (el 4 lo ordenó Gerencia por el caso de Guayana, donde el rastro no explicaba por qué dos conductores cercanos no eran candidatos): una racha de verdad podía no verse, y dos piezas que funcionan no tenían prueba que las cuidara.

## Riesgo y consecuencias

La racha la mira el reloj al vencer ofertas y la lista de cuentas trabadas. La cuenta de los cercanos son, como mucho, dos lecturas por minuto y viaje en cada servidor, solo en viajes sin oferta. La lectura extra de la racha solo ocurre con más de doce lejanas entre las últimas; en el caso normal la consulta es la misma de antes. Con el radio abierto en el panel ese caso es más probable, y ahí puede desconectar a quien antes no desconectaba: es lo que el candado del 8 de diciembre quiere.

## Cómo se vuelve atrás

Revertir el commit y publicar por el tren (unos minutos). No hay datos que deshacer.

## Respuesta del dueño

Contesta: jefe de operaciones (dueño del módulo), 28 dic 2026
Qué gana: el conductor que no responde queda desconectado aunque tenga muchas ofertas lejanas en medio, y así no hace esperar a los pasajeros.
Qué puede romper: nada grave. Algún conductor que antes quedaba tapado ahora puede salir desconectado o en la lista de cuentas trabadas, y el seguimiento automático de esa lista le puede escribir: es la regla funcionando. La lectura extra solo ocurre en ese caso, una o dos lecturas más por conductor.
¿Puede esperar a la 1.0?: Sí, porque solo pasa con más de doce ofertas lejanas seguidas. Va porque lo ordenó Gerencia y remata algo ya empezado.

Sobre el punto 4 (contestó después, el mismo día):
Qué gana: en un caso como el de Guayana queda escrito qué pasaba con los demás conductores conectados cerca, no solo por qué se descartó al candidato.
Qué puede romper: nada en el reparto, porque si la cuenta falla el motivo se guarda igual. Suma lecturas, hasta dos por minuto en cada viaje sin oferta y servidor (sin medir), y el detalle es del momento en que cambia el motivo: puede quedar viejo o faltar.
¿Puede esperar a la 1.0?: Sí, porque no cambia quién recibe el viaje. Conviene que vaya ahora: lo ordenó Gerencia y sin ese dato el próximo caso real vuelve a quedar sin explicación.
