# Autorización para tocar un módulo congelado

Módulo: camila
Tipo: normal
Autor: desarrollador (sesión de la arquitectura de Camila)
Ordenó: Richard (27 dic 2026, hacia las 21:20 UTC; pasada por Gerencia)
Cita: «Autorizo», con su toque, a la pregunta: «¿Autorizas romper el congelamiento de camila para que retome a quien quedó sin respuesta cuando pasan las 12 horas, busque en las guías aunque antes no haya entendido, diga por dónde salió cada respuesta del equipo, deje contestar aunque lo último fuera un aviso automático, y no hable de moto a quien tiene carro o camión?»
Commit: 3ebd70d810671882aeb4b78b61438b5837c7581f

## Qué se cambia

1. Al vencer las 12 horas en que el equipo tuvo una conversación, el reloj mira una vez si la persona quedó esperando. Si Camila sabe la respuesta, contesta; si no, abre un caso del equipo; si solo dio las gracias, no escribe.
2. Camila busca en las guías y en las soluciones aprobadas también después de haber dicho que no entendió.
3. El hilo del panel dice por dónde salió cada respuesta del equipo, y avisa si fue solo por correo o si no salió.
4. El equipo puede contestar aunque lo último del hilo sea un aviso automático.
5. La bienvenida al conductor y la del líder dicen «vehículo» en vez de «moto».

Archivos: `camila/retomarTrasEquipo.ts` (nuevo), `cerebro.ts`, `respuestaEquipo.ts`, `bienvenida.ts`, `cierreCasos.ts`, `rafaga.ts`, `lideres.ts`, `rutas/camila.ts`, `rutas/operacion.ts`, `mensajesEnCamila.ts`, `esquema.ts`, `schema.sql` y `apps/panel/src/panel/SuperCamila.tsx`.

Tablas: una columna nueva que acepta vacío, `camila_mensajes.salio_por`, y un índice parcial, `camila_personas_humano`. Se agregan solos al arrancar.

## Por qué

Hubo personas que escribieron después de una respuesta del equipo y nadie las retomó. A otras el equipo no les pudo contestar, o les contestó y solo salió por correo sin que nadie lo notara.

## Riesgo y consecuencias

Riesgo alto por la regla: agrega una columna y un índice a tablas del módulo. Lo que puede salir mal: que Camila escriba, horas después, a alguien que ya no lo esperaba. Por eso mira cada conversación una sola vez, no toma las vencidas hace más de 6 horas y no contesta archivos ni números sueltos. Al publicarse no remueve lo viejo. Puede abrir más casos que hoy: son los que antes se perdían. Cada respuesta del equipo suma una escritura. El índice se arma al arrancar, sobre las conversaciones que alguna vez tomó el equipo. No toca dinero ni permisos, y respeta a quien pidió que solo lo atiendan personas.

## Cómo se vuelve atrás

Revertir este cambio por el tren. La columna y el índice pueden quedarse: el código anterior no los usa.

## Respuesta del dueño

Contesta:
Qué gana:
Qué puede romper:
¿Puede esperar a la 1.0?:
