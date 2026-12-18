# Autorización para tocar un módulo congelado

Módulo: registro
Tipo: normal
Autor: desarrollador (rama fase-canario-whatsapp-un-fallo)
Ordenó: Gerencia
Cita: «un 'error' de envío cuenta como una persona fallida más, igual que 'failed'… La avería se declara solo con FALLOS_SEGUIDOS_AVERIA personas distintas seguidas sin una entrega buena en medio… Una caída real tiene que seguir dando rojo»
Commit: el de la rama fase-canario-whatsapp-un-fallo (C-CANARIO-WHATSAPP-UN-FALLO)

## Qué se cambia

apps/servidor/src/telefonoVuelta.ts: la pieza whatsapp del canario (saludCodigo) deja de ponerse en rojo con un solo rechazo; y sus pruebas en apps/servidor/src/rutas/codigoCanales.test.ts. Un envío de WhatsApp rechazado o un «failed» cuenta como una persona fallida más; la avería del canal se declara solo con tres personas distintas seguidas sin una entrega vista en medio. El número de Meta que no responde sigue dando rojo enseguida.

## Por qué

El 18 dic 2026 a las 14:19 UTC, en producción, un solo código por WhatsApp salió con «Something went wrong» (fallo pasajero de Meta) y al segundo llegó por SMS. Con esa sola fila la pieza whatsapp del canario quedó en rojo y la página pública de estado dijo «Rendimiento degradado en algunos servicios» hasta el siguiente WhatsApp entregado; mientras tanto todos los códigos salían directo por SMS.

## Riesgo y consecuencias

Bajo. Con una caída real, las dos primeras personas intentan WhatsApp antes de que la avería se vea; a cada una le llega el mismo código por SMS de respaldo un segundo después, como hoy. No toca dinero, tablas ni el presupuesto del canal. Las credenciales vencidas siguen en rojo enseguida por la consulta del número a Meta.

## Cómo se vuelve atrás

Revertir el commit de la rama (git revert) y publicar: tarda lo que una publicación normal. No hay migración ni bandera que deshacer.

## Respuesta del dueño

Contesta: Sí, con una condición: verificación completa verde en la nube antes de main.
Qué gana: El canario del registro deja de ponerse en rojo por un solo «Something went wrong» de Meta, cuando el código ya llegó por SMS un segundo después. Ninguna cuenta nueva queda peor: el código sale igual por WhatsApp o por SMS. Una caída real sigue dando rojo con tres personas distintas seguidas o con el número de Meta caído.
Qué puede romper: El registro y la confirmación del celular no cambian (mismo canal, mismo código, mismo SMS de respaldo; las pruebas de canales lo cubren con tres casos nuevos y suite completa en verde). Lo único que cambia es cuándo se pinta el rojo: con poco tráfico tarda más en verse una plantilla rota. Ninguna cuenta ni dato se toca.
¿Puede esperar a la 1.0?: No. El falso rojo ya afectó la página pública de estado hoy; el cambio es mínimo y reversible con un git revert.

## Firma

Aprobado por Gerencia el 18 dic 2026, con la condición del dueño: la verificación completa en la nube sale verde antes de pasar a main.
