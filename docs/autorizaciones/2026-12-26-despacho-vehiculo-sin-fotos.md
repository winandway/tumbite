# Autorización para tocar despacho: el vehículo guardado sin fotos entra a «Cuentas trabadas» y su recordatorio se enciende ciudad por ciudad (C-VEHICULO-SIN-FOTOS)

Módulo: despacho
Tipo: normal
Autor: desarrollador (sesión fase-vehiculo-sin-fotos-26dic)
Ordenó: Gerencia
Cita: «nuevo encargo para ti, de raíz y para todos los países: los vehículos que quedan registrados sin fotos» (26 dic 2026, control de Gerencia a esta sesión, con el caso escrito en casos-soporte: 103 conductores reales con el vehículo guardado y ninguna foto).
Commit: (el de la rama fase-vehiculo-sin-fotos-26dic que trae este papel)

## Qué se cambia

Aplica a todos los países. Candado C-VEHICULO-SIN-FOTOS. Ficha: `docs/investigaciones-rea/2026-12-26-vehiculo-sin-fotos.md`.

- **Despacho (este papel):** `cuentasTrabadas.ts` detecta un motivo nuevo, `vehiculo_sin_fotos`, para quien guardó su vehículo hace más de un día y no subió la foto del frente, aunque todavía no pueda trabajar. `trabadasAuto.ts` pasa ese caso de una vez a «Necesitan a una persona» y nunca le manda un aviso automático. `rezagados.ts` suma a la vuelta del reloj las ciudades donde está encendido SOLO el recordatorio de la foto del vehículo (lista nueva, que nace vacía) y en esas ciudades no deja salir ningún otro recordatorio. `rutas/cuentasTrabadas.ts` y `rutas/rezagados.ts` ganan tres rutas: la lista y el interruptor con su tablero.
- **Otros módulos de la carta que toca el mismo cambio**, cada uno en lo mínimo:
  - `base`: `schema.sql` y una migración (`esquemaCuentasTrabadas.ts`) que rehace `cuentas_trabadas` una vez para aceptar el motivo nuevo, conservando las filas y los contactos del Gerente.
  - `comun`: el motivo, sus textos y el mensaje de WhatsApp en `packages/compartido/src/cuentasTrabadas.ts`; las rutas nuevas en `rutasAdmin.ts`.
  - `recargas`: una ruta de lectura en `rutas/agentes.ts` (la lista del Gerente, solo su ciudad) y la lista dentro de `apps/panel/src/agente/Equipo.tsx`. No toca dinero.
  - `superadmin-pantallas`: la pieza `VehiculosSinFotos.tsx` dentro de «Cuentas trabadas», la tarjeta `RecordatorioFotoVehiculo.tsx` en Configuración y la guía de la ayuda interna.
  - `app-driver`: al abrir la app, quien tiene el vehículo guardado sin la foto del frente va directo al paso de las fotos; «Terminar» no se puede tocar sin esa foto. Sale con la próxima versión de Driver; no cambia el mapa.
  - `docs`: un párrafo y una captura por idioma en el manual del Gerente.
- No se toca ningún módulo congelado (billetera, camila, el armazón del superadmin, la web pública, respaldo ni el candado).

## Por qué

Lectura de producción del 26 dic 2026 (solo lectura): 103 conductores reales tienen el vehículo guardado sin ninguna foto (40 en Ciudad Guayana, 35 en Valencia, 14 en El Vigía). Sin la foto del frente no pueden conectarse. Siguen entrando: uno de cada siete vehículos nuevos del 18 al 26 de diciembre. Solo 15 estaban en «Cuentas trabadas», ninguna lista los juntaba y el recordatorio solo corría en El Vigía y Tucaní. 49 no tienen Driver registrada en ningún celular: a esos solo les llega una persona escribiéndoles.

## Riesgo y consecuencias

- «Cuentas trabadas» va a mostrar alrededor de cien casos más en «Necesitan a una persona», y el número del menú sube. Es el efecto buscado; quien solo tiene este motivo sale en su propia lista, abajo, para no tapar a los demás.
- La tabla `cuentas_trabadas` se rehace una vez al publicar. Si la migración fallara, la publicación se detiene antes de cambiar nada (es una sola tanda). Está probada con filas y con contactos del Gerente adentro.
- El recordatorio no cambia para nadie al publicar: la lista de ciudades nace vacía y El Vigía y Tucaní siguen como estaban. El riesgo aparece al encender una ciudad: les escribe a personas reales. Por eso pide confirmar con el nombre de la ciudad y el número de personas, queda en la auditoría, y la decisión de encender es de Richard.
- Lecturas: la lista y el tablero son una consulta cada uno, solo al abrir la pantalla. La vuelta de trabadas suma una consulta por hora. Escrituras: una por caso nuevo (como cualquier otro motivo) y una por interruptor tocado. Mirar no escribe.
- No toca dinero, saldos, cobros, verificación de identidad ni el despacho de viajes.

