# Web pública de Divoox · la política dice que el conductor de camión ve solo el sector hasta que el cliente acepta

Módulo: web
Tipo: normal
Autor: desarrollador (rama fase-camiones-solo-sector-27dic)
Ordenó: Richard
Cita: «autorizo romper el congelamiento de base, comun, app-divoox, app-driver, avisos, publicidad, registro, superadmin-armazon, superadmin-pantallas, web, docs y publicacion para construir Camiones, y ordeno cambiar el candado de los ocho íconos para que el cuarto cuadro sea Camiones y el de anuncios para permitir el banner «Contrata camiones» en el carrusel» (26 dic 2026, 19:52 UTC). Decisión de Richard con botón, pasada por Gerencia el 27 dic 2026 hacia las 21:25 UTC: «en Camiones, ANTES del acuerdo el conductor ve solo el sector y la distancia; la dirección exacta aparece cuando los dos aceptan».
Commit: 4eaf1b2b9e8

## Qué se cambia

`apps/panel/src/sitio/legales.ts` y su prueba, en español e inglés. En el punto de las cargas publicadas, la frase que decía que los conductores ven los lugares «tal como los escribiste» pasa a decir que ven el sector o la ciudad y la distancia, que sí leen lo que el cliente escriba en «qué llevas» o en el chat, y que la dirección exacta la ve solo el conductor contratado, desde que se acepta su acuerdo. Nada más de la política cambia.

## Por qué

El servidor deja de mandar la dirección antes del acuerdo (C-CAMIONES-SOLO-SECTOR). Sin este cambio la política diría algo falso.

## Riesgo y consecuencias

Es solo texto. Tiene que salir en la misma publicación que el servidor: si saliera antes, prometería algo que todavía no pasa.

Límite aceptado por Gerencia (27 dic 2026): si el cliente escribe su dirección en «qué llevas» o en el chat, el conductor la lee antes del acuerdo. Ese texto libre no se tapa, y la política lo dice.

Cuándo sale: después del visto del revisor y de staging, y solo con la palabra de Gerencia para el tren, cuando el primer flete real esté pagado y cerrado.

## Cómo se vuelve atrás

Revertir el commit por el tren, junto con el cambio del servidor.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: la política dice lo que hace el sistema. Antes del acuerdo, sector y distancia; la dirección exacta, solo para el contratado; y el texto libre sí se lee.
Qué puede romper: es solo texto. El riesgo es publicarlo sin el servidor, porque prometería algo que no pasa. Los avisos ya enviados conservan la dirección hasta que se borran a los 30 días, y la política lo dice.
¿Puede esperar a la 1.0?: no. Acompaña un cambio que ordenó Richard y tiene que salir con él.
Decisión del revisor de calidad: firmo 4eaf1b2b9e8 para la política, con la condición de que salga junto con 2dbe4755302 y con la palabra de Gerencia.
