# Autorización: camila · en la web contesta a todos y la página abierta desde una app sigue la regla de la app (commits 85ed55ad33, b6b99468d7, c8445ef78c, 2cb259d409, 516e5732ac y efdb784746)

Módulo: camila
Tipo: normal
Autor: sesión «youthful-wilson» (rama fase-camila-web-linea-23dic)
Ordenó: Gerencia
Cita: «en la web se quita "Prefiero que me atienda una persona", queda solo "Privacidad"; dentro del iPhone, "sí" explícito»; y después: «Aplica la misma regla en la web del navegador (paso B): se contesta a todos, también a quien dijo que no.»
Commit: efdb784746

## Qué se cambia

En el navegador el modelo contesta también a quien tiene un «no» guardado, que no se borra: al proveedor le va solo lo que escribe ahora, y lo de su cuenta lo contesta el código o el equipo. Una página de divoox.com abierta desde una app cuenta como la app: en iPhone pide el permiso explícito, también en el servidor, y en Android respeta el «no». Las apps ya instaladas se reconocen por el agente de su visor. Decir «no quiero que me atienda la inteligencia artificial» es pedir una persona y abre su caso.

## Por qué

Es una orden de Richard del 23 de diciembre: a todo el que pida soporte se le contesta. Dentro de las apps el permiso sigue siendo explícito en iPhone y el «no» sigue valiendo, porque es la condición del auditor de tiendas.

## Riesgo y consecuencias

Sube el uso del modelo en la web, dentro del mismo tope diario. La marca de los visores llega con la próxima compilación de Divoox y Driver; hasta entonces decide el agente. No se probó en un teléfono real. No toca dinero, modelos ni topes.

## Cómo se vuelve atrás

Se revierte la rama entera, junto con la política que va en el mismo cambio, y se publica por el tren. No hay cambios en la base.

## Respuesta del dueño

Revisó b6b99468d7 y lo aprobó con dos detalles menores. Lo posterior no pasó por su revisión: c8445ef78c corrige esos dos detalles y 2cb259d409 y 516e5732ac unen las últimas versiones del paso A; donde chocaban (la política, sus pruebas y las guías) se combinaron los dos textos. efdb784746 aplica la regla final de datos de Gerencia (23 dic): también en la web, los datos de la cuenta van al proveedor solo con el permiso vigente dado en la app, y la política lo dice.

Contesta: revisor-calidad
Qué gana: La página que abre una app se reconoce también en las versiones ya instaladas, así que ahí vuelven a valer el permiso del iPhone y el «no»; y quejarse de una foto, un viaje o un cobro ya no se toma como pedir una persona.
Qué puede romper: Un navegador sin nombre propio en iPhone vería el permiso de más, y algunas formas de rechazar la inteligencia artificial pueden no abrir caso solas.
¿Puede esperar a la 1.0?: No, porque es una condición del auditor de tiendas y corrige que un «no» no se respetara dentro de la app.
