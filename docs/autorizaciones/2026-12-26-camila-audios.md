# Camila escucha las notas de voz del soporte por WhatsApp

Módulo: camila
Tipo: normal
Autor: desarrollo de Camila (sesión fase-camila-audios-26dic)
Ordenó: Richard
Cita: «autorizo romper el congelamiento de camila y de web para que Camila escuche audios y la política de privacidad lo diga» (escrita por Richard en el chat de control de Gerencia el 26 dic 2026, hacia las 17:12 UTC; la transmitió Gerencia textual).
Commit:

## Qué se cambia

Todos los países. Acompaña a `2026-12-26-web-audios.md`.

- `apps/servidor/src/camila/percepcion/` (nuevo): la nota de voz que llega al soporte por WhatsApp se baja, se mira que sea un audio y cuánto dura, se pasa a texto y ese texto entra al hilo como mensaje de la persona, junto con lo demás que escribió. El archivo de audio no se guarda.
- Tabla nueva `camila_medios` en `schema.sql`: una fila por audio con su estado (transcrito, no llegó, no se descargó, no se transcribió, se entendió mal, sin voz, muy largo, formato, tope, apagado, solo personas). Se borra con la cuenta y sigue a la ficha cuando una anónima se une a una cuenta (`camila/memoria.ts`).
- El motor sale de una lista cerrada en código. El elegido es el del mismo proveedor que ya contesta el texto de Camila, con su misma llave prepago (decisión de Gerencia del 26 dic 2026): no se abre ninguna cuenta nueva. Llega APAGADO a producción: se enciende poniendo su nombre en el ajuste `CAMILA_ESCUCHA_MOTOR` del servidor. Gasto autorizado por Richard hacia las 02:03 UTC del 27 dic 2026, según lo transmitió Gerencia: «Si es con la API que ya tenemos, Flash 4.1, pues lógico que la autorizo». Es la misma cuenta, la misma llave y el mismo saldo prepago, pero el servicio de voz a texto de ese proveedor, no el modelo de texto que Richard nombró en su frase; Gerencia se lo aclaró a Richard en el chat el 27 dic 2026 a las 02:15 UTC: misma cuenta, misma llave y mismo saldo, pero servicio de voz, no Flash; y que si no lo quería así, lo dijera y no se encendía. Richard no ha objetado. Vale solo para ese motor; los otros dos de la lista no están autorizados y el código no los deja correr.
- El aviso de una nota de voz se contesta enseguida y el audio se atiende aparte (C-CAMILA-AUDIO-SIN-ESPERA, `percepcion/enCurso.ts`, tabla nueva `whatsapp_en_curso`, que se borra con la cuenta y no lleva nombre ni teléfono). Es parte de que Camila escuche audios: sin esto, uno lento se podía perder. Dos pasos (oír, 27 segundos como mucho; contestar), un solo dueño con reserva de tres minutos, y el reloj retoma lo cortado (`rutas/operacion.ts` y `rutas/interno.ts`, aparte de sus tareas). Plan aprobado por Gerencia el 27 dic 2026, solo para audio: los mensajes de texto siguen igual.
- Topes en código: cincuenta centavos de dólar al día, doce audios por persona al día, dos minutos por audio con el motor de fábrica.
- `whatsappEntrante.ts` y `whatsappMedia.ts`: el audio de soporte pasa por la escucha; la descarga dice por qué falló.
- `camila/cerebro.ts`: a quien manda solo audios que no se pudieron entender se le dice la causa (no llegó, muy largo, no se oye la voz) en vez de la frase única de antes.
- En las reglas fijas del modelo (`REGLAS_DE_MEDIOS`): cómo leer una nota de voz ya escrita, y que un comprobante en foto nunca confirma dinero. No contestar como si hubiera visto u oído un archivo que no abrió vive en `REGLA_DE_ARCHIVOS`, del arreglo de las fotos (`2026-12-27-camila-fotos-whatsapp.md`).
- Sin pantalla ni rutas nuevas del panel: las tres que había se sacaron de esta entrega por orden de Gerencia y quedan en otra rama. Se mide leyendo `camila_medios`.
- Docs (`apps/panel/src/sitio/docs/guias.ts`, es y en): la guía de soporte de Driver ya no dice que por WhatsApp no escuchamos audios.
- Ayuda interna del equipo (`ayudaInterna/guias.ts`, es y en): dos frases que decían que por WhatsApp no se escuchan audios. Lo señaló el dueño.
- Candado C-CAMILA-ESCUCHA y ficha de REA `docs/investigaciones-rea/2026-12-26-camila-audios.md`.

No entra aquí la lectura de fotos, de documentos ni de videos: no la cubre la cita. Vive en otra rama y espera su propia frase de Richard.

## Por qué

En los últimos treinta días llegaron por WhatsApp 31 notas de voz de 25 personas y ninguna se escuchó: a 15 se les pidió escribirlo, a 7 les contestó el modelo sin haber oído nada y a 5 no les contestó nadie en una hora. Después de 9 de esos 31 audios la persona no volvió a escribir. Muchos conductores hablan, no escriben.

## Riesgo y consecuencias

- Gasta dinero del saldo prepago del proveedor del texto: como mucho cincuenta centavos de dólar al día por el tope en código; con el volumen de hoy, menos de diez centavos al mes.
- El motor de fábrica nunca se ha llamado de verdad: la primera llamada real es la prueba en vivo. Si su respuesta no viene como dice su documentación, el audio queda como «no se transcribió» y la persona recibe la frase de mandarlo otra vez. Si falla la anotación en la base, el motor no se llama y el mensaje entra igual.
- Ese motor devuelve solo el texto, sin decir qué tan seguro está: con él no hay fragmentos dudosos marcados. Lo que oiga mal entra al hilo como si fuera cierto. La calidad con ruido de calle y con el habla de Venezuela está sin medir.
- Audios de más de dos minutos, o que no sean notas de voz, no se transcriben: la persona recibe la frase de mandarlo más corto.
- Un texto mandado justo después de un audio que tarde en transcribirse puede recibir su propia respuesta aparte (límite abierto, ficha de REA sección 8).
- Si el trabajo se corta mientras el motor transcribe, ese audio se puede pagar dos veces: no hay forma de saber si el motor lo cobró. Queda contado en el tope del día.
- La espera al motor es de quince segundos, y es una suposición: nadie ha medido cuánto tarda. Un audio cercano a los dos minutos podría no alcanzar y entonces la persona recibe la frase de mandarlo otra vez. Se mide con la nota de Richard antes de decir que funciona.
- Si el corte cae entre guardar la respuesta y mandarla, no se manda otra vez para no contestar dos veces; queda un caso para el equipo.
- Si un audio se corta en medio de un reporte de fallo a medias, al retomarlo Camila puede adelantar una de sus preguntas.
- El audio sale a un proveedor externo de inteligencia artificial. La política de privacidad lo dice en el mismo tren.
- La transcripción usa la misma cuenta y la misma llave que el texto, pero es otro servicio de ese proveedor, con su propio precio por hora de audio; no es el modelo de texto.
- Las pruebas usan un motor simulado. La batería completa pasó en la nube el 26 dic 2026 sobre 5a1bf67fd8f, antes de unir main; se repite sobre el commit final.

## Cómo se vuelve atrás

Sin publicar nada: quitar el ajuste `CAMILA_ESCUCHA_MOTOR` deja a Camila pidiendo el mensaje por escrito, como antes. Del todo: se revierte el cambio; la tabla `camila_medios` queda vacía de uso y no estorba.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: Camila escucha las notas de voz del soporte, el aviso se contesta sin esperar al motor, lo que se corta se retoma junto con el texto que esperaba, y deja de contestar como si hubiera visto u oído archivos que no abrió.
Qué puede romper: el motor oye sin marcar dudas y nunca se ha llamado de verdad; un corte puede hacer pagar dos veces un audio, adelantar una pregunta de un reporte a medias o dejar un caso en vez de respuesta; un audio que tarda depende del reloj para contestarse.
¿Puede esperar a la 1.0?: No, porque Richard ordenó la escucha con las palabras de descongelamiento; entra solo con la verificación en verde sobre el commit final.

Nota del autor: hubo dos revisiones. La primera devolvió el cambio con nueve defectos; la segunda, con tres puntos (el filtro de frases de relleno comparando el tramo entero, y las pruebas de solo personas en otra ficha y de la base fallando al anotar). Los tres van en el commit siguiente a esa respuesta, junto con la espera del motor de vuelta a veinticinco segundos, como recomendó el dueño. El audio seguido de texto con dos respuestas queda como límite conocido, aceptado por el dueño (ficha de REA, sección 8). Las pruebas nuevas están sin comprobar en local: las corre la nube.

Nota del autor, después de la primera verificación en la nube (26 dic 2026): salió en rojo con seis fallos, corregidos en el commit siguiente. Uno era un fallo real que la prueba nueva encontró: con la base fallando, la lectura del último audio tumbaba el mensaje entero (ahora está protegida). Otro era una prueba mal armada (la ficha del correo solo es de la persona si su cuenta confirmó ese correo). Los demás eran candados que pedían clasificar lo nuevo: la llave del motor, las rutas y los mensajes del panel (ya fuera de esta entrega) y las guías que lee Camila, regeneradas por el cambio en Docs. La tercera revisión del dueño pidió una prueba de alcance para esas rutas y quitar dos frases viejas de la política; las rutas salieron con su prueba y la política quedó corregida.

