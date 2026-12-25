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

La cuenta de correo tiene un cupo de diez mil al día para toda la plataforma. Con un estado atendiendo desde su propia base, cada base habría llevado su propia cuenta del cupo: veintiséis cuentas en lugar de una, y cada estado habría creído que el día empezaba en cero. Estaba en la lista escrita de pendientes antes de mudar el primer estado. Tras la revisión del dueño se sumó el reenvío de correos fallidos (`correosPerdidos.ts`, fuera del módulo), que leía el cupo en la base del estado, y la prueba desde un estado del conteo y del corte del proveedor.

## Riesgo y consecuencias

Si saliera mal, un correo normal podría no contarse o no aplazarse. Los correos indispensables (códigos, recuperar la cuenta) no pasan por este tramo. Con los estados apagados, como hoy, la base central y la de la petición son la misma: el comportamiento es idéntico al actual. No toca dinero.

## Cómo se vuelve atrás

Revertir el commit ccee106eb3c. Un minuto, sin migraciones ni datos que deshacer.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: con un estado en su propia base, el cupo del día y la fila de correos en espera se leen y se escriben en la central, en vez de repartirse por base. Con los estados apagados, el correo de Camila y los indispensables salen igual que antes (leído en correo.ts; 77 pruebas en verde).
Qué puede romper: DEVUELTO, sin firma. (1) El reloj corre también en cada estado (celdas.ts:1159) y correosPerdidos.ts:174 sigue leyendo el cupo en la base del estado, que con este cambio queda siempre vacía: el freno del 50 % deja de valer allí. (2) Las pruebas no cubren contar el envío (correo.ts:518) ni el corte 429 (correo.ts:471): devolver cualquiera a la base de la petición no las pone en rojo. (3) «Por qué» dice que ningún reloj miraba la fila del estado, y no es así: el reloj de cada estado la miraba.
¿Puede esperar a la 1.0?: No. No es función nueva de Camila: es condición del primer corte que Richard mandó preparar, y sin él cada base llevaría su cuenta del cupo. Entra cuando se corrija lo de arriba; mientras ningún estado se encienda, no es urgente.
