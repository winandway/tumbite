# Camila · El enlace de confirmación que ella reenvía guarda el correo para el que sale

Módulo: camila
Tipo: normal
Autor: sesión Cambiar celular (M5), rama fase-enlace-correo-ligado-25dic
Ordenó: Gerencia
Cita: «Arreglo de raíz, todos los países: el enlace queda ligado al correo exacto para el que se emitió y cambiar el correo anula los anteriores; tope diario por cuenta en el reenvío, respetando el cupo de correo»
Commit: e043c63098f9f7171225c141409a6bd2a641a69b

## Qué se cambia

Una sola consulta de `apps/servidor/src/camila/inteligencia.ts`: el `INSERT` con el que Camila reserva el enlace de confirmación cuando alguien le pide que se lo mande otra vez. Ahora guarda también el correo al que sale (columna nueva `confirmaciones.correo`, en minúsculas). Los marcadores pasan de anónimos a numerados para no repetir valores; las condiciones son las mismas: la cuenta activa y sin confirmar, el mismo correo, un enlace cada diez minutos y menos de cuatro en veinticuatro horas. No cambia lo que Camila contesta, ni a quién le escribe, ni sus topes. Aplica a todos los países.

## Por qué

El revisor de calidad halló que un enlace de confirmación viejo confirmaba un correo nuevo, porque el enlace iba ligado solo a la cuenta (C-ENLACE-CORREO-LIGADO). El arreglo hace que `/datos/cuentas/confirmar` acepte un enlace solo si su correo guardado es el que la cuenta tiene hoy. Camila es uno de los tres lugares donde nace un enlace: si el suyo no guardara el correo, quedaría como «enlace de antes del cambio», que solo sirve mientras sea el último de la cuenta, y el candado de código (ningún `INSERT INTO confirmaciones` sin la columna `correo`) quedaría en rojo.

## Riesgo y consecuencias

Riesgo bajo: es una columna más en un `INSERT` que ya existía. Lo que podría salir mal es que la consulta falle si la columna no existe en la base; por eso `correo` y `origen` van en `schema.sql` y en `COLUMNAS` de `esquema.ts`, que las agrega a la base que ya existe al publicar. Pasan las pruebas de Camila (carpeta `src/camila`) junto con las del enlace. No toca dinero. Si no entra, el enlace que manda Camila no queda ligado a su correo.

## Cómo se vuelve atrás

Revertir el commit e043c63098f por el tren. Las dos columnas nuevas pueden quedarse en la base sin efecto.