## Cómo se vuelve atrás

Revertir el commit y publicar por el tren. La tabla queda aceptando un motivo que ya nadie usa, lo cual no molesta; los casos abiertos con ese motivo se cierran solos en la siguiente vuelta porque el servidor viejo no los detecta. El recordatorio se apaga al instante desde Configuración, ciudad por ciudad, sin publicar nada.

## Respuesta del dueño

Contesta: jefe-operaciones
Qué gana: El equipo ve juntos y puede destrabar a los conductores reales que guardaron su vehículo sin la foto, que siguen entrando, y queda listo un recordatorio por ciudad que nace apagado.
Qué puede romper: A quien ya trabajaba antes de la fecha de corte lo marca como «no puede conectarse» sin ser cierto y le corta sus avisos automáticos de trabado; además, al encender una ciudad, el WhatsApp puede pedir otra cosa que no es la foto y esa ciudad les quita cupo a los recordatorios de El Vigía y Tucaní.
¿Puede esperar a la 1.0?: No, porque conductores reales no pueden conectarse hoy y uno de cada siete vehículos nuevos queda así.
Decisión del dueño: entra solo con estos cambios hechos antes: (1) quien ya trabajaba o no está frenado por la foto no recibe el motivo nuevo ni pierde sus avisos; (2) la «comprobación» de avisos no cuenta este motivo como aviso que va a salir; (3) en la lista del Gerente de Zona estos casos van después de los viajes a medias y las solicitudes sin respuesta. No se enciende ninguna ciudad del recordatorio hasta que el WhatsApp de una ciudad «solo foto» mande solo la foto y sus cupos no salgan de los de las ciudades ya encendidas.

Nota del autor: los cinco puntos del dueño quedaron hechos en este mismo cambio, cada uno con su prueba. (1) Quien ya terminó un viaje no sale en la lista ni recibe el motivo, y quien sí puede trabajar tampoco lo recibe; además el motivo solo manda cuando es lo único que tiene el conductor, así nadie pierde sus avisos. Lectura de producción del 26 dic, solo lectura: de los 104 de hoy, ninguno ha terminado un viaje. (2) La comprobación de avisos no cuenta este motivo. (3) En la lista del Gerente de Zona van después de los demás casos abiertos. (4) Por WhatsApp, en una ciudad «solo foto», solo sale si lo que le falta es la foto. (5) Las ciudades «solo foto» van en una vuelta aparte, con sus propios candidatos y su propio cupo del día; lo que sale ahí no se descuenta del tope de las ciudades ya encendidas. Queda un solo cupo compartido a propósito: el tope de gasto del canal de WhatsApp, que es de dinero; la vuelta de siempre va primero. El tablero ahora dice a cuántos les llegaría de verdad. Encender una ciudad sigue siendo decisión de Richard.

Nota del autor, después del revisor de calidad (devolvió la primera entrega): corregido en el mismo cambio. El lote de treinta casos nuevos ahora rota con la hora (antes, treinta que sí pueden trabajar podían dejar sin turno para siempre al bloqueado de después). El mensaje de WhatsApp dice «solo falta su foto» únicamente a quien tiene la identidad aprobada. Las tres reglas que no tenían prueba propia ya la tienen y se vieron en rojo: por WhatsApp solo la foto, quien puede trabajar no entra por el camino del reloj, y lo de una ciudad aparte no se descuenta del tope de las demás. Además: la migración compara toda la lista de motivos, el número del menú no cuenta a quien solo tiene este motivo, y los cupos se cuentan partiendo de los mensajes del día.

Nota del autor, después de la segunda vuelta del revisor (devolvió otra vez): Driver ya no dice que falta la foto antes de leer las fotos, ni dice «solo». El cupo separado tiene su prueba dentro de la vuelta del reloj, y el número del menú la suya. El lote de casos nuevos dejó de depender de la hora: sigue donde quedó la vuelta anterior, con un cursor guardado. Tope de ochenta ciudades aparte.
