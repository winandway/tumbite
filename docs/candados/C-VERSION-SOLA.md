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
  una versión que la tienda todavía no ofrecía. Ahora solo cuenta quien ACTUALIZÓ una instalación que
  ya tenía (su teléfono estaba registrado desde al menos un día antes): eso pasa solo desde Google
  Play. Tampoco cuentan las cuentas de windoce.com ni de divoox.com. El umbral sigue en tres. Medido el
  22 dic: Driver 0.1.169, 134 personas, de ellas 123 actualizaron; Divoox 0.1.106, ninguna.
- **Las Divoox y Merchant ya instaladas no saben esperar.** Su pantalla de versión pregunta sin sesión
  y la respuesta tiene caché público de cinco minutos: el servidor no sabe quién pregunta y no puede
  eximir a una persona. Por eso, en esas dos apps, la mínima sube solo en una pasada del reloj en la que
  ninguna persona con la app atrasada en Android tiene trabajo en curso: cliente, un viaje o envío
  abierto, un pedido de comida sin entregar o un viaje programado que sale en menos de dos horas;
  comercio, un pedido de su negocio por atender. Si alguien lo tiene, la «última» sube igual (tarjeta y
  aviso) y la mínima espera a la pasada siguiente (media hora). Lo abierto de hace más de doce horas no
  cuenta, para que un pedido abandonado no frene para siempre. Driver no espera: su app y el servidor ya
  dejan terminar lo que lleva.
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
- No sacar a Divoox ni a Merchant de `MINIMA_EN_MOMENTO_SEGURO` mientras quede gente con versiones que
  no saben esperar (todas las anteriores a la primera compilada con `AvisoVersionQueEspera`).
- No volver a subir con lanzamiento escalonado.
- Nunca baja una versión puesta a mano.
