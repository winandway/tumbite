# Autorización para tocar Verificaciones: en pausa por la cédula o la cara, la foto pedida siempre tiene su botón (C-PEDIDO-SE-SUBE)

Módulo: verificaciones
Tipo: normal
Autor: desarrollador (sesión fase-pedido-de-nuevo-se-sube-26dic)
Ordenó: Richard
Cita: «cuando a una persona se le pide un documento nuevamente, queda atascada y no puede subir el otro documento… vamos a desatascarlos a todas las personas que tengan ese problema» (26 dic 2026, según lo pasó Control de Gerencia a esta sesión)
Commit: (los de la rama fase-pedido-en-pausa-abre-27dic que traen este papel)

## Qué se cambia

Todos los países, solo el servidor. En la respuesta que lee el asistente de papeles de Driver, la foto de algo que el equipo pidió de nuevo sale «por repetir» mientras el pedido siga abierto. La de la cara, si falta su permiso, sale como si no hubiera foto, para que la app publicada lo pida. Y mientras haya algo pedido de la cédula, la cara o la licencia, la respuesta enciende la tarjeta «Hay que repetir una foto» también en los países que no usan el asistente.

## Por qué

Con la app publicada, 20 de 48 combinaciones de estar en pausa por la cédula o la cara no tenían salida: o el asistente decía «ya están en revisión» sin botón, o la subida se rechazaba siempre. En los países sin asistente, además, la licencia pedida no tenía ningún botón. Todo se vio en rojo antes de arreglarlo.

## Riesgo y consecuencias

Solo cambia lo que ve la app; no escribe en la base, no aprueba nada y no levanta ninguna pausa: se levanta al llegar la foto, como siempre. Si fallara, un conductor con un pedido abierto vería «repetir» en esa foto. En un país sin asistente, quien tenga algo pedido verá la tarjeta de sus papeles hasta mandarlo. Quien no tiene pedidos abiertos ve lo mismo que antes, salvo la cara por repetir sin permiso guardado, que ahora pide el permiso primero.

## Cómo se vuelve atrás

Revertir el commit y publicar. No deja datos.

## Respuesta del dueño

Contesta: revisor-calidad, dueño de «verificaciones» (26 dic 2026). APROBADO sobre `1a5ed1b1d31`, después de devolver `9c7a6c9c109` por la licencia sin botón en países sin asistente.
Qué gana: quien tiene pedida la cédula, la cara o la licencia ve un botón con la app que ya tiene, también en países sin asistente.
Qué puede romper: poco. No escribe en la base ni aprueba nada. En esos países, quien tenga un pedido abierto verá la tarjeta y el asistente hasta mandar la foto.
¿Puede esperar a la 1.0?: No. Hay gente que puede estar en pausa sin ningún botón.
