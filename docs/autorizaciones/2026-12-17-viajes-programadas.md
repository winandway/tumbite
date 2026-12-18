# Autorización para tocar un módulo congelado

Módulo: viajes
Tipo: normal
Autor: sesión de carreras programadas (rama claude/fase-programadas-reserve-5188ff)
Ordenó: Richard
Cita: «Claro que lo apruebo, vamos a hacerlo porque así lo hace Uber… con tiempo suficiente lanzan la oferta. Es una oferta normal, como cualquiera… Solo que el que la quiera, pues, la acepta. Y a mí me parece que para las carreras programadas deberíamos dar un minuto… para que la gente vea un anuncio grande de dónde a dónde, qué día, fecha, que revise su agenda, si está libre ese día, que piense, para que dé chance de aceptar.»
Commit: los de la rama claude/fase-programadas-reserve-5188ff (C-PROGRAMADA-ANTICIPADA)

## Qué se cambia

La carrera programada de Moto y Carro se ofrece con tiempo a los conductores verificados de su ciudad, en tandas lentas, con una oferta de 60 segundos que dice de qué sector a qué sector, el día, la fecha, la hora y el precio fijo. El primero que acepta se la queda: una sola reserva activa por carrera, con una escritura condicional en la base. Lo que nadie tomó queda en la pantalla «Carreras programadas» de Driver, a la que se entra desde Cuenta y desde el aviso al celular (no es una pestaña nueva: la barra de cuatro del rediseño no cambia). La comisión se aparta del saldo prepago al aceptar, con la misma pieza de siempre. El conductor recibe recordatorios un día, una hora y 30 minutos antes; si 15 minutos antes no está conectado, la carrera vuelve a ofrecerse como una normal y él recibe una falta. Con varias faltas pierde el acceso a las programadas. Todo se ajusta y se apaga en Configuración, en «Carreras programadas». Archivos: el servidor (pieza nueva de programadas, la oferta y el turno del conductor de confianza), las tablas nuevas de reservas y ofertas, Driver, la app del cliente, el panel y Docs.

## Por qué

Los conductores se pasan las carreras programadas por WhatsApp y las hacen por fuera de la app, porque hoy el viaje programado solo busca conductor unos minutos antes de la hora y nadie se entera antes. Lo pidió Yuswaldo Silva, Gerente de Guayana, y Richard lo aprobó. Divoox pierde la comisión de cada una que se hace por fuera.

## Riesgo y consecuencias

Si sale mal, una programada podría quedar reservada a un conductor que no llega; el cliente recibe el aviso y el viaje vuelve a ofrecerse como uno normal 15 minutos antes, igual que hoy. La comisión apartada vuelve al prepago del conductor si no hace el viaje (la misma devolución por vuelta de C-RESERVA-POR-VUELTA). Las tandas tienen techo de 30 avisos por minuto para no saturar la base. No cambia la cotización, el precio, el cobro con tarjeta, el bono ni la cancelación del cliente (gratis hasta una hora antes, como hoy).

## Cómo se vuelve atrás

Sin publicar: en Configuración, «Carreras programadas», apagar el interruptor. Desde ese momento ninguna programada se ofrece por adelantado y todo vuelve a como era (las reservas ya tomadas se respetan). Para quitar el código: revertir los commits de la rama y publicar por Trenes. Las tablas nuevas quedan vacías sin estorbar.

## Respuesta del dueño

<!-- La escribe el dueño o el suplente del módulo, nunca el autor. -->

Contesta:
Qué gana:
Qué puede romper:
¿Puede esperar a la 1.0?:
