# Autorización para tocar Verificaciones: el aviso de ciudad sin servicio (C-AVISO-SIN-SERVICIO)

Módulo: verificaciones
Tipo: normal
Autor: desarrollador (sesión fase-pedido-de-nuevo-se-sube-26dic)
Ordenó: Gerencia
Cita: «CONSTRUYE AHORA, solo servidor: que ese aviso salga cuando la persona no tiene ningún servicio que conectar ahí. […] no puede tapar la barra a quien sí tiene un servicio.» (Control de Gerencia, 27 dic 2026)
Commit: (los de la rama fase-aviso-sin-servicio-27dic que traen este papel)

## Qué se cambia

`apps/servidor/src/queTeFalta.ts`, todos los países, solo servidor. La persona queda «en espera de su ciudad» cuando ahí no tiene nada que conectar. Antes, además, tenía que ser apta solo para Comida. «Hay comercios» pasa a exigir una carta cargada.

## Por qué

Decenas de conductores aprobados, casi todos de Venezuela, están en una ciudad con su servicio cerrado (conteo de Control, 27 dic). No tienen barra para conectarse y Driver les dice que deslicen. El aviso que dice la verdad ya existe y no salía.

## Riesgo y consecuencias

Quien pase a espera deja de ver los pasos de trabajar hoy (saldo, conectarse, servicio por encender) y conserva los de su registro. Su WhatsApp de papeles añade «para cuando abramos en tu ciudad». Al desaparecer el paso del saldo, abrir esa pantalla ya no dispara el regalo de arranque en esas ciudades; las otras vías del regalo siguen. Lo peor posible sería enseñar el aviso a quien sí puede trabajar. El revisor encontró un caso (ficha en la ciudad de fábrica y cuenta en otra) y quedó arreglado: el aviso lee la misma ciudad que las tarjetas. Las tarjetas salen de memorias cortas y el aviso no: justo al abrir o cerrar un servicio pueden verse los dos, o ninguno, hasta minuto y medio. Al Gerente de Zona, quien espera con papeles pendientes deja de salirle en el filtro «le falta», y la barra de activación da por hechos el saldo y el pago móvil; las dos cosas ya pasaban con quien esperaba su ciudad y ahora alcanzan a más gente. No aprueba, no rechaza y no escribe a nadie.

Corrección del 27 dic, tras el rojo del candado visual y la devolución del revisor. La versión firmada antes tenía dos fallos que este papel no decía. Uno: el equipo perdía la tarea «habilitarlo para su servicio» de quien pasa a espera. Dos: donde el vigilante de registros está encendido, a esa persona se le habría escrito «ya está aprobada, solo falta que te conectes», y el aviso del equipo se habría dado por resuelto. Ahora la barra (`activacion.ts`) conserva esa tarea, también con todo cerrado, y el vigilante (`rezagados.ts`) nunca escribe «conéctate» a quien espera su ciudad. La ficha y la lista la muestran, y la ficha añade «Su ciudad todavía no abre». De la lista salen, para quien espera, el saldo y «que se abran los servicios de su ciudad». Con todo cerrado, el vigilante deja de mandar a la campana un aviso de ciudad cerrada por cada conductor ya habilitado, y los que hubiera abiertos se dan por resueltos.

## Cómo se vuelve atrás

Se revierte el commit y se publica. No hay tablas ni datos que deshacer: el aviso se calcula en cada consulta.

## Respuesta del dueño

Contesta: revisor-calidad, dueño del módulo verificaciones (27 dic 2026), sobre el commit e989f19fbdd. Después de esta respuesta se arregló lo que dice de Camila y el Gerente.

Qué gana: el equipo conserva en la ficha, la lista y la campana la tarea de habilitar a quien espera su ciudad, también con todo cerrado, y el vigilante de registros ya no le pide que se conecte. Qué puede romper: el equipo deja de recibir el aviso de ciudad cerrada por cada conductor habilitado, la respuesta de Camila a un Gerente sobre quien espera dice que no se ve el motivo, y pasado el tope de 40 por vuelta el vigilante sigue como antes. ¿Puede esperar a la 1.0?: no, porque hoy conductores ya aprobados ven una pantalla que les pide conectarse sin tener cómo, y los pendientes anotados sí pueden esperar.

### Lo que contestó antes, sobre la primera versión

Contesta: revisor-calidad, dueño del módulo verificaciones (27 dic 2026). Revisado el commit 3ac2ec3634f, con pruebas sueltas en la Mac y sin mirar producción. La verificación en la nube está pendiente.

Qué gana: el conductor aprobado que no tiene nada que conectar en su ciudad deja de leer «Desliza» sin tener barra, y lee que su ciudad aún no abre. El aviso mira la misma ciudad que las tarjetas. Un comercio sin carta deja de contar como trabajo.

Qué puede romper: justo al abrir o cerrar un servicio, el aviso y la barra pueden coincidir, o faltar los dos, hasta minuto y medio. A quien pasa a espera se le quitan las faltas de saldo, pago móvil y conexión, y la barra de activación los da por hechos. El Gerente de Zona deja de ver en «le falta» a quien espera con papeles pendientes. Con servicios programados o apagados en general, el aviso de apertura puede llegar más de una vez. Una moto en una ciudad donde solo hay Carro sigue sin barra y sin aviso. No aprueba, no rechaza y no reparte.

¿Puede esperar a la 1.0?: No. Hoy es una pantalla que engaña a conductores ya aprobados; el cambio es solo de servidor y se revierte con los dos commits, sin tocar datos. Sí esperan los textos de Driver, la moto en ciudad de solo Carro y los avisos de apertura que faltan. No se abre ningún servicio desde aquí. Riesgo alto del módulo: después firma Gerencia o Richard en un cambio aparte.
