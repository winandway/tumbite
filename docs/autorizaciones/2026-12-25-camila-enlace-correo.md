# Camila · El enlace de confirmación que ella reenvía guarda el correo para el que sale

Módulo: camila
Tipo: normal
Autor: sesión Cambiar celular (M5), rama fase-enlace-correo-ligado-25dic
Ordenó: Gerencia
Cita: «Arreglo de raíz, todos los países: el enlace queda ligado al correo exacto para el que se emitió y cambiar el correo anula los anteriores; tope diario por cuenta en el reenvío, respetando el cupo de correo»
Commit: efc2860d0debbd5779677790aa07a975511ad386

## Qué se cambia

Una sola consulta de `apps/servidor/src/camila/inteligencia.ts`: el `INSERT` con el que Camila reserva el enlace de confirmación cuando alguien le pide que se lo mande otra vez. Ahora guarda también el correo al que sale (columna nueva `confirmaciones.correo`, en minúsculas). Los marcadores pasan de anónimos a numerados para no repetir valores; las condiciones son las mismas: la cuenta activa y sin confirmar, el mismo correo, un enlace cada diez minutos y menos de cuatro en veinticuatro horas. Aplica a todos los países.

Segunda vuelta, pedida por el dueño al devolverlo: en `apps/servidor/src/camila/datoSuelto.ts`, cuando alguien le pide a Camila el correo de confirmación, ese envío cuenta ahora para el mismo tope diario del reenvío (cinco por cuenta en veinticuatro horas). Antes solo tenía la espera de diez minutos, sin tope del día. Alcanzado el tope, Camila contesta una frase nueva, en español y en inglés: «Hoy ya te mandé varios correos de confirmación a … El último sigue sirviendo», y no sale otro correo. Lo demás que Camila contesta no cambia.

## Por qué

El revisor de calidad halló que un enlace de confirmación viejo confirmaba un correo nuevo, porque el enlace iba ligado solo a la cuenta (C-ENLACE-CORREO-LIGADO). El arreglo hace que `/datos/cuentas/confirmar` acepte un enlace solo si su correo guardado es el que la cuenta tiene hoy. Camila es uno de los tres lugares donde nace un enlace: si el suyo no guardara el correo, quedaría como «enlace de antes del cambio», que solo sirve mientras sea el último de la cuenta, y el candado de código (ningún `INSERT INTO confirmaciones` sin la columna `correo`) quedaría en rojo.

## Riesgo y consecuencias

Riesgo bajo: es una columna más en un `INSERT` que ya existía. Lo que podría salir mal es que la consulta falle si la columna no existe en la base; por eso `correo` y `origen` van en `schema.sql` y en `COLUMNAS` de `esquema.ts`, que las agrega a la base que ya existe al publicar. Pasan las pruebas de Camila (carpeta `src/camila`, con un caso nuevo del tope en `datoSuelto.test.ts`) junto con las del enlace. No toca dinero. Si no entra, el enlace que manda Camila no queda ligado a su correo.

## Cómo se vuelve atrás

Revertir los commits de esta rama por el tren. Las dos columnas nuevas pueden quedarse en la base sin efecto.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: el enlace que Camila manda o reserva queda ligado al correo al que salió, y pedírselo a Camila ya no salta el tope diario del reenvío. Nadie confirma un correo que no recibió nada y una sola cuenta no gasta el cupo de todos.
Qué puede romper: quien ya pidió cinco reenvíos en el día, en la app o a Camila, no recibe otro por Camila hasta el día siguiente y se le dice que use el último. Si las columnas nuevas no llegaran a la base, fallaría el envío del enlace también por Camila; la prueba del esquema y la lista de columnas lo cubren.
¿Puede esperar a la 1.0?: no. Es un fallo de seguridad de las cuentas que hoy permite dejar confirmado un correo ajeno.
