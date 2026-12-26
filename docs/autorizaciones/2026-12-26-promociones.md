# Autorización para tocar promociones: el robot entrega el regalo de arranque pendiente (C-REGALO-LO-ENTREGA-EL-ROBOT)

Módulo: promociones
Tipo: normal
Autor: desarrollador (sesión fase-credito-avisos, rama fase-regalo-lo-entrega-el-robot)
Ordenó: Richard
Cita: «los conductores que crearon su cuenta por primera vez y su cuenta esté trancada, la regla es que se destrabe y si es porque tiene que meter el saldo, que se le ponga saldo» (26 dic 2026, en el chat de control de Gerencia; Gerencia lo pasó a esta sesión con la orden de entregarlo por el camino normal del regalo, con su misma regla, monto y topes, una sola vez, y nunca por una carga manual)
Commit: (el de la rama fase-regalo-lo-entrega-el-robot que trae este papel)

## Qué se cambia

Aplica a todos los países. En `apps/servidor/src/canarioRegalos.ts`, el robot de cada hora que miraba a los conductores aprobados con el regalo de arranque pendiente (`canarioBonoPendiente`) ahora, antes de dejar el aviso, se lo entrega llamando a la pieza de siempre, `darRegaloConductorNuevo`, sin la opción de carga a mano. Además mira a quien es apto en algún servicio aunque no haya encendido ninguno. No cambia la regla del regalo, su monto, el presupuesto ni el tope del día de cada ciudad, y sigue siendo una vez en la vida. Donde la zona tiene un cupo de campaña encendido y con lugar, esa pieza entrega primero el regalo de la campaña (y, antes, el regalo para todas las cuentas si estuviera encendido), con el monto y el cupo de la campaña (no el tope del día de la ciudad), igual que cuando se entrega al aprobar o al conectarse. La lista del robot ahora va en orden fijo y por bloques de 60 que rotan cada hora, para que nadie quede fuera cuando hay más de 60 cuentas nuevas sin regalo.

## Por qué

Lectura de producción del 25 dic 2026 (solo lectura): de 745 conductores aprobados, 102 nunca tuvieron saldo; nueve de ellos ya pueden trabajar. A tres les toca el regalo por la regla y no les llegó (Caracas, Valencia y Bejuma): el regalo solo se entrega al aprobar un servicio o al conectarse, y ellos no se han conectado. Al de Caracas el robot lo avisó ocho veces y nadie se lo dio. De los catorce avisados en diciembre, diez lo recibieron con días de retraso.

## Riesgo y consecuencias

Se entrega dinero de regalo sin que una persona lo mire, pero es el mismo dinero que la regla ya le debía a ese conductor y por la misma pieza que lo entrega al aprobar. Hoy son tres conductores a 1 dólar: 3 dólares. De aquí en adelante, como mucho diez entregas por hora (el turno del robot), siempre dentro del presupuesto y del tope del día de cada ciudad (300 dólares por día y ciudad hoy). El robot solo mira cuentas con la identidad aprobada y enviada en los últimos 30 días.

El cambio adelanta la entrega a quien nunca se conectó: un conductor que se registra, queda apto y no vuelve recibe igual su dólar (antes lo recibía solo si se conectaba). Ese saldo vence a los 30 días si no se usa (C-REGALO-CONDUCTOR-TOPE-VENCE) y nunca se retira. No alcanza a quien quedó fuera de la regla: cuentas anteriores al encendido de su ciudad y quien ya cobró y usó el regalo como cliente.

## Cómo se vuelve atrás

Revertir el commit y publicar por el tren: el robot vuelve a solo avisar. Lo ya entregado se queda (es el regalo que le tocaba). Para frenarlo al instante sin publicar: apagar el regalo de la ciudad en «Saldo de conductores» o poner su tope del día en cero.

## Respuesta del dueño

Contesta: tesorero
Qué gana: El conductor nuevo que ya puede trabajar recibe su regalo de arranque sin esperar a conectarse. Se cumple la orden de Richard sin cargas a mano.
Qué puede romper: No encontré forma de pagar dos veces ni de saltar las reglas, el presupuesto o el tope del día en el regalo de la ciudad. Si la zona tiene cupo de campaña con lugar, el robot entrega primero ese regalo, con su propio monto y sin el tope del día, igual que al aprobar o al conectarse. El robot solo entrega diez por hora como mucho; con un dólar por regalo son diez dólares por hora y 240 por día, y con el máximo del código para dólares (diez por regalo) serían 100 por hora y 2.400 por día, siempre recortado por el presupuesto y el tope de cada ciudad.
¿Puede esperar a la 1.0?: No, porque hoy hay conductores aptos sin el regalo que la regla ya les debe y Richard ordenó destrabarlos.
Decisión del tesorero: Sí, entra. No bloqueo. Pido corregir el papel para que diga que, con cupo de campaña, el monto y los topes son los de la campaña. El orden de la lista del robot queda como arreglo siguiente.

Nota del autor: las dos cosas que pidió el tesorero quedaron hechas en este mismo cambio (el papel dice lo de la campaña y la lista del robot ya rota por bloques). También se cerró su hallazgo del aviso falso: si otro camino entregó el regalo en ese momento, el robot no avisa.
