# Autorización: camila · fotos por WhatsApp, promesas con su caso y contestadores automáticos (commits e50e5b1383, 35219e451e, b6798aac3d, 2e4ee3db32, 9fe31d036b y 8dfcee62d0)

Módulo: camila
Tipo: normal
Autor: sesión «youthful-wilson» (rama fase-camila-fotos-casos-23dic)
Ordenó: Gerencia
Cita: «Tres arreglos de Camila (fotos por WhatsApp, promesas con caso, contestadores automáticos) y los dos pendientes de ciudades. No subas a main: deja la rama en verde en la nube y dame el commit; yo lo leo para la firma.»
Commit: 8dfcee62d0

## Qué se cambia

Una foto que nadie pidió por WhatsApp ya no recibe «Ya tengo tus documentos»: Camila pregunta qué pasó y en qué pantalla, y si la persona cuenta un problema, abre su caso. Cuando Camila dice que pasa algo al equipo, el caso queda abierto de verdad antes de decirlo; si no se puede abrir, esa frase no sale. El contestador automático de otro negocio no se contesta ni abre caso, y quien habla de lo suyo (su saldo, su cuenta, un cobro) siempre recibe respuesta. Cada ciudad se dice con los servicios que tiene.

## Por qué

En los mensajes reales, once respuestas dijeron «le paso tu caso al equipo» y diez no abrieron ningún caso. Las fotos de un problema recibían una respuesta de documentos y nadie del equipo se enteraba.

## Riesgo y consecuencias

Se abren más casos en la bandeja del equipo, que es lo que se busca. Puede abrirse alguno de más por una frase que solo informa. No toca dinero, permisos, aprobaciones, modelos ni topes, y no manda la foto al proveedor.

## Cómo se vuelve atrás

Se revierten los seis commits (los tres últimos son uniones con el paso A) y se publica por el tren. No hay cambios en la base.

## Respuesta del dueño

Revisó 2e4ee3db32 y lo aprobó. 9fe31d036b es posterior: une la última versión del paso A (un choque en las opciones del modelo, se conservan las dos) y agrega los textos fijos de una foto a la lista de los que no llevan datos. 8dfcee62d0 une los siete detalles del paso A, sin cambios propios.

Contesta: revisor-calidad
Qué gana: Una foto suelta por WhatsApp recibe una pregunta útil, una foto con un problema abre su caso, las promesas más comunes de pasar algo al equipo dejan el caso abierto, también para quien dijo que no a la inteligencia artificial, y se callan más contestadores de negocios sin callar una queja de cobro.
Qué puede romper: Alguna promesa poco común puede salir todavía sin caso, alguna frase informativa puede abrir un caso de más y algún contestador de negocio puede recibir respuesta, o algún mensaje raro de una persona quedar sin ella.
¿Puede esperar a la 1.0?: No, porque hoy hay personas que mandan la foto de un problema o reciben una promesa y nadie del equipo se entera.
