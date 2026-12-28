# Autorización para tocar un módulo congelado

Módulo: avisos
Tipo: normal
Autor: desarrollador (rama fase-llamada-que-suena-27dic)
Ordenó: Gerencia (sesión de control de Divoox)
Cita: «después prepárala en una sola versión: micrófono y colgar, «Contestar», el aviso de llamada que hoy abre «pedir Moto», el timbre largo y ofrecer su número o el chat también cuando cuelgas antes de que contesten.» (mensaje de Gerencia a la sesión de Driver, 27 dic 2026)
Commit: 40836020a870f470104ee774debd038aa680a95b y 9be359835f90adb9d19107e67d3286aec953a500
Firma: Gerencia, 27 dic 2026, para los commits 40836020a87 y 9be359835f9. Es firma de Gerencia, no palabras de Richard.

## Qué se cambia

apps/servidor/src/notificaciones.ts: un aviso puede llevar una etiqueta, y dos con la misma son uno solo en el teléfono. Función nueva avisarLlamadaPerdida: manda «Llamada perdida», callada y con la etiqueta de la llamada, solo a los teléfonos que declararon ese canal. Los demás avisos salen idénticos.

## Por qué

Contado en producción por la sesión de Driver, solo leyendo: 79 de 158 llamadas por la app las colgó quien llamaba sin respuesta. El aviso suena una vez, cerca de un segundo. Las apps nuevas traen un timbre de 42 segundos, y sin este cambio el servidor no lo usaría ni podría callarlo cuando quien llama cuelga.

## Riesgo y consecuencias

Bajo. Es un pedido más a Expo y una lectura de los teléfonos de esa persona, solo cuando cuelga quien llamaba sin respuesta. No escribe filas si sale bien; si Expo falla, solo queda en el registro del servidor, sin sumar en los fallos ni tocar la salud. Un teléfono que ya no existe se apaga, como con cualquier aviso. En el sitio de pruebas solo sale a teléfonos autorizados. Si llegara antes que el aviso de la llamada, el teléfono podría timbrar hasta 42 segundos de más con la app cerrada. No toca dinero, tablas ni permisos.

## Cómo se vuelve atrás

Revertir el commit del servidor (git revert) y publicar: tarda lo que una publicación normal. Las apps nuevas siguen funcionando: reciben la llamada por el canal de siempre y timbran solo con la pantalla del viaje abierta.

## Respuesta del dueño

<!-- Copiada literal de la respuesta del dueño por el autor, por encargo de la coordinación. -->

Contesta: guardia-produccion, dueño de avisos. Lo acepto con dos condiciones antes de entrar: (1) si la «Llamada perdida» falla, no suma en el conteo de fallos ni marca a la persona como sin aviso ni pone la salud en rojo; queda solo en el registro del servidor, con su prueba; (2) la rama trae main, que ya tiene el filtro de pruebas, y una prueba demuestra que en el sitio de pruebas la «Llamada perdida» a un teléfono no autorizado no sale y no escribe filas.
Qué gana: A los teléfonos con la app nueva, la llamada les llega por un canal propio con un timbre largo en vez de un tono de cerca de un segundo, y si quien llama cuelga sin respuesta, un aviso callado reemplaza al que suena. Las apps ya publicadas reciben lo mismo que hoy.
Qué puede romper: Si la «Llamada perdida» llega antes que el aviso de la llamada, el teléfono puede timbrar hasta 42 segundos por una llamada que ya se colgó. No está medido en un teléfono real que el reemplazo calle un tono que ya está sonando. Tal como está el commit, un fallo de Expo en la «Llamada perdida» cuenta a la persona como sin aviso y puede sumar al rojo de la salud.
¿Puede esperar a la 1.0?: No. La llamada por la app ya está publicada y su aviso suena cerca de un segundo. No está probado que esa sea la causa de las 79 de 158 llamadas colgadas sin respuesta. El cambio del servidor no altera nada en los teléfonos que no declaran el canal nuevo.

## Cómo llega a main

Solo el servidor y lo que necesita de `packages/compartido` (`avisosCanal.ts` y su prueba), en un commit nuevo sobre main con el código idéntico al de los dos commits firmados. Condición 2 de Gerencia: «nunca la rama entera de Driver».
