# Autorización para tocar un módulo congelado · siembra del código del celular en las pruebas del regalo

Módulo: billetera
Tipo: normal
Autor: Claude M5 (sesión cambiar celular, rama fase-cambiar-celular-24dic)
Ordenó: Richard
Cita: «Una persona que quiera cambiar de número telefónico, ¿hoy lo puede hacer?… Y si no puede, quiero que dé la opción de cambiarlo, que agregue un nuevo número y que pueda actualizar otro número.»
Commit: 766d9013c77

## Qué se cambia

Del módulo solo se toca un archivo de pruebas: `apps/servidor/src/rutas/saldoLotes.test.ts`. Esas pruebas confirman el celular de un cliente para ver llegar su regalo de bienvenida, y para eso siembran un código a mano. Lo sembraban con un número de mentira («x»). Ahora lo siembran con el celular de la cuenta, que es como lo guarda el servidor de verdad. Ningún archivo de código de la billetera cambia: ni saldos, ni comisiones, ni retiros, ni tablas.

## Por qué

La revisión de calidad del cambio de celular encontró que un código pedido para un número podía confirmar otro número puesto después. Se cerró en la pieza que comprueba el código (`comprobarCodigo`, en `telefonoVuelta.ts`, fuera de este módulo): ahora el código vale solo para el número al que salió. Con esa regla, las doce pruebas del regalo que sembraban el código con «x» dejaron de pasar, porque ese número nunca es el de la cuenta. Las cuarenta y ocho pruebas del archivo vuelven a pasar con la siembra corregida y comprueban lo mismo que antes.

## Riesgo y consecuencias

El riesgo para el dinero es el del cambio de `comprobarCodigo`, no el de la prueba: si una cuenta real tuviera su código guardado con un número distinto del celular de la cuenta, no podría confirmar y su regalo de bienvenida no llegaría hasta pedir un código nuevo. El servidor guarda el código con el mismo cálculo con que ahora lo compara, así que un código recién pedido siempre coincide. No se mueve saldo de nadie ni cambia cuánto se regala, a quién ni cuándo.

## Cómo se vuelve atrás

Se revierte el commit 766d9013c77 completo (la comparación del número y la siembra de la prueba van juntas). No hay migración ni datos que deshacer. Tarda lo que tarda un tren.

## Respuesta del dueño

Contesta: tesorero
Qué gana: Un código pedido para un número ya no puede confirmar otro, algo que importa porque al confirmar el celular se puede entregar el regalo de bienvenida. En la billetera solo cambian las pruebas, que ahora guardan el celular real de la cuenta; ningún archivo de funcionamiento de la billetera cambia en los dos cambios.
Qué puede romper: No encontré que rechace códigos legítimos, porque el número se guarda y se compara de la misma forma, y si la persona cambió de número debe pedir un código nuevo. Las 48 pruebas pasan y comprueban lo mismo de antes, porque solo cambió cómo se prepara el código.
¿Puede esperar a la 1.0?: No. Richard pidió el 24 de diciembre que se pueda cambiar el número, y esa función no debe salir sin este cierre ni sin las pruebas del regalo ajustadas.

## Lo que anotó el tesorero

Aprueba solo el cambio en las pruebas de la billetera. Deja anotado un riesgo de dinero menor que viene de la función de cambiar el número y no de las pruebas: un cliente de antes que nunca recibió el regalo de bienvenida podría recibirlo al confirmar un número nuevo, mientras su ciudad siga con el regalo encendido. Queda limitado a uno por cuenta y por número, con el tope de presupuesto, y no lo considera motivo para frenar.
