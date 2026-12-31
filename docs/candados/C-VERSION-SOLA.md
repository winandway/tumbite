# C-VERSION-SOLA · la versión de la tienda se sube sola (21 dic 2026, Richard)

Todos los países · servidor (reloj «aviso_version») · Driver, Divoox y Merchant en Android.

## Qué se rompió

Driver 0.1.155 quedó publicada en Google Play el 21 de diciembre, pero el servidor seguía diciendo
«última 0.1.125, mínima 0.1.115». La «última» y la «mínima» se ponían a mano en Configuración cada vez
que Google aprobaba, y desde el 18 de diciembre nadie lo hizo (se aprobaron la 126, 128, 139, 145,
151 y 155). Resultado: ningún conductor veía el aviso de versión nueva ni la pantalla de actualizar,
y más de 400 seguían con la 0.1.128 o la 0.1.126. Richard: «Uno tiene que forzarlos a actualizar».

## Causa real

Un paso manual que dependía de que alguien se acordara después de cada aprobación de Google.

## Qué se hizo

1. Emergencia (21 dic, 9:26 a. m. de Venezuela): en producción, Driver quedó con última y mínima
   0.1.155. Comprobado en vivo en la ruta pública de la versión.
2. Raíz: `subirVersionPorUso` en `apps/servidor/src/rutas/versionesApp.ts`, dentro de la tarea del
   reloj `aviso_version` (cada media hora, antes de avisar a los celulares). Una versión que usan en
   Android al menos tres personas distintas en los últimos dos días ya está en Google Play (las
   compilaciones de prueba hablan con el sitio de pruebas). Si es más nueva que la «última», pasa a
   ser la «última». En Driver también la «mínima»: la última es la frontera, y la pantalla que no se
   cierra espera a que termine el viaje en curso (C-ACTUALIZAR-OBLIGATORIO).
3. Divoox y Merchant (21 dic): subía la «última» (tarjeta y aviso al celular), la «mínima» no,
   porque su pantalla obligatoria no sabía esperar un pedido en curso. Reemplazado el 22 dic (abajo).

## 22 dic 2026: las tres apps obligan (Richard)

Sus palabras: «eso es para las 3 aplicaciones. Deben de forzar al uso, a la actualización cada vez
que hay una nueva actualización. Después de 3 descargas debe de forzar a todo el mundo».

- **La mínima sigue a la última en Driver, Divoox y Merchant** (`MINIMA_SIGUE_A_LA_ULTIMA`).
- **Fallo encontrado y arreglado: los revisores de Google contaban como gente.** Con Divoox 0.1.106 en
  revisión ya había tres aparatos y dos «personas» con esa versión: la cuenta de revisión que le damos
  a Google y una cuenta recién creada, todos instalados de cero. Una tercera habría obligado a todos a
  una versión que la tienda todavía no ofrecía. Ahora solo cuenta quien ACTUALIZÓ: el mismo teléfono
  tenía otra versión antes (`dispositivos.version_anterior`, se llena solo cuando el mismo teléfono
  cambia de versión). Una instalación de cero no cuenta nunca, aunque se vuelva a abrir días después.
  Tampoco cuentan las cuentas de prueba (`es_prueba`) ni las de windoce.com, divoox.com o
  prueba.invalid. El umbral sigue en tres. Medido el 22 dic: Driver 0.1.169, 134 personas, de ellas
  123 con el teléfono de antes; Divoox 0.1.106, ninguna.
- **Sin versión nueva, la mínima sube hasta la «última» vigente** (Divoox estaba en última 0.1.104 y
  mínima vacía). Una mínima puesta a mano por el equipo se respeta mientras no haya una versión más
  nueva en la tienda: es la salida de emergencia si una versión sale mala.
- **Las Divoox y Merchant ya instaladas no saben esperar.** Su pantalla de versión pregunta sin sesión
  y la respuesta tiene caché público de cinco minutos: el servidor no sabe quién pregunta y no puede
  eximir a una persona. Por eso, en esas dos apps, la mínima sube solo en una pasada del reloj en la que
  nadie con trabajo en curso puede tener la app atrasada en Android: cliente, un viaje o envío abierto,
  un pedido de comida sin entregar o un viaje programado que sale en menos de dos horas; comercio, un
  pedido de su negocio por atender. La versión de cada persona sale de con qué pidió lo último
  (tabla `version_usuario`, se anota al pedir aunque no haya dado permiso de avisos) o, si no, de sus
  teléfonos; de quien no se sabe nada se asume lo peor. Si alguien frena, la «última» sube igual
  (tarjeta y aviso) y la mínima espera a la pasada siguiente (media hora). Lo abandonado no frena: un
  pago pendiente o una búsqueda de hace más de una hora, lo empezado de hace más de doce, un programado
  de hace más de doce. Si pasan 24 horas sin un momento seguro, el canario avisa al equipo una vez
  (pieza `version_minima_<app>`) sin forzar el corte. Driver no espera: su app y el servidor ya dejan
  terminar lo que lleva.
