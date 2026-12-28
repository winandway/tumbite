# Web pública de Divoox · la política dice qué se guarda de la hora y de quien recibe al camión, y quién lo ve

Módulo: web
Tipo: normal
Autor: desarrollador (rama fase-camiones-mudanza-fallos-28dic)
Ordenó: Richard
Cita: «autorizo romper el congelamiento de base, comun, app-divoox, app-driver, avisos, publicidad, registro, superadmin-armazon, superadmin-pantallas, web, docs y publicacion para construir Camiones, y ordeno cambiar el candado de los ocho íconos para que el cuarto cuadro sea Camiones y el de anuncios para permitir el banner «Contrata camiones» en el carrusel» (26 dic 2026, 19:52 UTC). Orden de Richard pasada por Gerencia el 27 dic 2026: nombre y teléfono de quien recibe al camión en la recogida y en la entrega, opcional, y el camionero lo ve solo después de aceptado el acuerdo.
Commit: b49d88a4e9e

## Qué se cambia

`apps/panel/src/sitio/legales.ts` y su prueba, en español e inglés. En el punto de las cargas publicadas se agregan la hora, el pin puesto a mano y el nombre y el teléfono de quien recibe; se dice que esos dos los ve solo el conductor contratado, desde que se acepta su acuerdo hasta que el flete queda pagado o se cancela; y que se borran con la cuenta. Nada más de la política cambia.

## Por qué

Se guardan datos nuevos, y uno es de otra persona. Sin este cambio la política callaría algo que hacemos.

## Riesgo y consecuencias

Es solo texto. Tiene que salir en la misma publicación que el servidor. Se le pide a quien publica que ponga esos datos solo si la persona está de acuerdo; no hay casilla ni paso extra.

Cuándo sale: después del visto del revisor y de staging, y solo con la palabra de Gerencia para el tren, cuando el primer flete real esté pagado y cerrado.

## Cómo se vuelve atrás

Revertir el commit por el tren, junto con el cambio del servidor.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: la política dice que se guardan la hora, el punto puesto en el mapa y el nombre y teléfono de quien recibe; que de los conductores solo ve esos dos el contratado, hasta que el flete queda pagado o se cancela; y que se borran con la cuenta.
Qué puede romper: en el funcionamiento, nada; es solo texto. Publicada sin el servidor, prometería algo que todavía no pasa.
¿Puede esperar a la 1.0?: no. Se guardan datos nuevos, algunos de otra persona, y la política tiene que decirlo desde el primer día.
Decisión del revisor de calidad: firmo b49d88a4e9e para la política, con la condición de que salga junto con su servidor y con la palabra de Gerencia.