Nota del autor, 27 dic 2026: Gerencia firmó 32825515563 y retiró esa firma al conocerse que un audio lento se podía quedar sin respuesta. El arreglo entró en esta misma rama. La espera del motor baja de veinticinco a quince segundos para que el paso de oír quepa en los treinta que da la plataforma; reemplaza lo que decía la segunda revisión. Las diecinueve pruebas nuevas pasaron en local y cada una se vio en rojo quitando su pieza del arreglo; la batería completa falta en la nube.

Regla cambiada, por orden de Gerencia del 27 dic 2026: hasta ahora un audio que no se podía abrir recibía su frase una vez por hora y nunca abría caso (C-CAMILA-AUDIO), así que quien insistía con otro audio se quedaba sin nada. Ahora la frase sigue sin repetirse, pero al insistir se abre un caso para el equipo; si la persona ya tiene uno abierto, el audio se suma a ese. Por eso se editó una prueba que ya existía, la de C-CAMILA-AUDIO en `whatsappEntrante.test.ts`: exigía cero casos tras el segundo audio y ahora exige cero tras el primero y uno tras el segundo. Es la única prueba anterior que se tocó, y es de audio, no de texto.

Firma de Gerencia sobre 7417cc8f438, 27 dic 2026: leyó la diferencia del servidor y del esquema desde 347a9aaa831; las pruebas las leyó el revisor. Firma también que un caso que Camila cerraba sola pase a una persona cuando recibe un audio sin contestar. Vale mientras el código de camila no cambie.

Antes de decir que funciona, con la primera nota de voz real se miden dos tiempos: cuánto tarda el motor frente a los 15 segundos, y cuánto espera la persona cuando la respuesta la da el reloj. Si pasa de dos minutos, se le dice a Gerencia con el número.

Unión con main, 27 dic 2026: f2024a2184491f2036b0b68ab4d564b78bbd3e48 trae las fotos de WhatsApp (9f1ef96c073) y main hasta 2bcfd3227a3. Cambia el recorrido del audio en `cerebro.ts` respecto a lo firmado: el freno de lo ya guardado va también en el tramo nuevo de la foto con «ahí está», y la regla de archivos queda una sola. Por el arreglo de las fotos, un audio solo que no se entendió espera ahora la ráfaga antes del formulario, y a mitad de un formulario recibe «Ese dato lo necesito escrito» en vez de la frase del audio. La pasada de audios va aparte de las tareas del reloj, así que el tope de C-RELOJ-CON-HOLGURA no la cuenta: sin nada pendiente es una consulta sin escrituras por llamada; con audios pendientes atiende hasta tres, y ese costo no está medido. La firma sobre 7417cc8f438 no cubre esta unión: espera la firma nueva de Gerencia.

Firma de Gerencia sobre f2024a2184491f2036b0b68ab4d564b78bbd3e48, 27 dic 2026: leyó la diferencia contra 7417cc8f438. Main se movió después; la unión 535b5ea20d95bef34007213d4fe43974faae588b (main hasta 196f2165c7d) deja idéntico lo firmado: `camila/`, `whatsappEntrante.ts`, `whatsappMedia.ts` y las rutas `interno.ts` y `whatsappAviso.ts` sin una línea distinta, y el mismo aporte en `operacion.ts` y `schema.sql`. Condición antes de encender: medir en la vista previa el costo de tres audios por llamada del reloj contra el límite de consultas. Un audio tras un problema ya contado no abre caso todavía: se le pregunta a Richard.

Firma de Gerencia sobre fa059e53407d4b54980bfd41892c253ce316092c, 27 dic 2026: solo cambia un tipo en `percepcion/enCurso.ts`, que el freno previo al empuje encontró mal. Gerencia comprobó que lo demás es idéntico a lo firmado en f2024a21844.

Arreglo del 27 dic 2026: `percepcion/transcriptor.ts` pedía `redirect: 'error'`, que el motor de Cloudflare no acepta, así que ninguna nota de voz se habría pasado a texto en producción. Pasa a `manual`. Es una palabra, no cambia proveedor, tope ni gasto. Lo encontró otra sesión y el autor lo reprodujo con el motor de Cloudflare y el archivo real. El autor considera que la cita de Richard lo cubre, porque es para que Camila escuche audios; lo decide Gerencia al firmar.

Firma de Gerencia sobre f18086f76bea4b434b5957c46c1079fd4cd30625 (código 9fd3d5b2ea9707fcd82d8e99a8501ee6bbf3c255 y f18086f76bea4b434b5957c46c1079fd4cd30625), 27 dic 2026: leyó la diferencia contra 81f962c5dd2; es una palabra en `percepcion/transcriptor.ts` y su prueba. La cubre la autorización de Richard para que Camila escuche audios. No cambia proveedor, tope ni gasto, y no enciende nada. Condición: verificación completa y vista previa en verde.
