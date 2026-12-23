# Autorización: camila · Camila contesta con la IA por WhatsApp y correo sin pedir permiso (commits 3fe7659f1e, 93d67ef7bb y ac89427499)

Módulo: camila
Tipo: normal
Autor: sesión «youthful-wilson» (rama fase-camila-sin-permiso-23dic)
Ordenó: Gerencia
Cita: «ORDEN DE RICHARD, va primero. Camila contesta completa a todos, sin pedir permiso de IA. […] "no tenemos necesidad de estarle preguntando a nadie si firmó, si no firmó… todo el que nos pregunte cosas le vamos a responder con la IA".»
Commit: ac89427499

## Qué se cambia

Por WhatsApp y por correo, quien nunca contestó el permiso de IA (o lo contestó con un texto anterior) recibe la respuesta del modelo, sin aviso y sin pregunta, y no se le guarda ningún «sí». Un «no» guardado se respeta en los dos canales. El permiso de dentro de las apps queda aparte: un «sí» de la web ya no abre la IA en el chat de Driver ni en un caso abierto desde una app, y lo escrito en la app sin permiso no viaja al proveedor cuando la persona escribe por otro canal. Una página de divoox.com abierta dentro del iPhone o iPad cuenta como la app; en Android sigue como la web, con su línea. Los casos que quedaron abiertos por falta de permiso los retoma la pasada que ya existe, con sus mismos límites.

## Por qué

Es una orden de Richard del 23 de diciembre. La separación por canal es la condición del auditor de tiendas: Apple exige un permiso explícito y Google Play un aviso con consentimiento dentro de la app.

## Riesgo y consecuencias

Sube el uso del modelo por WhatsApp, dentro del mismo tope diario de siempre: al alcanzarse, Camila sigue sin IA y el equipo recibe el aviso. Quien aceptó solo en la web vuelve a ser atendido por una persona dentro de Driver hasta que conteste el aviso de la app. A quien no dio su permiso en la app, Camila ya no le recuerda por correo lo que escribió en la app. En la página abierta dentro del iPhone (hoy solo en pruebas internas) contesta una persona hasta que ese chat haga la pregunta explícita, que es el paso siguiente. No toca dinero, no borra nada y no cambia modelos ni topes.

## Cómo se vuelve atrás

Se revierte el commit y se publica por el tren. No hay cambios en la base: las versiones nuevas del permiso solo son texto. Al revertir, un «sí» explícito guardado con el sitio (`/app` o `/web`) no se reconocería y habría que volver a pedirlo.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: por WhatsApp y correo Camila contesta con la IA a quien nunca contestó el permiso, respeta el «no» guardado y no manda al proveedor lo escrito sin permiso en las apps, incluida la página abierta dentro del iPhone o iPad.
Qué puede romper: en esa página del iPhone quien no tiene permiso recibe un solo aviso y el equipo debe atender el caso; un celular en dos cuentas puede saltarse el «no» de una; un «sí» antiguo sin sitio vale solo en la web.
¿Puede esperar a la 1.0?: No, es orden directa de Richard del 23 dic y sale junto con su política.
