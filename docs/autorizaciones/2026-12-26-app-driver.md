# Autorización para tocar Driver: ayuda para recargar el saldo con el Gerente de Zona (C-AYUDA-PARA-RECARGAR)

Módulo: app-driver
Tipo: normal
Autor: desarrollador (sesión fase-credito-avisos, rama fase-driver-ayuda-recarga)
Ordenó: Richard
Cita: «quien ya gastó el dólar o los dólares que le dimos tiene que recargar, y a ese hay que ayudarlo: decirle quién es el Gerente de su zona, si su Gerente tiene pago móvil activo y cómo comprar saldo» (26 dic 2026, en el chat de control de Gerencia, según lo pasó Gerencia a esta sesión, «textual en lo esencial»; la orden de Gerencia: «si falta, constrúyelo con su prueba»)
Commit: (el de la rama fase-driver-ayuda-recarga que trae este papel)

## Qué se cambia

Aplica a los países con saldo prepago (hoy Venezuela); en Estados Unidos no sale nada. En el inicio de Driver, debajo de la tarjeta del saldo y solo cuando el saldo está bajo o en cero, aparece una tarjeta nueva, «Cómo recargar tu saldo» (`apps/repartidor/src/piezas/AyudaRecarga.tsx` y su lógica `ayudaRecargaLogica.ts`): quién es su Gerente de Zona, si hoy hay pago móvil activo, los pasos para comprar y los botones «Recargar saldo» y «Ver a mi Gerente» (abre Mi equipo). No lleva WhatsApp en el inicio. En `apps/repartidor/src/Inicio.tsx`: se dibuja esa tarjeta; la falta de saldo deja de contar como papel pendiente (ya no dice «Termina tus papeles» a quien solo le falta saldo); y tocar el aviso «Te quedaste sin saldo» abre «Saldo para viajes». No cambia la conexión, la ubicación, las ofertas, el mapa ni ningún cobro.

## Por qué

Lectura del código y de producción del 25 dic 2026: el conductor sin saldo veía «Recarga» y nada más. Su Gerente estaba en otra pantalla, tres toques más allá; si su ciudad no tenía pago móvil activo, la billetera le decía que no transfiriera y no le ofrecía a quién escribirle. Hay 102 conductores aprobados en cero y, de aquí en adelante, todo el que gaste su regalo de un dólar llega a esta pantalla.

## Riesgo y consecuencias

Es una tarjeta más en el inicio, solo para quien tiene el saldo bajo o en cero y está desconectado o sin viaje activo. Hace una lectura más al servidor (si hoy se puede recargar por pago móvil), una vez, solo cuando la tarjeta sale; no escribe nada. Si esa lectura falla, la tarjeta sigue con los datos del Gerente que Driver ya tenía. El cambio de «registro incompleto» quita la barra «Activa tu cuenta» y el texto «Termina tus papeles» a quien tiene los papeles al día y solo le falta saldo: ese conductor ve ahora el aviso del saldo y la ayuda. Quien tiene un papel pendiente sigue viendo lo mismo de antes. Llega a los conductores con la próxima versión de Driver en la tienda.

## Cómo se vuelve atrás

Revertir el commit y compilar otra versión de Driver. No hay datos que deshacer: no toca la base ni el servidor.

## Respuesta del dueño

Contesta: tiendas-lanzamientos
Qué gana: El conductor sin saldo ve en el inicio quién le vende, si hay pago móvil y cómo comprar. Deja de leer «Termina tus papeles» cuando solo le falta saldo.
Qué puede romper: No vi nada que toque la conexión, las ofertas ni el mapa, y la tarjeta nueva queda debajo del deslizador. Quien no tiene saldo pierde la barra «Activa tu cuenta», que es lo buscado. Si el Gerente no tiene WhatsApp ni teléfono y no hay pago móvil, los pasos dicen «Escríbele por WhatsApp» y no hay botón.
¿Puede esperar a la 1.0?: No, porque es orden directa de Richard y los conductores en cero no saben cómo recargar.
Decisión del dueño: Sí al cambio para main. No a compilar ni subir Driver hasta comprobar en la consola que la 0.1.197 ya no está en revisión; después va en una sola versión del día.

Nota del autor: el hueco que señaló el dueño quedó cerrado en este mismo cambio. La tarjeta ya no dice «Escríbele por WhatsApp» ni trae ese botón: lleva a «Ver a mi Gerente» (Mi equipo), y si hoy no se puede pagar por la app lo dice y no manda a pagar.
