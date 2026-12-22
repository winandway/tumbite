# Autorización: web · fase-merchant-quitar-permiso-ia-22dic (commits b83937abb5 y dd2bfa7ac9)

Módulo: web
Tipo: normal
Autor: sesión «sesión persistente y Merchant» (rama fase-merchant-quitar-permiso-ia-22dic)
Ordenó: Gerencia
Cita: «No esperes los celulares para el auditor: pide ya el dictamen de la 0.1.41. Que revise todo menos la confirmación del teléfono de las cuentas de revisión.» El dictamen del auditor de tiendas (22 dic 2026) pide una forma de quitar el permiso de IA dentro de la app (Apple 5.1.1(ii)) y una frase en la política.
Commit: dd2bfa7ac9

## Qué se cambia

Solo la política de privacidad (apps/panel/src/sitio/legales.ts y su prueba). En el párrafo de las fotos del catálogo, en español y en inglés, se agrega una frase: si la persona dio su permiso, lo quita cuando quiera, en Divoox Merchant en «Más» y en el panel de comercios en «Productos». La fecha de la política sigue en el 22 de diciembre de 2026. No cambia ninguna otra página de la web.

## Por qué

El aviso del permiso promete que se puede cambiar de opinión, y no había dónde quitar un «sí». Apple 5.1.1(ii) pide una forma fácil de retirar el consentimiento; el auditor lo marcó como condición para iPhone y como riesgo en Android. El mismo cambio agrega el botón «Quitar mi permiso» en Merchant y en el panel (C-PERMISO-IA-COMERCIO-QUITAR). La política tiene que decir dónde se quita.

## Riesgo y consecuencias

Es texto. Lo peor que puede pasar es una frase mal escrita en la política en los dos idiomas. No toca clientes ni dinero, ni cómo se ve la portada o el pie. La prueba de la política exige la frase nueva en los dos idiomas.

## Cómo se vuelve atrás

Se revierte el cambio de legales.ts y su prueba y se publica por el tren. Tarda minutos. Si se revierte también el botón de quitar, hay que revertir los dos juntos para que la política no diga algo falso.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: la política de privacidad, en español e inglés, dice dónde se quita el permiso de leer fotos con inteligencia artificial, y ese botón existe de verdad en «Más» de Merchant y en «Productos» del panel, también justo después de dar el «sí».
Qué puede romper: en la web cambia solo una frase de la política (pruebas del sitio en verde); fuera del módulo, el panel y Merchant preguntan el permiso al servidor antes de cada lectura, y si esa consulta falla se vuelve a preguntar en vez de mandar la foto.
¿Puede esperar a la 1.0?: No, porque Apple 5.1.1(ii) pide una forma fácil de retirar el consentimiento y la ventana del permiso ya promete que se puede cambiar de opinión.
