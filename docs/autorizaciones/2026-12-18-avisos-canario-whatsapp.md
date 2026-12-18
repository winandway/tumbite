# Autorización para tocar un módulo congelado

Módulo: avisos
Tipo: normal
Autor: desarrollador (rama fase-canario-whatsapp-un-fallo)
Ordenó: Gerencia
Cita: «un 'error' de envío cuenta como una persona fallida más, igual que 'failed'… La avería se declara solo con FALLOS_SEGUIDOS_AVERIA personas distintas seguidas sin una entrega buena en medio… Una caída real tiene que seguir dando rojo»
Commit: el de la rama fase-canario-whatsapp-un-fallo (C-CANARIO-WHATSAPP-UN-FALLO)

## Qué se cambia

apps/servidor/src/whatsapp.ts: la regla de avería (averiaEnEntregas) y la memoria de rechazos seguidos (whatsappRechazaSeguido). Un envío de WhatsApp rechazado o un «failed» cuenta como una persona fallida más; la avería del canal se declara solo con tres personas distintas seguidas sin una entrega vista en medio. El número de Meta que no responde sigue dando rojo enseguida.

## Por qué

El 18 dic 2026 a las 14:19 UTC, en producción, un solo código por WhatsApp salió con «Something went wrong» (fallo pasajero de Meta) y al segundo llegó por SMS. Con esa sola fila la pieza whatsapp del canario quedó en rojo y la página pública de estado dijo «Rendimiento degradado en algunos servicios» hasta el siguiente WhatsApp entregado; mientras tanto todos los códigos salían directo por SMS.

## Riesgo y consecuencias

Bajo. Con una caída real, las dos primeras personas intentan WhatsApp antes de que la avería se vea; a cada una le llega el mismo código por SMS de respaldo un segundo después, como hoy. No toca dinero, tablas ni el presupuesto del canal. Las credenciales vencidas siguen en rojo enseguida por la consulta del número a Meta.

## Cómo se vuelve atrás

Revertir el commit de la rama (git revert) y publicar: tarda lo que una publicación normal. No hay migración ni bandera que deshacer.

## Respuesta del dueño

Contesta: Sí, con dos condiciones: verificación completa verde en la nube antes de main, y que la rama no mezcle nada más de avisos.
Qué gana: Un rechazo pasajero de Meta a una sola persona (el caso de las 14:19 UTC) ya no pone la página pública de estado en «degradado» ni manda a todos los demás directo a SMS. La persona afectada igual recibe su código por SMS al instante. Una caída real sigue en rojo: tres personas distintas seguidas sin entrega buena en medio, o el número de Meta que no responde.
Qué puede romper: En una caída real, las dos primeras personas intentan WhatsApp antes de que la avería se vea; a cada una le llega el mismo código por SMS de respaldo, así que nadie se queda sin código. Con poco tráfico el rojo tarda hasta que lleguen tres personas distintas en 30 minutos (antes era con la primera); lo cubre la consulta del número a Meta para credenciales vencidas, pero una plantilla borrada con poco tráfico se verá más tarde. El canal de cada persona no cambia: el cambio solo toca cuándo se declara la avería. Menor: el conjunto en memoria de personas rechazadas no tiene tope, pero se vacía con cualquier envío aceptado. El mismo fallo de un solo envío sigue en sms y whatsappFalta (anotado en FILA).
¿Puede esperar a la 1.0?: No. Ya dio un falso «degradado» en producción y apaga WhatsApp para todos hasta el siguiente entregado; el arreglo es pequeño, con prueba en rojo, sin dinero ni tablas.
