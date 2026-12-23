# Autorización: camila · Camila contesta con la IA por WhatsApp y correo sin pedir permiso (commits 3fe7659f1e, 93d67ef7bb, ac89427499 y a1866705d6)

Módulo: camila
Tipo: normal
Autor: sesión «youthful-wilson» (rama fase-camila-sin-permiso-23dic)
Ordenó: Gerencia
Cita: «ORDEN DE RICHARD, va primero. Camila contesta completa a todos, sin pedir permiso de IA. […] "no tenemos necesidad de estarle preguntando a nadie si firmó, si no firmó… todo el que nos pregunte cosas le vamos a responder con la IA".» Y después, el mismo 23 dic, sobre quien tiene un «no» guardado: «No hay nadie que no le respondamos. A todo el que sea le vamos a responder».
Commit: a1866705d6

## Qué se cambia

Por WhatsApp y por correo todos reciben la respuesta del modelo, sin aviso y sin pregunta: quien nunca contestó el permiso de IA, quien lo contestó con un texto anterior y quien tiene un «no» guardado. No se guarda ningún «sí», y el «no» no se borra ni se cambia: vale en el chat de las apps y de la web, donde contesta una persona. Quien pide una persona sigue pasando al equipo. El permiso de dentro de las apps queda aparte: un «sí» de la web ya no abre la IA en el chat de Driver ni en un caso abierto desde una app, y lo escrito en la app sin permiso no viaja al proveedor cuando la persona escribe por otro canal; tampoco dentro de un fallo reportado (van solo su número y su estado si no consta que nació en un canal permitido), de un reporte a medias ni de una respuesta de Camila que lo repita. Una página de divoox.com abierta dentro del iPhone o iPad cuenta como la app; en Android sigue como la web, con su línea. Los casos que quedaron abiertos por falta de permiso los retoma la pasada que ya existe, con sus mismos límites.

## Por qué

Es una orden de Richard del 23 de diciembre. La separación por canal es la condición del auditor de tiendas: Apple exige un permiso explícito y Google Play un aviso con consentimiento dentro de la app.

## Riesgo y consecuencias

Lo que escribe por WhatsApp o por correo quien dijo que no en la app o en la web ahora sí se procesa con el proveedor de IA; es decisión de Richard y la política lo dice. Sube el uso del modelo por WhatsApp, dentro del mismo tope diario de siempre: al alcanzarse, Camila sigue sin IA y el equipo recibe el aviso. Quien aceptó solo en la web vuelve a ser atendido por una persona dentro de Driver hasta que conteste el aviso de la app. A quien no dio su permiso en la app, Camila ya no le recuerda por correo lo que escribió en la app. En la página abierta dentro del iPhone (hoy solo en pruebas internas) contesta una persona hasta que ese chat haga la pregunta explícita, que es el paso siguiente. No toca dinero, no borra nada y no cambia modelos ni topes.

## Cómo se vuelve atrás

Se revierten los cuatro commits juntos y se publica por el tren. Revertir solo a1866705d6 vuelve a respetar el «no» en WhatsApp y correo, con su política. No hay cambios en la base: las versiones nuevas del permiso solo son texto. Al revertir, un «sí» explícito guardado con el sitio (`/app` o `/web`) no se reconocería y habría que volver a pedirlo.

## Respuesta del dueño

PENDIENTE DE NUEVA REVISIÓN: el cambio a1866705d6 es posterior a la revisión de ac89427499 y cambia la regla del «no». La contesta el dueño del módulo o su suplente, no el autor.

Contesta:
Qué gana:
Qué puede romper:
¿Puede esperar a la 1.0?:
