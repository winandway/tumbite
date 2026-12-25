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
Qué gana: con un estado en su propia base, el cupo del día, la fila de correos en espera y el reenvío de fallidos usan la cuenta del país, en la central. Con los estados apagados, el correo de Camila y los indispensables salen igual que antes.
Qué puede romper: un error aquí dejaría correos normales sin contar o sin aplazar al encender un estado. APROBADO en la segunda revisión (commit 454bc7abc3f, 16 pruebas en verde): los tres hallazgos de la primera quedaron corregidos. Para antes del corte: la prueba del 429 solo cubre el correo normal, no el indispensable (correo.ts:484); y siguen las tres observaciones anotadas en el candado.
¿Puede esperar a la 1.0?: No. No es función nueva de Camila: es condición del primer corte que Richard mandó preparar. Mientras ningún estado se encienda no cambia nada en producción.
