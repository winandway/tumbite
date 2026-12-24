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

Revisó b6b99468d7, después efdb784746 y por último el rango entero b6b99468d7d..efdb7847465 (c8445ef78c y las uniones 2cb259d409 y 516e5732ac incluidas): APROBADO.

Contesta: revisor-calidad
Qué gana: los datos de la cuenta salen al proveedor solo con el permiso dado en la app, también desde la web.
Qué puede romper: sin ese permiso, lo de su cuenta se contesta en la web con respuestas fijas, menos conversadas.
¿Puede esperar a la 1.0?: No, es la regla final de datos de Gerencia.

Dictamen del auditor de tiendas (23 dic 2026) sobre efdb7847465: APTO, sin nada que frene. Falta verlo en un iPhone real.
