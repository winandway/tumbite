# Privacidad: WhatsApp entre las formas de llamar del viaje (C-LLAMAR-OPCIONES)

Módulo: web
Tipo: normal
Autor: sesión de llamadas del viaje (Claude)
Ordenó: Richard
Cita: «un botón de WhatsApp que hace el llamado a WhatsApp y abre la aplicación… así como los mapas, cuando tocan el mapa, salen las opciones… Si uno falla, puede estar el otro… en Venezuela la gente está acostumbrada a comunicarse por WhatsApp.»
Commit: df9df7781d

## Qué se cambia

En la web solo cambia el párrafo «Llamar a su número» de la política de privacidad (`apps/panel/src/sitio/legales.ts`, español e inglés): suma que se puede abrir el chat de WhatsApp con ese número, que lo que pase en WhatsApp lo rige su propia política y que guardamos el toque de WhatsApp. En las apps, un solo botón «Llamar» abre la lista con «Llamar por la app», «Llamar a su número» y «WhatsApp», como la lista de mapas.

## Por qué

Richard lo pidió el 21 de diciembre de 2026: en Venezuela la gente se comunica por WhatsApp, el internet se cae y los mapas fallan, y el conductor necesita que el pasajero le diga dónde está. Solo 31 de 108 llamadas por la app se contestaron del 18 al 21 de diciembre.

## Riesgo y consecuencias

En la web, el riesgo es un texto legal incompleto: el candado C-PRIVACIDAD-LLAMADA-NUMERO de `legales.test.tsx` exige las frases de WhatsApp en los dos idiomas. En las apps, WhatsApp abre el chat y no la llamada (WhatsApp no deja que otra app la empiece); si no está instalado, el enlace oficial abre su página. No toca dinero ni el estado del viaje.

## Cómo se vuelve atrás

Desmarcar Venezuela en Configuración → «Llamar a su número» quita las tres opciones de fuera de la app al instante, sin compilar. El texto se vuelve atrás revirtiendo el commit por el tren, en unos minutos.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: la política dice la verdad sobre WhatsApp como tercera forma de llamar, en español e inglés, con su candado. En Venezuela, donde la gente ya usa WhatsApp y solo 31 de 108 llamadas por la app se contestaron, hay una salida más cuando falla el internet.
Qué puede romper: el servidor sigue aceptando `{}` de las apps viejas (cuenta como línea) y el viaje sin número conserva «Llamar por la app» directo. El riesgo real está en las apps, no en la web: «Llamar por la app» desde la lista cierra un Modal y abre el de la llamada en el mismo instante, y en iPhone eso puede dejar la segunda pantalla sin mostrarse. Hay que probarlo en un iPhone antes de compilar Divoox.
¿Puede esperar a la 1.0?: no. Richard lo ordenó en el chat y los usuarios de Venezuela lo necesitan ahora.
