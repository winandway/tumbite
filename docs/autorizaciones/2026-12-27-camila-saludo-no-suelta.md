# Autorización para tocar un módulo congelado

Módulo: camila
Tipo: normal
Autor: desarrollador (sesión de la arquitectura de Camila)
Ordenó: Richard (27 dic 2026, hacia las 21:20 UTC; pasada por Gerencia, que pidió esta parte hacia las 22:25 UTC)
Cita: «Autorizo», con su toque, a la pregunta: «¿Autorizas romper el congelamiento de camila para que retome a quien quedó sin respuesta cuando pasan las 12 horas, busque en las guías aunque antes no haya entendido, diga por dónde salió cada respuesta del equipo, deje contestar aunque lo último fuera un aviso automático, y no hable de moto a quien tiene carro o camión?»
Commit: ab1d74de1e2ac7bcfde0d412f8e7f56882f55797

## Qué se cambia

Si una persona preguntó mientras el equipo tenía su conversación y, pasadas las 12 horas, solo saluda, Camila le devuelve el saludo como hoy, y además su pregunta sigue pendiente: la contesta la vuelta de cada hora, o abre su caso.

Archivos: `camila/retomarTrasEquipo.ts` y `camila/identidad.ts`. Sin tablas ni columnas.

## Por qué

La respuesta al saludo daba por contestada la pregunta de antes, y la persona se quedaba esperando.

## Riesgo y consecuencias

Riesgo medio. Puede salirle a la persona el saludo y, dentro de la hora, la respuesta a lo que preguntó. Si repite su pregunta y Camila se la contesta, no se repite. No toca dinero ni permisos.

## Cómo se vuelve atrás

Revertir este cambio por el tren.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: quien preguntó con el equipo en la conversación y vuelve solo a saludar ya no pierde su pregunta: recibe el saludo y después la respuesta o su caso.
Qué puede romper: puede llegar una respuesta dentro de la hora a algo que la persona ya daba por cerrado. Depende de que la cortesía guardada sea idéntica al texto fijo: si un cambio le agrega algo, la pregunta volvería a soltarse.
¿Puede esperar a la 1.0?: No. Es la pregunta que hoy queda sin respuesta.

Nota del revisor (27 dic): aprobado. La cita cubre este cambio: es parte de retomar a quien quedó sin respuesta. Una precisión sobre «solo saluda»: vale también para «gracias», «ok» y la despedida. Segunda vuelta: el texto fijo ya se reconoce solo cuando es toda la respuesta. Queda para después, sin bloquear: el saludo o el agradecimiento en chino, que todavía sueltan la pregunta como antes. No visto en la nube ni en producción.
