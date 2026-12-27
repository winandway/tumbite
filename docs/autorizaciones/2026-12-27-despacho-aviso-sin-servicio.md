# Autorización para tocar Despacho: Comida cuenta como trabajo solo con carta (C-AVISO-SIN-SERVICIO)

Módulo: despacho
Tipo: normal
Autor: desarrollador (sesión fase-pedido-de-nuevo-se-sube-26dic)
Ordenó: Gerencia
Cita: «CONSTRUYE AHORA, solo servidor: que ese aviso salga cuando la persona no tiene ningún servicio que conectar ahí. […] no puede tapar la barra a quien sí tiene un servicio.» (Control de Gerencia, 27 dic 2026)
Commit: (los de la rama fase-aviso-sin-servicio-27dic que traen este papel)

## Qué se cambia

Tres archivos, todos los países, solo servidor. `apps/servidor/src/puedeTrabajar.ts`: Comida cuenta como trabajo solo si un comercio de su ciudad tiene carta. `apps/servidor/src/servicioSinOferta.ts`: esa pregunta queda en una sola pieza. `apps/servidor/src/rutas/servicios.ts`: al abrir un servicio, «ya había otro abierto» se contesta con la lista única. No se toca a quién le llega una oferta, ni el orden, ni el radio.

## Por qué

Decenas de conductores aprobados, casi todos de Venezuela, están en una ciudad con su servicio cerrado (conteo de Control, 27 dic). No tienen barra para conectarse y Driver les dice que deslicen. El aviso que dice la verdad ya existe y no salía.

## Riesgo y consecuencias

La ficha del equipo deja de decir «Puede trabajar» de quien solo tiene Comida en una ciudad con comercios sin carta. Es lo mismo que Driver ya hace desde el 25 de diciembre: no le dibuja esa tarjeta ni lo deja conectarse. El reparto de ofertas no lee esta regla, y el regalo de arranque tampoco cambia: mira para qué servicios es apta la persona, no si hay comercios. Para esa misma persona cambian también las listas de Verificaciones, los motivos de cuentas trabadas, el «Ya puedes recibir carreras», el WhatsApp de lo que le falta y lo que Camila contesta sola: todos dejan de darla por lista. Si una ciudad tenía abierto solo un servicio de tienda, abrir ahora Moto sí avisa a sus conductores.

## Cómo se vuelve atrás

Se revierte el commit y se publica. No hay tablas ni datos que deshacer: el aviso se calcula en cada consulta.

## Respuesta del dueño

Contesta: investigador, suplente del módulo despacho (27 dic 2026); el dueño es jefe-operaciones. Leído en el código del commit 5bf03426529; sin correr pruebas ni mirar producción. El módulo está en rojo según la tabla de dueños.

Qué gana: la ficha, las pestañas de Verificaciones y Driver usan la misma definición de «hay un comercio con carta». Sin la línea de puedeTrabajar.ts, a quien ve «aún no hay viajes en tu ciudad» la ficha le seguiría diciendo «Puede trabajar» y le podría salir «Ya puedes recibir carreras». Al abrir un servicio, «ya había otro abierto» se contesta con la misma lista que decide el aviso.

Qué puede romper: no toca a quién le llega una oferta, ni el orden, ni el radio: el reparto no lee puedeTrabajar.ts. El monto y las condiciones del regalo de arranque no cambian (usa los aptos, que siguen igual), y el canario de regalos tampoco. Sí cambia, para quien solo tiene Comida en una ciudad sin ninguna carta: (1) pasa de «Pueden trabajar» a «No pueden» y puede volver a las listas de pendientes; (2) no recibe «Ya puedes recibir carreras»; (3) sale de los motivos de cuentas trabadas que exigen poder trabajar y, si le faltan fotos del vehículo, puede entrar en ese motivo, con aviso al equipo y al Gerente; (4) Camila ya no le contesta sola «ya tienes un servicio habilitado» y el ticket queda abierto; (5) cambian el WhatsApp de lo que falta y las listas de equipo. Además, a quien queda en espera ya no se le intenta el regalo en el instante de abrir Driver; siguen la entrega al aprobar, al conectarse y la vuelta de cada hora. No veo importación circular nueva.

¿Puede esperar a la 1.0?: No, las tres piezas. servicioSinOferta.ts es la pregunta única que usa el aviso. rutas/servicios.ts debe ir con la lista nueva. La línea de puedeTrabajar.ts no hace falta para que salga el aviso, pero sin ella la ficha y los mensajes lo contradicen. Riesgo alto del módulo: después firma Gerencia o Richard en un cambio aparte.

## Después de la respuesta

`rutas/servicios.ts` pregunta ahora por «otro abierto» con `otroServicioAbreLaCiudad` (`ciudadSinAbrir.ts`), que descarta lo apagado en general o fuera de horario. No cambia nada más de este módulo.

Contesta de nuevo: investigador, suplente del módulo despacho, sobre 3ac2ec3634f: mantengo que no puede esperar; rutas/servicios.ts solo cambia cómo se pregunta por «otro abierto» y no toca ofertas, orden ni radio. Lo que puede salir mal es un «ya abrimos» repetido, por la regla que anoté en zonas-precios.
