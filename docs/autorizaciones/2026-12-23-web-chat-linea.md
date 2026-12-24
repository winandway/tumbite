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

Revisó b6b99468d7 y lo aprobó con dos detalles menores. Lo posterior no pasó por su revisión: c8445ef78c corrige esos dos detalles y 2cb259d409 y 516e5732ac unen las últimas versiones del paso A; donde chocaban (la política, sus pruebas y las guías) se combinaron los dos textos. efdb784746 aplica la regla final de datos de Gerencia (23 dic): también en la web, los datos de la cuenta van al proveedor solo con el permiso vigente dado en la app, y la política lo dice.

Contesta: revisor-calidad
Qué gana: El chat de la web distingue mejor entre navegador y app, sin poner muro a quien llega desde Instagram, Facebook o Google, y la política y las guías dicen lo que el código hace.
Qué puede romper: El permiso o la línea informativa dependen ahora del agente del navegador; si un visor cambia ese texto, se mostraría la versión equivocada.
¿Puede esperar a la 1.0?: No, porque la web no debe publicarse con el permiso mal puesto en las páginas que abren las apps.
