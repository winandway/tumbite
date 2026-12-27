# Autorización para tocar un módulo congelado

Módulo: camila
Tipo: normal
Autor: desarrollador (sesión de la arquitectura de Camila)
Ordenó:
Cita: «»
Commit:

## Qué se cambia

Antes de enviar una respuesta, Camila compara con la base lo que dice de una ciudad o de sus servicios. Si lo contradice, esa frase se cambia por lo que dice la base; el resto sale igual. Lo mismo se hace con sus frases viejas antes de que el modelo las vuelva a leer. Donde solo hay un servicio, como Camiones, su lista lo dice.

Archivos: `apps/servidor/src/camila/ciudadComprobada.ts` (nuevo), `dondeFunciona.ts` y `cerebro.ts`.

## Por qué

Camila les dijo a conductores aprobados de una ciudad abierta que allá no había servicio, y al menos uno contestó que por eso no se conectaba. Se le dio la lista de la base y se le prohibió negarla, y lo repitió porque leía su propia frase vieja en la conversación.

## Riesgo y consecuencias

Riesgo medio. Toca toda respuesta de Camila antes de salir: si reconociera mal una frase correcta, la cambiaría por el dato de la ciudad. Se probó en seco, solo leyendo, sobre todas sus respuestas desde el 14 de diciembre, y se leyó cada cambio. Reconoce formas de decirlo, no intenciones: puede escaparse alguna manera de negar, y puede cambiar alguna frase correcta que no esté en las pruebas. No toca tablas, dinero ni permisos, y no hace otra llamada al modelo.

## Cómo se vuelve atrás

Revertir este cambio por el tren. No hay datos que deshacer.

## Respuesta del dueño

Contesta:
Qué gana:
Qué puede romper:
¿Puede esperar a la 1.0?:
