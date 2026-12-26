# Autorización para tocar la billetera: solo las señales graves apagan el crédito del conductor (C-CREDITO-SOLO-GRAVES)

Módulo: billetera
Tipo: normal
Autor: desarrollador (sesión fase-credito-avisos, rama fase-credito-avisos)
Ordenó: Richard
Cita: «Acepto» (26 dic 2026, en el chat de control de Gerencia, a la propuesta del caso C-4: «que solo las alertas de fraude apaguen el crédito; los avisos de operación, no»). Gerencia lo pasó a esta sesión por escrito: «Richard autorizó que los avisos normales dejen de apagar el crédito; las señales graves siguen apagándolo. Si el módulo está congelado hasta la versión 1.0, esta autorización de Richard cubre este cambio»; con eso Richard autoriza romper el congelamiento de billetera solo para este cambio.
Commit: (el de la rama fase-credito-avisos que trae este papel)

## Qué se cambia

Aplica a todos los países. En `apps/servidor/src/creditoConductor.ts` (dependencia de la billetera), el límite de crédito de un conductor ya no queda en cero por cualquier fila de la tabla de alertas de los últimos 30 días: queda en cero solo si la alerta es una señal grave. La lista de qué es grave vive en una sola pieza nueva, `packages/compartido/src/senalesCredito.ts`, y sus frenos en SQL en `apps/servidor/src/senalesCredito.ts`.

Graves (siguen apagando el crédito 30 días): fraude con regalos y con saldo de regalo, fraude con invitados y con clientes propios, saldo promocional repetido por un Gerente, «el pasajero avisó que no iba en el vehículo» y «No se presentó» en un viaje que antes tuvo otro conductor. Avisos normales (quedan anotados, no tocan el crédito): el pasajero se bajó antes del destino, «Llegué» marcado lejos, inicio lejos de la recogida, paso guardado sin señal, cargo en revisión por «Llegué» lejos o sin prueba del punto, viaje cerrado como hecho por el equipo y el aviso del bono de bienvenida atascado.

No cambian los otros frenos: retiro por pago móvil pendiente, regalo en revisión, pausa por el corte de la flota, cuenta que nunca tuvo saldo y límite de la ciudad en cero. No cambia el límite (10 dólares de fábrica por ciudad) ni el orden de cobro.

Al publicar corre una sola vez una nota (`anotarDevolucionCredito`): deja en una fila de configuración a quién le volvió el crédito y quién sigue apagado y por qué. No escribe en el libro ni toca un saldo.

El panel muestra, en «Saldo de conductores» y en Pagos del Gerente de Zona, quién tiene el crédito apagado y por qué.

## Por qué

Lectura de producción del 25 dic 2026 (solo lectura): 116 conductores con el crédito en cero por esta regla, en doce ciudades (Ciudad Guayana 46, Valencia 32, El Vigía 23, Tucaní 6 y otras). Ninguno tenía una alerta de fraude. Lo tenían apagado por avisos de operación: pasajero que se bajó antes (70 conductores), «Llegué» lejos (48), inicio lejos (22), cargo en revisión (17), bono atascado (14, un fallo nuestro) y paso sin señal (8). Sin crédito no pueden tomar una carrera cuando el saldo no les alcanza para la comisión, y dejan de trabajar. La regla nació el 8 dic para el fraude con regalos; cada candado posterior que anotó un aviso de operación en la misma tabla apagó el crédito sin que nadie lo decidiera. Caso C-4 de Gerencia.

## Riesgo y consecuencias

Divoox vuelve a prestar la comisión a los conductores que solo tienen avisos de operación, de aquí en adelante y no solo a los de hoy. Peor caso con los de hoy, leído en producción el 25 dic 2026 (solo lectura): los 116 están en doce ciudades y todas tienen el límite de fábrica, 10 dólares por conductor; ninguno está en una flota (ahí el tope sería de 50 dólares por carro); 111 tuvieron saldo alguna vez y 4 tienen un retiro pendiente. Si los 107 que quedan usan todo su límite, son hasta 1.070 dólares de comisiones a crédito; si se cuentan los 116, 1.160. Una ciudad puede fijar otro límite en el panel (hasta 1.000 dólares por conductor): subirlo es una decisión aparte, no de este cambio.

El cobro no siempre es automático: la deuda se paga sola con las ganancias que el conductor reciba en la app, o cuando recarga. Un conductor que solo hace viajes en efectivo y no recarga puede quedarse debiendo hasta su límite; por eso al llegar al límite deja de recibir carreras. Es el riesgo que Richard ya aceptó el 8 dic para todos los conductores.

Si la lista dejara fuera una señal de fraude, un conductor tramposo podría quedar debiendo hasta su límite; por eso las señales de fraude con regalos, invitados y pasajero que no iba a bordo siguen en la lista, y el barrido del candado no deja publicar una alerta nueva sin clasificar. No se mueve dinero al publicar.

## Cómo se vuelve atrás

Revertir el commit y publicar por el tren (unos 40 minutos): vuelve la regla vieja y el crédito se apaga otra vez a quien tenga cualquier alerta. No hay datos que deshacer: el crédito se calcula, no se guarda; la nota de la devolución es una fila de configuración que no afecta nada. Para apagar el crédito de una ciudad al instante, sin publicar: límite en cero en «Saldo de conductores».

## Respuesta del dueño

Contesta: tesorero
Qué gana: Los conductores con solo avisos de operación vuelven a tomar carreras cuando el saldo no les alcanza. El fraude, el retiro pendiente, el regalo en revisión y la pausa de flota siguen frenando.
Qué puede romper: Divoox presta comisiones a más conductores, de aquí en adelante y no solo a los de hoy. Si los 116 usan el límite de 10 dólares, son hasta 1.160 dólares; en una flota el tope es de 50 dólares por conductor, y una ciudad puede tener otro límite. Con viajes en efectivo, la deuda puede no cobrarse sola si el conductor no gana en la app ni recarga.
¿Puede esperar a la 1.0?: No, porque hay conductores sin poder trabajar por avisos que no son fraude.
Decisión del tesorero: Sí al cambio, con dos condiciones antes de la firma. Primera: corregir el apartado de riesgo con el peor caso de 1.160 dólares, el tope de flota y que el cobro no siempre es automático. Segunda: contar en producción, solo leyendo, cuántos de los 116 están en una flota y qué límite tiene cada ciudad; si el peor caso sube, avisar a Richard antes de publicar.

Cumplimiento de las dos condiciones (lo anota el autor; los números son de la lectura de producción del 25 dic 2026): el apartado de riesgo quedó corregido arriba con el peor caso, el tope de flota y el cobro que no siempre es automático. De los 116, ninguno está en una flota y sus doce ciudades tienen el límite de 10 dólares: el peor caso no sube de 1.160 dólares.

Fuera de este cambio, anotado en `FILA.md` por indicación del tesorero: `alertaUnaVez` evita repetidos por tipo y texto sin mirar al conductor (dos conductores con la misma trampa el mismo día: el segundo no queda anotado), y en «viajes solo entre quien invita y su invitado» solo queda anotado el invitado.
