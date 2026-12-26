# La política dice que el permiso de la captura es solo en la app de iPhone

Módulo: web
Tipo: normal
Autor: desarrollo de Camila (sesión fase-camila-politica-captura-26dic)
Ordenó: Richard
Cita: a la pregunta de Gerencia «¿Autorizas romper el congelamiento de web para que la política de privacidad diga que el permiso de la captura es solo en la app de iPhone?», respondió con el botón «Autorizo» (Richard, chat de Gerencia, 26 dic 2026, entre las 22:56 y las 23:10 UTC).
Commit: cedf2cebd18b72ff6498f40655ae179acb4cca8f, 36040ff561023d18967893e7c0e80b3cf5afda84

## Qué se cambia

Todos los países, en español y en inglés. Un solo renglón de la política, el de las conversaciones con soporte.

- Antes: «(en el chat propio de las apps, solo si diste tu permiso)».
- Ahora: «(en el chat propio de la app para iPhone, solo si diste tu permiso)».
- Fuera del módulo: ocho renglones de las guías públicas que decían lo mismo (seis de la captura y dos de lo que Camila recuerda por correo), y su copia para Camila.

## Por qué

Driver para Android deja de pedir ese permiso en su próxima versión y la web ya no lo pide. La política y la app tienen que decir lo mismo.

## Riesgo y consecuencias

- Tiene que estar en vivo antes de mandar esa versión de Driver a Google.
- Hasta que se actualicen, las versiones viejas de Driver para Android siguen pidiendo el permiso: ahí la política dice que se lee más de lo que de verdad se lee.

## Cómo se vuelve atrás

Revertir los commits: vuelve el renglón anterior. No hay datos ni tablas que deshacer.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: la política deja de decir que en todas las apps hace falta permiso para que se lea la captura, y coincide con Driver para Android, que ya no lo pide.
Qué puede romper: en las versiones viejas de Driver para Android y en iPad, donde sí se pide el permiso, ese renglón dice que se lee más de lo que se lee.
¿Puede esperar a la 1.0?: No. Tiene que estar en vivo antes de mandar a Google el Driver para Android sin permiso.
