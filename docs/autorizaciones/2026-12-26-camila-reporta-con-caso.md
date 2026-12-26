# Camila: cuando dice «lo reporto», abre un caso de verdad y da su número

Módulo: camila
Tipo: normal
Autor: desarrollo de Camila (sesión fase-camila-reporta-caso-26dic)
Ordenó: Richard
Cita: «autorizo romper el congelamiento de camila para quitar el permiso de IA, el aprendizaje y que lo reporto abra un caso» (escrito por Richard en el chat de control de Gerencia, 26 dic 2026 hacia las 04:29 UTC; lo transmitió Gerencia textual). Antes había contestado «Acepto» (botón, mismo chat, 26 dic 2026) a esta pregunta de Gerencia: «…¿Construyo que siempre abra un caso de verdad, para que nadie quede sin respuesta?». Este papel cubre solo la tercera parte de esa frase: que «lo reporto» abra un caso.
Commit:

## Qué se cambia

Todos los países, todos los canales (WhatsApp, web, apps y correo). Candado C-CAMILA-REPORTA-CON-CASO. Ficha: `docs/investigaciones-rea/2026-12-26-camila-reporta-con-caso.md`.

- Un archivo nuevo, `apps/servidor/src/camila/reportaConCaso.ts`: un guardián que mira el texto final de cada respuesta de Camila. Si promete reportar, pasar o escalar algo al equipo, o que una persona va a responder, abre un caso en ese mismo paso (motivo `reporte`) y agrega al final el número del caso. Si ya había un caso abierto, anota ahí el problema nuevo y da ese número.
- Si el caso no se pudo abrir, la frase que promete se quita; si no queda nada, Camila dice que no pudo anotarlo y pide escribir de nuevo en unos minutos.
- `cerebro.ts`: las cinco salidas de `recibirMensaje` pasan por el guardián, «¿cómo va mi caso?» conoce también estos casos, y en la pasada del reloj una promesa no sale. `cierreCasos.ts`: el caso con número entregado no se cierra por falta de noticias mientras el equipo no haya escrito. `consultaRevision.ts` (fuera del módulo): los casos `reporte` entran a la segunda revisión de Gerencia. `rafaga.ts`: la comprobación de «ya lo dije» acepta comparar solo el comienzo del texto (el texto fijo ahora puede llevar el renglón del número). `memoria.ts`: un ajuste nuevo, `reportaConCaso`, encendido de fábrica, guardado en el mismo JSON de configuración de Camila.
- `rutas/camila.ts`: la bandeja y la conversación devuelven el número de cada caso, y los ajustes aceptan el interruptor.
- Panel `SuperCamila.tsx`: el número a la vista en la bandeja y en la conversación, el motivo nuevo dicho en palabras en español y en inglés, y el interruptor en Ajustes.
- No hay tabla, columna ni índice nuevo. No hay llamada nueva al modelo ni dato nuevo que salga al proveedor.
- Dos pruebas que comparaban un texto fijo entero cambiaron a propósito, porque ese texto promete y ahora lleva su número: el correo en chino de Flex (`chinoFlex.test.ts`) y el reclamo de dinero (`examenAceptacion.test.ts`). Ninguna prueba se borró ni se saltó.

## Por qué

La auditoría de solo lectura del 26 dic 2026 encontró que Camila le dijo cuatro veces a un conductor de Valencia «lo reporto al equipo técnico» sin abrir reporte ni caso. En esa semana pasó con cuatro personas, en quince mensajes. En producción hay hoy dos conductores con un ticket abierto sin respuesta del equipo desde el 25 dic (uno de Valencia y uno de Guacara). Una promesa de soporte que no deja nada escrito es una persona que queda sin respuesta, y eso le puede volver a pasar a cualquiera en cualquier país.

## Riesgo y consecuencias

- Más casos abiertos en la bandeja del equipo: cada promesa es ahora un caso que alguien tiene que contestar y cerrar. Es el efecto buscado. No se cierran por falta de noticias mientras el equipo no haya contestado. También abre caso la respuesta fija para afiliar un comercio, que dice que una persona lo contacta: esa promesa es real.
- Un falso positivo abriría un caso de más; un falso negativo dejaría pasar una promesa como hoy. Las frases están probadas una por una (las que prometen y las que no), en tres idiomas, incluidas las que encontró el dueño en su primera revisión (devuelto dos veces, con ocho hallazgos y luego tres, todos corregidos).
- Escrituras: como mucho un caso más por turno (y el contador diario de correos al equipo que ya escribía la apertura de un caso). Medido en su prueba: tres filas en el peor turno, con tope de dieciséis. Lecturas: una por llave para ver si ya hay caso abierto, y solo cuando hay promesa.
- No toca dinero, saldos, cobros, verificación de identidad ni la regla de no decir «asistente virtual». No cambia qué datos van al modelo.

## Cómo se vuelve atrás

En «Camila · Soporte», Ajustes, se apaga «Abrir un caso con número cuando Camila promete reportar» y se guarda: desde ese momento Camila contesta como antes, sin publicar nada. Para quitar el código, se revierte el cambio en un tren; no hay nada que deshacer en la base.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: cuando Camila promete reportar, queda un caso abierto con número que el equipo ve y que no se cierra solo antes de que el equipo conteste; la auditoría del 26 dic halló quince mensajes de cuatro personas en una semana sin nada detrás.
Qué puede romper: habrá más casos que atender, y alguna promesa dicha de forma no prevista, sobre todo después de un «cuando» o un «si» en la misma frase, puede salir todavía sin caso; se apaga desde Ajustes, no toca dinero y no hace llamadas nuevas al modelo.
¿Puede esperar a la 1.0?: No. Hay conductores que hoy quedan sin respuesta.
