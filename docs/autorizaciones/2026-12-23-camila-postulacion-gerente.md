# Autorización: camila · Camila ya no toma postulaciones a Gerente de Zona (commits 5e614cb183 y 76228e10db)

Módulo: camila
Tipo: normal
Autor: sesión «sesión persistente» (rama fase-gerente-camila-23dic)
Ordenó: Gerencia
Cita: «Richard dijo que la postulación "es un formulario que está en la página", así que Camila deja de llenarla en todos los canales y contesta con el enlace completo https://divoox.com/zone-managers, sin ofrecerla nunca por su cuenta. Quien tenga una a medias la puede terminar.»
Commit: 76228e10db

## Qué se cambia

En formulario.ts, a «quiero ser Gerente de Zona» Camila ya no empieza las preguntas: contesta con la página donde está el formulario. Siguen igual dos respuestas: «Ya eres Gerente de Zona» y «Ya recibimos tu postulación». Quien tenía una postulación a medias la termina como antes. El reconocimiento de la frase es más preciso (76228e10db): el enlace sale cuando la persona lo pide para sí («quiero ser el nuevo gerente», «cómo me postulo a Gerente», «I want to be a Zone Manager») y no cuando solo habla de su Gerente («quién va a ser el gerente de mi zona», «puede ser que el gerente no me contesta»). En herramientas.ts, al preguntar por «mi equipo» sin tener uno, deja de ofrecer el puesto. En cerebro.ts, sus instrucciones suman una regla: nunca ofrecerlo y, si se lo piden, mandar a la página. La guía pública «Completa tus datos con Camila» deja de enseñarlo, en español y en inglés, y salen sus dos capturas.

## Por qué

Richard ordenó el 23 de diciembre que la postulación viva solo en la página, porque el Gerente es un socio que aporta capital y se elige por medio de entrevistas. Desde el 1 de diciembre Camila tomaba la postulación completa por conversación, a cualquiera que escribiera la frase en la app, la web o WhatsApp. Si esto queda, el botón sale de las apps pero la postulación sigue abierta por el chat.

## Riesgo y consecuencias

Lo peor que puede pasar es que a alguien que pregunta otra cosa sobre su Gerente le llegue el enlace de la página. Hay pruebas para cinco frases parecidas. No toca dinero, cuentas ni postulaciones guardadas. No borra nada. Por correo no hay respuesta fija: ahí depende de que el modelo siga su instrucción, igual que las demás reglas.

## Cómo se vuelve atrás

Se revierten los commits 76228e10db y 5e614cb183 y se publica por el tren. Tarda minutos. Al revertir, Camila vuelve a tomar postulaciones por conversación.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: la orden de Richard queda cumplida también por el chat. A «quiero ser Gerente de Zona» Camila contesta con la página, no guarda datos ni avisa al equipo, deja de ofrecer el puesto en «mi equipo» y quien tenía una postulación a medias la termina.
Qué puede romper: a quien pregunta por su Gerente con «ser gerente» dentro de la frase («quién va a ser el gerente de mi zona», «debe ser el gerente quien me aprueba») le llega el formulario en vez de su respuesta; antes a esa persona se le empezaba la postulación, así que no empeora, y queda por afinar. Otras frases («I want to be a Zone Manager», «quiero hacerme gerente», «quiero ser el nuevo gerente», el chino y el correo) no tienen respuesta fija y dependen de que el modelo siga su regla.
¿Puede esperar a la 1.0?: No, porque mientras Camila tome postulaciones por conversación, lo que Richard ordenó cerrar sigue abierto en la app, la web y WhatsApp.
