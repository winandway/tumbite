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
- El motor sale de una lista cerrada en código. El de fábrica es el del mismo proveedor que ya contesta el texto de Camila, con su misma llave prepago (decisión de Gerencia del 26 dic 2026): no se abre ninguna cuenta nueva. El ajuste `CAMILA_ESCUCHA_MOTOR` en «apagado» lo apaga.
- Topes en código: cincuenta centavos de dólar al día, doce audios por persona al día, dos minutos por audio con el motor de fábrica.
- `whatsappEntrante.ts` y `whatsappMedia.ts`: el audio de soporte pasa por la escucha; la descarga dice por qué falló.
- `camila/cerebro.ts`: a quien manda solo audios que no se pudieron entender se le dice la causa (no llegó, muy largo, no se oye la voz) en vez de la frase única de antes.
- Arreglo de un fallo que le miente al usuario, en las reglas fijas del modelo (`REGLAS_DE_MEDIOS`): la marca de un audio, una foto, un video o un documento significa que ese archivo NO se pudo abrir, y Camila no contesta como si lo hubiera visto u oído; un comprobante en foto nunca confirma dinero. En producción había respuestas del tipo «gracias por la captura, lo que me muestras…» a fotos que nadie abrió.
- Contadores para el panel (`rutas/camilaPercepcion.ts`, `rutasAdmin.ts`): recibidos, descargados, transcritos y errores por causa, y la corrección de una transcripción por el equipo.
- Docs (`apps/panel/src/sitio/docs/guias.ts`, es y en): la guía de soporte de Driver ya no dice que por WhatsApp no escuchamos audios.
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
- El audio sale a un proveedor externo de inteligencia artificial. La política de privacidad lo dice en el mismo tren.
- Las pruebas de audio pasaron en local antes de agregar el motor de fábrica (20 de 20). Las pruebas nuevas de ese motor y de las correcciones de la revisión están sin comprobar en local: las corre la nube.

## Cómo se vuelve atrás

Sin publicar nada: el ajuste `CAMILA_ESCUCHA_MOTOR` en «apagado» deja a Camila pidiendo el mensaje por escrito, como antes. Del todo: se revierte el cambio; la tabla `camila_medios` queda vacía de uso y no estorba.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: Camila escucha las notas de voz del soporte (31 audios de 25 personas sin escuchar en treinta días, según el papel) y deja de contestar como si hubiera visto u oído archivos que no abrió.
Qué puede romper: la entrada de mensajes de WhatsApp si falla la anotación del audio, audios válidos descartados como «sin voz», audios de quien pidió solo personas enviados al motor, respuestas dobles y gasto de IA aun con la IA apagada; además, el motor de fábrica oye sin marcar dudas y nunca se ha llamado de verdad.
¿Puede esperar a la 1.0?: No, porque Richard lo ordenó con las palabras de descongelamiento; pero no entra hasta corregir los defectos 2 al 7.

Nota del autor, después de esa respuesta: la primera revisión devolvió el cambio con nueve defectos. Se corrigieron en el commit siguiente: la anotación protegida y hecha antes de llamar al motor (4 y 7), el filtro que descartaba audios con «.com» (2), la marca de solo personas de sus otras cuentas (3), la IA apagada en el panel (6), la frase vieja de la política (1), la evidencia del motor de fábrica en la ficha (8) y Docs (9). El defecto 5 (audio seguido de texto con dos respuestas) quedó reducido, no quitado: está escrito como límite abierto en la ficha de REA, sección 8.
