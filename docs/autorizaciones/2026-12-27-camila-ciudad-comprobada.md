# Autorización para tocar un módulo congelado

Módulo: camila
Tipo: normal
Autor: desarrollador (sesión de la arquitectura de Camila)
Ordenó: Richard (27 dic 2026, hacia las 21:00 UTC; pasada por Gerencia)
Cita: «Autorizo», con su toque, a la pregunta: «¿Autorizas romper el congelamiento de camila para que Camila compruebe en la base lo que dice de una ciudad y sus servicios antes de enviarlo, y que no repita sus respuestas viejas falsas?»
Commit: 116aee061106f31c4822da7d097fba571cee275c

## Qué se cambia

Antes de enviar una respuesta, Camila compara con la base lo que dice de una ciudad o de sus servicios. Si lo contradice, esa frase se cambia por lo que dice la base; el resto sale igual. Lo mismo se hace con sus frases viejas antes de que el modelo las vuelva a leer. Donde solo hay un servicio, como Camiones, su lista lo dice.

Tampoco manda a «deslizar para conectarse» a un conductor que en su zona de trabajo no tiene nada que conectar: lo lee de la base con las mismas piezas con que Driver dibuja sus tarjetas, y le dice eso en su lugar. No hay textos fijos por ciudad: si la base abre un servicio, cambia solo.

Lo que esta autorización no cubre y no se toca: notas de voz, quién abrió una foto, avisos de problemas y retomar a quien quedó sin respuesta.

Archivos: `apps/servidor/src/camila/ciudadComprobada.ts` (nuevo), `barraDeConectarse.ts` (nuevo), `dondeFunciona.ts`, `cerebro.ts`, `herramientas.ts` y `ticketsCamila.ts`.

## Por qué

Camila les dijo a conductores aprobados de una ciudad abierta que allá no había servicio, y al menos uno contestó que por eso no se conectaba. Se le dio la lista de la base y se le prohibió negarla, y lo repitió porque leía su propia frase vieja en la conversación. Además, a un conductor aprobado cuya ciudad de trabajo solo tenía Ambulancia y Camiones (Moto se abrió allí ese mismo día, 21:10 UTC) le dijo dos veces que deslizara una barra que su pantalla no dibuja.

## Riesgo y consecuencias

Riesgo medio. Toca toda respuesta de Camila antes de salir: si reconociera mal una frase correcta, la cambiaría por el dato de la ciudad. Se probó en seco, solo leyendo, sobre todas sus respuestas desde el 14 de diciembre, y se leyó cada cambio (la de la barra se pasó aparte, también solo leyendo, sobre las respuestas de esos días que hablan de conectarse: se leyeron una por una las formas distintas que cambiaría). Reconoce formas de decirlo, no intenciones: puede escaparse alguna manera de negar, y puede cambiar alguna frase correcta que no esté en las pruebas. La parte de la barra solo lee la base cuando el texto manda a conectarse; si no la puede leer, el texto sale como estaba. No toca tablas, dinero ni permisos, y no hace otra llamada al modelo.

## Cómo se vuelve atrás

Revertir este cambio por el tren. No hay datos que deshacer.

## Respuesta del dueño

Contesta: revisor-calidad, dueño del módulo camila (27 dic 2026). Aprobado sobre 116aee061106f31c4822da7d097fba571cee275c. La cita cubre lo de las ciudades; la barra cabe al límite, porque la pregunta habla de la ciudad y sus servicios y no nombra la barra: conviene que Gerencia lo confirme.
Qué gana: Camila ya no dice que una ciudad abierta está cerrada ni repite sus frases viejas, y no manda a deslizar una barra donde la zona del conductor no tiene nada que conectar.
Qué puede romper: reconoce formas de decirlo, así que alguna frase puede cambiar mal o escaparse. En la barra, una condición pegada a ella («cuando pagues la comisión, desliza…») sale junto con ella y esa persona no lee lo de su comisión; «desliza para ver cómo conectar tu banco» se cambia sin deber; «tocas «Conectarse» y ya» se escapa. Falta comprobarlo en producción.
¿Puede esperar a la 1.0?: No. Hay conductores a quienes se les dijo que su ciudad no tenía servicio, o que deslizaran una barra que no tienen.
