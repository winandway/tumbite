# Autorización para tocar Zonas: qué abre una ciudad para los conductores (C-AVISO-SIN-SERVICIO)

Módulo: zonas-precios
Tipo: normal
Autor: desarrollador (sesión fase-pedido-de-nuevo-se-sube-26dic)
Ordenó: Gerencia
Cita: «CONSTRUYE AHORA, solo servidor: que ese aviso salga cuando la persona no tiene ningún servicio que conectar ahí. […] no puede tapar la barra a quien sí tiene un servicio.» (Control de Gerencia, 27 dic 2026)
Commit: (los de la rama fase-aviso-sin-servicio-27dic que traen este papel)

## Qué se cambia

`apps/servidor/src/ciudadSinAbrir.ts`, todos los países, solo servidor. Una sola lista de los servicios que abren una ciudad (envíos, moto, carro, carga, motocarga y motocarro) y una regla que decide si la persona tiene algo que conectar. Camiones y Ambulancia cuentan solo para quien tiene ese vehículo.

## Por qué

Decenas de conductores aprobados, casi todos de Venezuela, están en una ciudad con su servicio cerrado (conteo de Control, 27 dic). No tienen barra para conectarse y Driver les dice que deslicen. El aviso que dice la verdad ya existe y no salía.

## Riesgo y consecuencias

El aviso «ya abrimos en tu ciudad» que manda Camila sale con esos seis servicios. Antes salía con cualquiera que no fuera Comida, Ambulancia ni Camiones: abrir Mercado o Agua ya no avisa a los conductores, porque no les da nada que conectar. Al abrir un servicio, otro que esté apagado en general o fuera de su horario ya no cuenta como abierto: antes, en ese caso, no se avisaba a nadie. A cambio, el «ya abrimos» puede repetirse si se abre un segundo servicio mientras el primero está programado, vencido o apagado en general. No cambia precios, zonas ni direcciones, y no abre ningún servicio.

## Cómo se vuelve atrás

Se revierte el commit y se publica. No hay tablas ni datos que deshacer: el aviso se calcula en cada consulta.

## Respuesta del dueño

Contesta: investigador, dueño del módulo zonas-precios (27 dic 2026). Leído en el código del commit 5bf03426529; sin correr pruebas ni mirar producción. El color del módulo (amarillo) es el de la tabla de dueños; no lo volví a medir.

Qué gana: hay una sola lista de lo que abre una ciudad para un conductor (envíos, moto, carro, carga, motocarga y motocarro), igual a la barra de Driver sin Comida. Comida cuenta solo con un comercio con carta; Camiones y Ambulancia, solo para quien tiene ese vehículo. Quien no tiene nada que conectar deja de ver una invitación a conectarse que no puede cumplir y ve que su ciudad aún no abre. Abrir un servicio que no le da trabajo a ningún conductor ya no dispara el «abrimos en tu ciudad».

Qué puede romper: avisarSiAbreLaCiudad deja de avisar al abrir mercado, farmacia, licores, agua, «más» o cualquier otro fuera de los seis. Empieza a avisar al abrir uno de los seis donde lo único abierto era una de esas tiendas. En producción el efecto de esto debería ser casi nulo, porque el código no declara las tiendas como atendidas ahí (inferido del código, no comprobado en la base). Comida, Ambulancia y Camiones siguen sin disparar este aviso, como antes; Comida tiene el suyo cuando abre el primer comercio con carta. No cambia precios, zonas ni direcciones, y no abre servicios. Riesgo que queda: el aviso mira la ciudad de la ficha del conductor y las tarjetas miran su ciudad real; si difieren, podrían salir el aviso y la barra juntos. Siguen como antes: el aviso de apertura llega a todos los conductores de la ciudad, les sirva o no su vehículo, y sale aunque el servicio quede programado para más tarde.

¿Puede esperar a la 1.0?: No. Hoy a un conductor aprobado se le pide deslizar una barra que no existe y nadie le dice que su ciudad no ha abierto. El cambio es solo de servidor, no toca datos y se revierte con el commit. Riesgo alto del módulo: después firma Gerencia o Richard en un cambio aparte.

## Después de la respuesta

El riesgo que el dueño dejó anotado (aviso y tarjetas mirando ciudades distintas) quedó arreglado en el commit siguiente de esta rama, con su prueba en los dos sentidos. En ese mismo commit entraron otras dos cosas de este módulo: `otroServicioAbreLaCiudad` no cuenta como abierto lo apagado en general ni lo que está fuera de horario, y el revisor de una tienda no cuenta como cuenta de prueba. Consecuencia que vio el revisor: con dos servicios programados a futuro, o apagados en general, el «ya abrimos» puede llegar una vez por cada uno.

Contesta de nuevo: investigador, dueño del módulo zonas-precios, sobre 3ac2ec3634f: mantengo que no puede esperar; el aviso y las tarjetas ya miran la misma ciudad. Anoto un riesgo nuevo, que no frena el cambio: el «ya abrimos» puede repetirse al abrir un segundo servicio si el primero está programado a futuro, vencido o apagado en general.
