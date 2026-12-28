# Autorización para tocar un módulo: recargas (avisos a Gerentes de Operaciones)

Módulo: recargas
Tipo: normal
Autor: desarrollador
Ordenó: Richard
Cita: «Sí, autorizo. Ese es algo importante.»
Commit: e8641ca0499

La pregunta que contestó: «¿Autorizas romper el congelamiento de recargas para avisar también a [dos Gerentes de Operaciones]?» (28 dic 2026). El repositorio es público: los dos nombres de pila se cambiaron por lo que va entre corchetes; el resto es literal. Alcance: solo los avisos de recargas por pago móvil sin confirmar. No cubre saldos, montos, topes, aprobar ni rechazar.

## Qué se cambia

En `recargasPagoMovil.ts` (reloj y solicitud nueva) y la pieza nueva `recargasAvisos.ts`: los Gerentes de Operaciones activos del agente reciben la solicitud nueva (celular y campana), el recordatorio de 30 minutos y el de una hora (celular, campana y correo confirmado). Si sigue pendiente, un recordatorio más al abrir el día siguiente, también para el responsable, con todas en un solo aviso. El recordatorio de 30 minutos del responsable ahora lleva los mismos datos (conductor, ciudad, monto, referencia, hora y espera). Vale para todas las gerencias.

## Por qué

El recordatorio de 30 minutos iba solo a la cuenta del Gerente de Zona y a la hora subía a los admins. Los Gerentes de Operaciones, que son quienes atienden las recargas, no recibían nada.

## Riesgo y consecuencias

No toca acreditar, rechazar, saldo, tasa, topes ni la subida a Gerencia. Lo que puede pasar: más avisos y correos a cada Gerente de Operaciones; quien está en el equipo de una ciudad recibe nombre del conductor, monto y referencia (ya los ve en esa bandeja). Al publicarse, las pendientes viejas reciben un recordatorio, juntas por responsable, una sola vez. Los correos cuentan en el cupo del día. Una escritura por recarga que llega al día siguiente.

## Cómo se vuelve atrás

Revertir los commits `e8641ca0499`, `347b324f236`, `5bd874c8822`, `57f282197d1`, `758ebfa1bd1` y `f6ee2a4a49e` y publicar. No hay columna, tabla ni migración; las filas `siguiente:` de `recargas_pm_avisos` no estorban a nada.

## Respuesta del dueño

<!-- La escribe el dueño (tesorero) o el suplente (revisor-calidad), nunca el autor. -->

Contesta: revisor-calidad (suplente del tesorero)
Qué gana: Sí. Quienes atienden las recargas se enteran a tiempo y el conductor espera menos, sin tocar saldo, tasa, topes ni la decisión de aprobar o rechazar.
Qué puede romper: Solo avisos: más campana y correos (cuentan en el cupo del día), y si el reloj se corta a media entrega algún recordatorio puede perderse sin repetirse.
¿Puede esperar a la 1.0?: No; hoy las recargas sin confirmar no les llegan a quienes las atienden y Richard lo autorizó como importante.