- **Una Divoox por debajo de la mínima no pide nada nuevo** (426, `actualizar_app`): `POST /datos/viajes`
  y `POST /datos/pedidos` leen la mínima de la base, así que vale desde la misma pasada que la sube,
  aunque la ruta pública siga cinco minutos en caché. Cierra el hueco de la app vieja que quedó abierta.
  Lo ya empezado nunca se toca. iPhone y web no se frenan.
  La app vieja no conoce el código nuevo: muestra el texto del servidor tal cual (carrito, pedir viaje
  y misma ruta enseñan el mensaje del error), en su idioma (`x-idioma`): «Actualiza Divoox en Google
  Play para pedir tu viaje o tu pedido…». Ese texto no se cambia por uno técnico.
- **Mientras la sesión carga, ninguna de las tres apps bloquea** (`trabajoEnCursoSegunSesion`):
  Driver, Divoox y Merchant esperan a saber si hay algo en curso.
- **Las versiones nuevas de Divoox y Merchant** usan `AvisoVersionQueEspera`: preguntan a
  `/datos/cliente/trabajo-en-curso` o `/datos/comercio/trabajo-en-curso` y, con algo en curso, muestran
  arriba «Actualiza … al terminar» en vez de la pantalla que no se cierra. En Android, «Actualizar»
  abre el flujo inmediato de Google Play (`@tumbite/actualizar-play`), igual que Driver.
- **Siempre al 100 % en Google Play.** `publicar-google-play.mjs` ya no acepta `FRACCION`: con un
  lanzamiento escalonado, la mínima mandaría a la tienda a gente a la que Play todavía no le ofrece
  la versión.
- iPhone no cambia: la mínima de Configuración no rige en iOS (C-VERSION-MINIMA-POR-PLATAFORMA).
- Todos los países.

## Cómo comprobar

- Prueba: `apps/servidor/src/rutas/versionSola.test.ts` (en rojo si se quita la subida del reloj, si
  vuelven a contar las instalaciones de cero o nuestras cuentas, si Divoox o Merchant dejan de obligar,
  o si la mínima corta a alguien atrasado con un viaje o pedido en curso).
- Prueba: `scripts/tiendas/subidaAlCien.test.mjs` (subida siempre al 100 %, y las tres apps con la
  pantalla que espera y el módulo de Google Play).
- En vivo: la ruta pública de la versión de Driver dice la misma versión que Google Play, a más
  tardar media hora después de que tres conductores actualicen.

## Qué NO tocar

- No bajar `USUARIOS_PARA_VERSION_EN_TIENDA` a menos de tres (Richard lo bajó de cinco a tres el 21 dic
  2026): uno o dos celulares nuestros con una compilación de producción obligarían a todos a una
  versión que la tienda todavía no tiene.
- No quitar la espera del viaje en curso antes de forzar en Driver.
- No volver a contar instalaciones de cero: los revisores de Google llegan solos a tres personas.
- No asumir «al día» a quien no tiene teléfono registrado: sin permiso de avisos no hay fila.
- No sacar a Divoox ni a Merchant de `MINIMA_EN_MOMENTO_SEGURO` mientras quede gente con versiones que
  no saben esperar (todas las anteriores a la primera compilada con `AvisoVersionQueEspera`).
- No volver a subir con lanzamiento escalonado.
- Nunca baja una versión puesta a mano.

## 25 dic 2026: la mínima sube con aviso (C-MINIMA-CON-AVISO)

La «última» sigue subiendo al instante. La «mínima» ya no sube en la misma pasada: queda pendiente
ocho horas y sube solo si la mitad de quienes usan la app ya actualizó. Ver
`docs/candados/C-MINIMA-CON-AVISO.md`.

## 26 dic 2026: la mínima se exige solo en la puerta (C-ACTUALIZAR-COMO-LOS-GRANDES)

La mínima que sube el reloj es de rutina: no le quita ofertas a un conductor conectado. El reloj nunca
marca la crítica. Ver `docs/candados/C-ACTUALIZAR-COMO-LOS-GRANDES.md`.

## 30 dic 2026: en Driver la mínima empieza de madrugada (C-LO-NUEVO-EN-TU-APP)

El reloj la sube igual que siempre, pero a cada conductor le obliga desde las 3 a 5 a. m. de su ciudad. La
crítica no espera. Divoox y Merchant siguen igual. Ver `docs/candados/C-LO-NUEVO-EN-TU-APP.md`.
