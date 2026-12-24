# Autorización: camila · Camila contesta con la IA por WhatsApp y correo sin pedir permiso (commits 3fe7659f1e, 93d67ef7bb, ac89427499, a1866705d6, e9a85bdf51, 4be160b728, 56bb51d638, 2bb569a550 y 600aa6eeff)

Módulo: camila
Tipo: normal
Autor: sesión «youthful-wilson» (rama fase-camila-sin-permiso-23dic)
Ordenó: Gerencia
Cita: «ORDEN DE RICHARD, va primero. Camila contesta completa a todos, sin pedir permiso de IA. […] "no tenemos necesidad de estarle preguntando a nadie si firmó, si no firmó… todo el que nos pregunte cosas le vamos a responder con la IA".» Y después, el mismo 23 dic, sobre quien tiene un «no» guardado: «No hay nadie que no le respondamos. A todo el que sea le vamos a responder».
Commit: 600aa6eeff

## Qué se cambia

Por WhatsApp y por correo todos reciben la respuesta del modelo, sin aviso y sin pregunta: quien nunca contestó el permiso de IA, quien lo contestó con un texto anterior y quien tiene un «no» guardado. No se guarda ningún «sí», y el «no» no se borra ni se cambia: vale en el chat de las apps y de la web, donde contesta una persona. A quien tiene un «no», al proveedor le va solo lo que escribe ahora (el mensaje y su ráfaga): ni la ficha de su cuenta, ni el resumen, ni los reportes, ni el historial, ni las capturas, ni el resultado de una herramienta. A quien tiene cuenta y no dio (o venció) su permiso en la app le van además sus propios mensajes de WhatsApp y correo, y de los nuestros solo los que consta que no llevan datos; el nombre, el país, la ciudad, el papel, los casos, el resumen y lo que devuelven las herramientas van solo con el permiso vigente dado en la app. Lo de su cuenta lo contesta el código o el equipo: la pregunta puede pasar por el proveedor, que solo dice de qué dato se trata (una lista cerrada); el dato, no. Un caso abierto en la web se clasifica solo con el mensaje que lo abrió. Retirar el permiso vale desde ese momento, también para el WhatsApp que esperaba su turno. Las citas de correo sin «>» se cortan, sin perder lo que la persona cuenta con sus palabras. Un correo sin confirmar no recibe el número ni el estado de un caso. Al retomar un caso sin el permiso de la app no viaja lo que escribió en la web, salvo que el caso siga en la web. Quien pide una persona pasa al equipo, también en medio de un formulario o mientras se piden sus documentos. El permiso de dentro de las apps queda aparte: un «sí» de la web ya no abre la IA en el chat de Driver ni en un caso abierto desde una app, y lo escrito en la app sin permiso no viaja al proveedor cuando la persona escribe por otro canal; tampoco dentro de un fallo reportado (van solo su número y su estado si no consta que nació en un canal permitido), de un reporte a medias ni de una respuesta de Camila que lo repita. Una página de divoox.com abierta dentro del iPhone o iPad cuenta como la app; en Android sigue como la web, con su línea. Los casos que quedaron abiertos por falta de permiso los retoma la pasada que ya existe, con sus mismos límites.

## Por qué

Es una orden de Richard del 23 de diciembre. La separación por canal es la condición del auditor de tiendas: Apple exige un permiso explícito y Google Play un aviso con consentimiento dentro de la app.

## Riesgo y consecuencias

Lo que escribe por WhatsApp o por correo quien dijo que no en la app o en la web ahora sí se procesa con el proveedor de IA, sin datos de su cuenta; es decisión de Richard, con la condición del auditor de tiendas, y la política lo dice. A quien dijo que no Camila le contesta sin recordar lo anterior, y una repregunta corta puede quedarse sin contexto. A quien no dio el permiso en la app (hoy, todos los de la app de clientes, que no lo pide) le contesta sin usar su nombre ni su ciudad, y las preguntas por un pago, un pedido o una deuda pasan al equipo a la primera: puede subir el número de casos. Sube el uso del modelo por WhatsApp, dentro del mismo tope diario de siempre: al alcanzarse, Camila sigue sin IA y el equipo recibe el aviso. Quien aceptó solo en la web vuelve a ser atendido por una persona dentro de Driver hasta que conteste el aviso de la app. A quien no dio su permiso en la app, Camila ya no le recuerda por correo lo que escribió en la app. En la página abierta dentro del iPhone (hoy solo en pruebas internas) contesta una persona hasta que ese chat haga la pregunta explícita, que es el paso siguiente. No toca dinero, no borra nada y no cambia modelos ni topes.

## Cómo se vuelve atrás

Se revierten los nueve commits juntos y se publica por el tren. Revertir desde a1866705d6 vuelve a respetar el «no» en WhatsApp y correo, con su política; nunca solo los últimos (e9a85bdf51, 4be160b728, 56bb51d638, 2bb569a550 y 600aa6eeff): mandaría datos de la cuenta sin permiso. No hay cambios en la base: las versiones nuevas del permiso solo son texto. Al revertir, un «sí» explícito guardado con el sitio (`/app` o `/web`) no se reconocería y habría que volver a pedirlo.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: Todos reciben respuesta por WhatsApp y correo; los datos de la cuenta salen solo con el permiso de la app; se cierran fugas de hoy (un «sí» de la web abría la IA en Driver y en casos de app) y el «no» de Driver vale también en la ficha recién enlazada.
Qué puede romper: Más casos al equipo, incluidas preguntas sencillas que el código no reconoce; en correos con citas poco comunes puede quedar un trozo citado o perderse un relato que parezca encabezado de cita; más gasto de IA dentro del mismo tope.
¿Puede esperar a la 1.0?: no. Corrige cómo se respeta el permiso que exigen las tiendas y cumple la orden de Richard del 23 dic.
