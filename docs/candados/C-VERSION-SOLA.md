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
3. Divoox y Merchant: sube la «última» (tarjeta y aviso al celular), la «mínima» no, porque su
   pantalla obligatoria no sabe esperar un pedido en curso.

## Cómo comprobar

- Prueba: `apps/servidor/src/rutas/versionSola.test.ts` (en rojo si se quita la subida del reloj).
- En vivo: la ruta pública de la versión de Driver dice la misma versión que Google Play, a más
  tardar media hora después de que tres conductores actualicen.

## Qué NO tocar

- No bajar `USUARIOS_PARA_VERSION_EN_TIENDA` a menos de tres (Richard lo bajó de cinco a tres el 21 dic
  2026): uno o dos celulares nuestros con una compilación de producción obligarían a todos a una
  versión que la tienda todavía no tiene.
- No quitar la espera del viaje en curso antes de forzar en Driver.
- Nunca baja una versión puesta a mano.
