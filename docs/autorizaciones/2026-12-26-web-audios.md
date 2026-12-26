# Política de privacidad: las notas de voz se pasan a texto

Módulo: web
Tipo: normal
Autor: desarrollo de Camila (sesión fase-camila-audios-26dic)
Ordenó: Richard
Cita: «autorizo romper el congelamiento de camila y de web para que Camila escuche audios y la política de privacidad lo diga» (escrita por Richard en el chat de control de Gerencia el 26 dic 2026, hacia las 17:12 UTC; la transmitió Gerencia textual).
Commit:

## Qué se cambia

Todos los países, en español y en inglés. Acompaña a `2026-12-26-camila-audios.md`.

- `apps/panel/src/sitio/legales.ts`, política de privacidad, sección de lo que procesamos: un punto nuevo, «Notas de voz y audios por WhatsApp». Dice que el audio se procesa automáticamente para pasarlo a texto, que para eso va a un proveedor externo de inteligencia artificial que puede tratarlo y guardarlo en otros países según sus condiciones, que no guardamos el archivo de audio sino el texto que resulta, y que no se manden claves ni números de tarjeta en un audio. Sin país, sin proveedor y sin modelo.
- `legales.test.tsx`: una prueba nueva que exige ese punto en los dos idiomas.

## Por qué

La política tiene que decir lo que hace el servidor. Desde este tren el servidor manda las notas de voz a un proveedor externo; si la política no lo dice, engaña a quien la lee.

## Riesgo y consecuencias

- Es un texto legal público. Tiene que publicarse en el mismo tren que la escucha: antes, diría algo que todavía no pasa; después, callaría algo que ya pasa.
- La frase vale mientras el archivo de audio no se guarde. Si un cambio futuro lo guarda, hay que decirlo aquí con su plazo.

## Cómo se vuelve atrás

Se revierte junto con el cambio de Camila, en el mismo tren. No hay datos que deshacer.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: la política de privacidad dice, en español y en inglés, que las notas de voz se pasan a texto con un proveedor externo de IA y que el archivo no se guarda.
Qué puede romper: tal como está, la política afirma a la vez que los audios se envían y que no se envían a ese servicio, lo que engaña a quien la lee.
¿Puede esperar a la 1.0?: No, porque va en el mismo tren que la escucha y Richard lo ordenó; pero no entra hasta quitar «y los audios» de la frase vieja en los dos idiomas.

Nota del autor, después de esa respuesta: se quitó «y los audios» de la frase vieja en los dos idiomas, con su prueba.
