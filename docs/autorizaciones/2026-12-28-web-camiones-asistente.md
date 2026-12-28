# Web pública de Divoox · la política dice qué se guarda de las fotos de la carga, los ayudantes, el ascensor y el tipo de camión, quién lo ve y cuándo se borra

Módulo: web
Tipo: normal
Autor: desarrollador (rama fase-camiones-asistente-28dic)
Ordenó: Richard
Cita: «autorizo romper el congelamiento de base, comun, app-divoox, app-driver, avisos, publicidad, registro, superadmin-armazon, superadmin-pantallas, web, docs y publicacion para construir Camiones, y ordeno cambiar el candado de los ocho íconos para que el cuarto cuadro sea Camiones y el de anuncios para permitir el banner «Contrata camiones» en el carrusel» (26 dic 2026, 19:52 UTC). Lámina del pedido en cuatro preguntas, aprobada por Richard el 27 dic 2026 («Sí, así») y pasada por Gerencia ese día.
Commit: 7c5444b7c51

## Qué se cambia

`apps/panel/src/sitio/legales.ts` y su prueba, en español e inglés. En el punto de las cargas publicadas se agregan los ayudantes, el ascensor, el tipo de camión y las fotos de lo que se lleva; se dice qué conductores ven las fotos y en qué plazos se borran. Nada más de la política cambia.

## Por qué

Se guardan datos nuevos, entre ellos fotos. Sin este cambio la política callaría algo que hacemos.

## Riesgo y consecuencias

Es solo texto. Tiene que salir en la misma publicación que el servidor. Límite: nadie revisa si una foto muestra un teléfono o una dirección.

Cuándo sale: después del visto del revisor y de staging, y solo con la palabra de Gerencia para el tren, cuando el primer flete real esté pagado y cerrado.

## Cómo se vuelve atrás

Revertir el commit por el tren, junto con el cambio del servidor.

## Respuesta del dueño

Contesta: (falta: la escribe el revisor de calidad)
