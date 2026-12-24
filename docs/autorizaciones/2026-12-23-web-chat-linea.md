# Autorización: web · el chat de la web lleva solo «Privacidad» y la política dice la regla nueva (commits 85ed55ad33, b6b99468d7, c8445ef78c, 2cb259d409, 516e5732ac y efdb784746)

Módulo: web
Tipo: normal
Autor: sesión «youthful-wilson» (rama fase-camila-web-linea-23dic)
Ordenó: Gerencia
Cita: «en la web se quita "Prefiero que me atienda una persona", queda solo "Privacidad"; dentro del iPhone, "sí" explícito»; y después: «Aplica la misma regla en la web del navegador (paso B): se contesta a todos, también a quien dijo que no.»
Commit: efdb784746

## Qué se cambia

Debajo de la casilla del chat queda la línea con el enlace «Privacidad», sin «Prefiero que me atienda una persona». Dentro del iPhone el chat pide un «sí» explícito. La política y las guías, en español e inglés, dicen que por WhatsApp, por correo y en el navegador se contesta a todos, qué recibe el proveedor en cada caso y cómo pedir una persona.

## Por qué

Es una orden de Richard del 23 de diciembre: a todo el que pida soporte se le contesta. Dentro de las apps el permiso sigue siendo explícito en iPhone y el «no» sigue valiendo, porque es la condición del auditor de tiendas.

## Riesgo y consecuencias

Quien prefiera una persona lo escribe en vez de tocar un enlace. No toca dinero ni otras pantallas de la web.

## Cómo se vuelve atrás

Se revierte la rama entera, junto con la política que va en el mismo cambio, y se publica por el tren. No hay cambios en la base.

## Respuesta del dueño

Revisó b6b99468d7, después efdb784746 y por último el rango entero b6b99468d7d..efdb7847465 (c8445ef78c y las uniones 2cb259d409 y 516e5732ac incluidas): APROBADO.

Contesta: revisor-calidad
Qué gana: el chat de la web contesta a todos sin muro y la política dice lo mismo que hace el servidor.
Qué puede romper: la línea bajo la casilla anuncia más datos de los que ahora se envían.
¿Puede esperar a la 1.0?: No, la política publicada tiene que salir junto con el código.

Dictamen del auditor de tiendas (23 dic 2026) sobre efdb7847465: APTO, sin nada que frene. Falta verlo en un iPhone real.
