# Web pública de Divoox · Camiones en la política de privacidad y sus dos guías de Docs

Módulo: web
Tipo: normal
Autor: desarrollador (rama fase-camiones-clasificados)
Ordenó: Richard
Cita: «autorizo romper el congelamiento de base, comun, app-divoox, app-driver, avisos, publicidad, registro, superadmin-armazon, superadmin-pantallas, web, docs y publicacion para construir Camiones, y ordeno cambiar el candado de los ocho íconos para que el cuarto cuadro sea Camiones y el de anuncios para permitir el banner «Contrata camiones» en el carrusel» — escrito por Richard en el chat de control de Gerencia el 26 de diciembre de 2026, a las 19:52 UTC, y pasado a esta sesión por Gerencia.
Commit: f64ca61fdc3, eaf3daeeae6, d0ff48c58ed, c95f43c604c, 5059b301888

## Qué se cambia

En el módulo: `apps/panel/src/sitio/legales.ts` y su prueba. La política de privacidad nombra el chat de Camiones donde ya nombraba los demás chats (quién lo lee y que no muestra el número de nadie), y dice que el aviso de un camión se puede reportar y qué pasa al bloquear a alguien. En español e inglés. No cambia ningún otro punto de la política.

Segundo cambio en el módulo (commit 5059b301888): un párrafo «Camiones» en español e inglés. Dice que las fotos del camión las ve cualquiera que mire ese camión, que los documentos del viaje solo los ven el cliente y el conductor que contrató, y cuándo se borran: 30 días después de entregar, 7 después de cancelarse y 90 como máximo, salvo que haya una disputa o un problema abierto. La prueba compara esos números con los del servidor (`DIAS_DOCUMENTOS`).

En Docs, que está fuera del módulo: dos archivos nuevos, `apps/panel/src/sitio/docs/camiones.ts` (las dos guías, en español e inglés) y `apps/panel/src/sitio/docs/camiones.test.ts` (su prueba), y ocho líneas en `apps/panel/src/sitio/docs/guias.ts` que las suman a las secciones «Pedir» y «Repartidores». Las guías nacen SIN publicar (`CAMIONES_PUBLICADA = false`): no aparecen en Docs, ni en el buscador, ni en el mapa del sitio hasta que existan sus capturas reales. No cambia la portada, el pie, el menú ni ningún texto de las páginas que ya existen.

## Por qué

La regla del proyecto dice que toda función nueva visible para clientes y terceros lleva su guía en Docs, en los dos idiomas y con capturas, y que una función no está hecha hasta que la persona final la puede usar y entender. Camiones es una función nueva completa (cliente y Driver). El revisor de calidad devolvió la rama el 26 de diciembre de 2026, entre otras cosas, porque faltaba esta guía.

## Riesgo y consecuencias

La política queda más completa: nombra un chat que la app va a tener. Decirlo antes de encender Camiones no promete nada, porque Camiones solo sale en las ciudades encendidas. Lo que falta con esto a medias es que las tiendas piden que la política cubra cada chat de la app.

De las guías, bajo mientras el interruptor esté apagado: el cambio suma dos entradas a una lista y no toca lo que ya se sirve. La prueba `camiones.test.ts` exige que las guías se publiquen solo cuando existen todas sus capturas en los dos idiomas, que la del cliente no hable de la comisión y que la versión en inglés sea la de una persona en Estados Unidos que contrata en Venezuela. Si saliera mal, el efecto sería una guía de más o de menos en Docs; no toca pedidos, cobros ni cuentas.

## Cómo se vuelve atrás

Revertir el commit por el tren, alrededor de una hora. Mientras tanto basta con dejar `CAMIONES_PUBLICADA` en falso: las guías no se ven.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: la política de privacidad nombra el chat de Camiones y dice que se puede reportar y bloquear, en español e inglés, con fecha del 26 de diciembre. Las tiendas piden que la política cubra cada chat de la app.
Qué puede romper: solo el texto de la política. Si no coincidiera con Camiones, la política diría algo falso; hoy coincide en que el chat lo ven las dos personas, el equipo solo si alguien reporta, y se borra con la cuenta. Camiones sigue apagado en producción, así que la política nombra algo que todavía no se ve.
¿Puede esperar a la 1.0?: no. La política tiene que salir junto con el chat, y Camiones se está construyendo ya por orden de Richard: no puede encenderse ni ir a las tiendas sin ella.
Decisión del revisor de calidad: apruebo el cambio de legales.ts y su prueba, para Camiones. No autoriza encender Camiones en producción.
