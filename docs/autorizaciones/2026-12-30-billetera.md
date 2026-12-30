# Billetera · los avisos de regalos no suenan en el iPhone de clientes

Módulo: billetera
Tipo: normal
Autor: sesión «Apple: aprobar las tres apps de Divoox» (rama fase-promo-iphone-servidor)
Ordenó: Richard
Cita: «Autorizo romper el congelamiento de billetera», elegido en el chat de la sesión principal («#Agente 1#») el 30 de diciembre de 2026, a la pregunta «¿autorizas romper el congelamiento de billetera para que los regalos dejen de sonar en el iPhone de clientes?… No cambia saldos ni cobros». El autor la recibió de esa sesión, no de Richard en su propio chat: quien firma la comprueba.
Commit: ver la firma

## Qué se cambia

Los avisos que anuncian un regalo, o que vence, llevan la marca «promocional». `notificaciones.ts` no los manda al iPhone de clientes; quedan en la campana de la app. De billetera cambian `saldoCliente.ts`, `saldoLotes.ts` y `saldoRegalos.ts`, solo en el texto que arma el aviso. La recarga que la persona pagó y la devolución de un cargo que no correspondía siguen sonando; por eso `cancelacionCredito.ts` marca su carga como devolución.

## Por qué

Apple (regla 4.5.4) pide un permiso propio y cómo apagar los avisos promocionales dentro de la app. No los tenemos. El auditor de tiendas dice que esto frena enviar el iPhone de clientes, que ya tuvo dos avisos por la regla 5.6.

## Riesgo y consecuencias

Una persona con iPhone puede no enterarse a tiempo de que su regalo vence; lo ve al abrir la campana. No cambia saldos, cobros, regalos ni vencimientos. No agrega tablas ni escrituras. Una compensación cargada a mano en el panel como «Recarga de regalo» tampoco suena en el iPhone. Este cambio solo no resuelve lo que pide Apple: las campañas del panel van en la rama fase-campanas-sin-iphone.

## Cómo se vuelve atrás

Revertir los commits por el tren. No hay datos que deshacer.

## Respuesta del dueño

Contesta: tesorero
Qué gana: los avisos marcados de regalo y de vencimiento dejan de sonar en el iPhone de clientes y quedan guardados para la campana. La recarga pagada y la devolución de un cargo mal hecho sí suenan.
Qué puede romper: un aviso nuevo de dinero que use esta función sin marcarse como prepago o devolución quedaría callado en el iPhone. No encontró cambios en saldos, cobros, lotes ni vencimientos.
¿Puede esperar a la 1.0?: no, si hay que enviar el iPhone ya. Este cambio solo no resuelve el bloqueo de Apple, porque las campañas de marketing siguen llegando.
