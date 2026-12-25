# El cupo de correo se cuenta una sola vez para todo el país

Módulo: camila
Tipo: normal
Autor: sesión de arquitectura internacional (bases por estado)
Ordenó: Richard
Cita: «Sigue con los pendientes antes del primer corte»
Commit: ccee106eb3c

## Qué se cambia

Venezuela. Un solo archivo del módulo: `apps/servidor/src/correo.ts`, que Camila usa para mandar su correo. Cambian seis líneas: el cupo del día y la fila de correos en espera se leen y se escriben en la base central, en vez de la base de la petición. Hoy las dos son la misma base, así que en producción no cambia nada. No se toca ningún archivo de `apps/servidor/src/camila/`, ni lo que Camila dice, ni a quién le escribe. Candado C-CORREO-CUPO-NACIONAL, con dos pruebas vistas en rojo en `apps/servidor/src/correoCupo.test.ts`.

## Por qué

La cuenta de correo tiene un cupo de diez mil al día para toda la plataforma. Con un estado atendiendo desde su propia base, cada base habría llevado su propia cuenta: veintiséis cupos en lugar de uno, y los correos en espera de un estado se habrían quedado en una fila que el reloj de envío no mira. Estaba en la lista escrita de pendientes antes de mudar el primer estado.

## Riesgo y consecuencias

Si saliera mal, un correo normal podría no contarse o no aplazarse. Los correos indispensables (códigos, recuperar la cuenta) no pasan por este tramo. Con los estados apagados, como hoy, la base central y la de la petición son la misma: el comportamiento es idéntico al actual. No toca dinero.

## Cómo se vuelve atrás

Revertir el commit ccee106eb3c. Un minuto, sin migraciones ni datos que deshacer.

## Respuesta del dueño

Contesta:
Qué gana:
Qué puede romper:
¿Puede esperar a la 1.0?:
