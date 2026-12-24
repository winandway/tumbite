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

Revisó 2e4ee3db32 y, en una segunda vuelta, 8dfcee62d0a (las dos uniones con el paso A): APROBADO.

Contesta: revisor-calidad
Qué gana: Camila atiende las fotos de WhatsApp abriendo caso, sin enviarlas al proveedor, y el paso A cierra los datos de cuenta por WhatsApp y correo sin permiso.
Qué puede romper: sin permiso, las respuestas por WhatsApp y correo sobre la cuenta son fijas y menos conversadas.
¿Puede esperar a la 1.0?: No, protege datos personales que hoy pueden salir al proveedor sin permiso.

De su primera vuelta (2e4ee3db32) siguen valiendo estos riesgos: alguna promesa poco común puede salir todavía sin caso, alguna frase informativa puede abrir un caso de más y algún contestador de negocio puede recibir respuesta, o algún mensaje raro de una persona quedar sin ella.

Aviso del dueño: 8dfcee62d0a no contiene efdb784746 (paso B). La regla de los datos también en la web llega con esa rama.
