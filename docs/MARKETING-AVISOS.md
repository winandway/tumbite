# Marketing: avisos al celular por grupos (C-MARKETING-AVISOS)

> Panel del equipo → **Marketing**. Elegir a quién, en qué ciudad y una plantilla ya escrita.
> Verlo como llega al teléfono. Mandar una prueba al propio teléfono. Después, al grupo.
> **Nunca se escribe texto suelto en el momento:** todo sale de una plantilla guardada y revisada.

## Dónde está

- En el panel de administración, en el menú de la izquierda: **Marketing**.
- La dirección es la del superadmin, con `/marketing` al final. Ejemplo:
  `https://divoox.com/panel/control-<dirección secreta>/marketing`.
- Solo una cuenta con perfil **Total** puede enviar o guardar. Los demás perfiles pueden mirar,
  pero el servidor les responde que su perfil no permite el cambio (C-ROLES-INTERNOS).

## Qué se puede mandar

| Grupo                 | Quién lo recibe                                                              |
| --------------------- | ---------------------------------------------------------------------------- |
| Clientes              | Cuentas con rol `cliente`, con notificaciones activas.                       |
| Todos los conductores | Cuentas con rol `repartidor`, sin separar por vehículo.                      |
| Motodrivers           | Conductores cuyo vehículo activo (o el último registrado) es moto o scooter. |
| Autodrivers           | Conductores cuyo vehículo es carro.                                          |

La ciudad se saca, en este orden:

1. La ciudad de la cuenta (`usuarios.zona_id`).
2. La del último viaje como pasajero.
3. La del último viaje como conductor.
4. La del último pedido de comida (cliente o repartidor).
5. La de la lista de espera con el mismo correo (por zona o por nombre de ciudad).
6. La del vehículo del conductor (`repartidores.zona_id`).

Así se alcanza a quien se registró y todavía no ha pedido, siempre que se haya anotado en la
lista de espera con el mismo correo. Si no hay ciudad, esa persona solo entra cuando se elige
**Todas las ciudades**.

## Cómo se usa

1. Elegir **A quién le llega**.
2. Elegir **Ciudad** (o todas).
3. Tocar la plantilla. Se lee completa y se ve como llega al teléfono, en español y en inglés.
4. **Enviar prueba a mi teléfono.** Llega solo a los teléfonos de la cuenta que está en el panel.
   El teléfono tiene que tener las notificaciones de Divoox encendidas y la cuenta abierta en la app.
5. **Enviar a N teléfonos.** Pide confirmación con el nombre de la plantilla, la ciudad y cuántos
   teléfonos la reciben.

La persona la recibe en **su** idioma (`usuarios.idioma`) y con **su** ciudad. El texto de fábrica
está en español y en inglés; si la persona tiene la app en inglés, recibe la versión inglesa.

## Reglas que no se tocan

- **Solo plantillas guardadas.** La ruta de envío exige un `plantillaId` que exista (de fábrica o
  guardada). No hay una ruta para mandar texto libre.
- **La plantilla y el grupo tienen que coincidir.** Una plantilla de moto no se puede mandar a
  clientes ni al revés.
- **Un minuto contra el doble toque.** El mismo aviso, al mismo grupo y a la misma ciudad no sale
  dos veces dentro de un minuto (409).
- **Confirmación en pantalla** antes del envío real.
- **Historial.** Cada envío queda en `avisos_masivos` con plantilla, grupo, ciudad, personas,
  teléfonos, enviados, fallos, quién lo mandó y cuándo. La pantalla muestra los últimos 20.
- **Teléfono que ya no existe.** Si Expo responde `DeviceNotRegistered`, el teléfono se apaga
  (`dispositivos.activo = 0`) y no se vuelve a intentar.
- **Nada sale si el grupo no tiene teléfonos.** El servidor responde 409 con un mensaje claro.
- **El aviso se entrega por el canal `pedidos`** de Android (el que crea la app al registrar el
  teléfono), con prioridad alta y sonido. No se creó un canal nuevo para no dejar avisos en el
  canal genérico de Expo.

## Por qué estas plantillas

Las categorías siguen lo que usan las apps grandes de viajes y reparto: aviso de servicio o ciudad
abierta; demanda para conductores («hay carreras ahora»); regreso de quien no pide o no conduce;
prueba antes del lanzamiento; beneficio o regalo; y seguridad. Se investigó en fuentes públicas de
notificaciones push para taxis y reparto (Pushwoosh, _Push notification examples by industry_;
TaxiOnGo, _Boost ride bookings with push notifications_; Levered, caso de retención de conductores
de Lyft). No se copió texto de nadie: se escribió el de Divoox, corto y sin promesas que no existan.

## Las plantillas de fábrica

Están en `apps/servidor/src/marketing.ts` (`PLANTILLAS_BASE`). Son cortas, sin emojis, sin fechas
fijas (una fecha escrita envejece) y con un solo dato variable: `{ciudad}`.

### Clientes

| Nombre                     | Cuándo usarla                            | Texto (español)                                                                                                               |
| -------------------------- | ---------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| La ciudad ya está abierta  | Ciudad abierta o servicio encendido.     | **Divoox ya está en {ciudad}** · Ya puedes pedir tu viaje. Hay conductores cerca y tu moto sale en minutos.                   |
| Hay conductores cerca      | Hora pico o para mover gente a pedir.    | **Hay conductores cerca de ti** · En {ciudad} hay conductores disponibles ahora. Pide tu viaje y llega en minutos.            |
| Hay motos esperando        | Ciudades con servicio de moto encendido. | **Hay motos esperando por ti** · En {ciudad} hay motos disponibles. Pide tu carrera y llega en minutos.                       |
| Regalo de bienvenida de $5 | Solo si el regalo está activo.           | **Tu regalo de $5 está listo** · Tienes $5 de regalo para tu primer viaje. Ya puedes usarlos en la app.                       |
| Regalo de $5 por 5 días    | Solo si el regalo vence en 5 días.       | **Tu regalo de $5 vence pronto** · Tienes $5 de regalo y 5 días para usarlos en tu primer viaje. Pide ahora desde la app.     |
| Pruebas antes de abrir     | Antes del lanzamiento.                   | **Ayúdanos a probar en {ciudad}** · Estamos haciendo pruebas antes de abrir. Pide un viaje y cuéntanos cómo te fue.           |
| Cliente que no ha vuelto   | Semanas sin pedir.                       | **Hay conductores cerca de ti** · Hace tiempo que no viajas con Divoox. En {ciudad} hay conductores disponibles.              |
| Fin de semana              | Viernes o sábado.                        | **Tu viaje para el fin de semana** · Es fin de semana y hay conductores disponibles en {ciudad}. Pide tu viaje en minutos.    |
| Día de lluvia              | Días de lluvia.                          | **¿Llueve por allá?** · No te mojes. En {ciudad} hay conductores disponibles; pide tu viaje desde la app.                     |
| Salida de noche            | Jueves a sábado por la noche.            | **¿Sales esta noche?** · Hay conductores disponibles en {ciudad}. Pide tu viaje y evita buscar estacionamiento.               |
| Comparte tu viaje          | Refuerzo de confianza y seguridad.       | **Viaja con más tranquilidad** · Dentro del viaje puedes compartir tu ruta con un contacto de confianza. Pide cuando quieras. |

### Motodrivers

| Nombre                       | Cuándo usarla                                 | Texto (español)                                                                                                |
| ---------------------------- | --------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| Carreras saliendo ahora      | Hay demanda y quieres que se conecten.        | **Hay carreras en tu zona** · En {ciudad} hay carreras saliendo en 1 a 3 minutos. Activa la app y conéctate.   |
| Alta demanda                 | Hora pico con muchas solicitudes.             | **Alta demanda en tu zona** · Ahora es el momento de más carreras en {ciudad}. Conéctate y aprovecha.          |
| Conductor que no se conecta  | Días sin conectarse.                          | **Hay carreras esperando por ti** · Hace días que no te conectas. En {ciudad} hay carreras disponibles ahora.  |
| Documentos pendientes        | Registrados que aún no pueden recibir viajes. | **Completa tus documentos** · Termina tus documentos en la app para empezar a recibir carreras en {ciudad}.    |
| Prueba con conductores       | Antes del lanzamiento.                        | **Estamos probando en {ciudad}** · Conéctate y ayúdanos a probar las carreras. Tu apoyo decide el lanzamiento. |
| La ciudad ya recibe carreras | El día que abre la ciudad.                    | **Tu ciudad ya está activa** · Divoox ya recibe viajes en {ciudad}. Conéctate y empieza a tomar carreras.      |
| Lluvia y demanda             | Días de lluvia, con cuidado.                  | **Llueve y hay demanda** · En {ciudad} están pidiendo viajes ahora. Si puedes salir con cuidado, conéctate.    |
| Carreras de la mañana        | Primera hora de la mañana.                    | **Carreras de la mañana** · En {ciudad} empiezan a salir viajes. Conéctate y arranca el día con carreras.      |
| Carreras de la noche         | Al empezar la noche.                          | **Carreras de la noche** · En {ciudad} hay viajes esta noche. Conéctate y aprovecha el turno.                  |

### Autodrivers

Las mismas situaciones, con la palabra «viajes»: _Viajes saliendo ahora_, _Alta demanda en carro_,
_Autodriver que no se conecta_, _La ciudad ya recibe viajes en carro_, _Documentos
pendientes en carro_ y _Prueba con Autodrivers_.

### Todos los conductores

- **Novedad para conductores** · **Novedades para conductores** · Entra a la app y revisa las novedades. Hay carreras en {ciudad}.
- **Prueba general con conductores** · **Estamos probando en {ciudad}** · Conéctate y ayúdanos a probar. Tu apoyo decide el lanzamiento.

## Plantillas propias

- Se escriben en la misma pantalla, abajo: nombre, grupo, título y mensaje en español e inglés.
- **Verificar** corre las reglas y muestra cada problema. Hasta que no pase, **Guardar** está apagado.
- Al guardar queda fija en `plantillas_aviso` y se puede elegir como cualquier otra.
- Se borran desde el menú de tres puntos de «Plantillas propias». Las de fábrica no se borran.

Lo que revisa **Verificar**:

- Título: de 3 a 60 caracteres. Mensaje: de 10 a 180.
- Empieza con mayúscula y no está todo en mayúsculas.
- Sin emojis, sin espacios dobles, sin espacio antes de un signo, sin letras alargadas
  («holaaa») y sin signos repetidos («!!!!»).
- Sin el nombre viejo **Tumbite** (es Divoox) y sin errores comunes: «bienbenido», «gratiz»,
  «a sido» (va «ha sido»), «ay carreras» (va «hay carreras»).
- El único dato variable permitido es `{ciudad}`. Cualquier otro `{...}` se rechaza.

## Cómo se comprueba

- `apps/servidor/src/rutas/marketing.test.ts` (9 pruebas): permisos, conteo por grupo, ciudad y
  vehículo, ciudad desde la lista de espera, idioma de cada persona, solo plantillas guardadas,
  plantilla de otro grupo, doble envío en un minuto, teléfono borrado, revisión de textos y
  prueba solo al teléfono propio.
- `apps/panel/src/panel/Marketing.test.tsx` (3 pruebas): vista previa, selección obligatoria,
  prueba y envío real, y que una plantilla propia no se guarde sin verificar.
- Todas las plantillas de fábrica pasan la misma revisión que las del equipo (prueba incluida).
- Capturas reales del panel: `~/Documents/Entregas/Divoox/marketing-notificaciones/`.

## Qué NO tocar

- **No agregar una ruta para mandar texto libre.** El candado es que el envío exige una plantilla
  guardada; si se abre esa puerta, vuelven los avisos con faltas.
- **No quitar el freno de un minuto** ni la confirmación: protegen del doble toque.
- **No cambiar `channelId: 'pedidos'`** por un canal que la app no crea: el aviso puede llegar
  sin sonar o no aparecer.
- **No bajar los límites** de 60 y 180 caracteres sin medir cómo se corta el texto en el teléfono.
- **No usar fechas fijas** en las plantillas de fábrica: se envejecen y se mandan equivocadas.
- Al agregar una plantilla de fábrica, agregarla en `PLANTILLAS_BASE` y correr las pruebas: la
  revisión automática le exige español, inglés y el mismo tono.
