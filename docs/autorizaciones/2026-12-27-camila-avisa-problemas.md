# Autorización para tocar un módulo congelado

Módulo: camila
Tipo: normal
Autor: desarrollador (sesión de la arquitectura de Camila)
Ordenó: Richard (27 dic 2026, hacia las 21:20 UTC; pasada por Gerencia)
Cita: «Autorizo», con su toque, a la pregunta: «¿Autorizas romper el congelamiento de camila para que cada problema que Camila anota avise al equipo al momento, se repita hasta que alguien lo cierre y salga con su contador en el menú?»
Commit: 70d297c8637b52a2a1d3b35b57763f2e2700949c

## Qué se cambia

1. Cada problema que Camila anota le llega por correo al equipo en ese momento, una vez por problema. Si el correo no sale, se intenta cada hora.
2. El recordatorio de cada día trae todos los que siguen abiertos, no solo los de ese día.
3. El número de Camila en el menú suma los problemas abiertos, y la pestaña «Fallos reportados» muestra el suyo.
4. Botón «Cerrar sin arreglo», con motivo. Sin él, la única forma de parar el recordatorio de algo que no era un fallo sería decirle a la gente que ya está arreglado.

Archivos: `camila/avisoFallos.ts` (nuevo), `camila/fallos.ts`, `camila/cerebro.ts`, `camila/aprendizaje.ts`, `rutas/camilaFallos.ts`, `rutas/tableroPanel.ts`, `esquema.ts`, `schema.sql`, `packages/compartido/src/rutasAdmin.ts`, `apps/panel/src/panel/SuperCamila.tsx` y `SuperCamilaFallos.tsx`.

Tablas: dos columnas nuevas en `camila_fallos`: `avisado_en`, que acepta vacío, y `cerrado_sin_arreglo`, que nace en cero. Se agregan solas al arrancar.

No toca `superadmin-armazon`: el número del menú lo da el servidor.

## Por qué

Había problemas anotados desde hacía semanas que nadie había cerrado ni volvían a salir en ningún aviso.

## Riesgo y consecuencias

Riesgo alto por la regla: agrega columnas a una tabla del módulo. Al publicarse, la primera vuelta manda un correo con los que ya estaban abiertos, todos juntos, y después uno al día mientras quede alguno. Contestar a quien termina un reporte espera a que salga ese correo. El correo lleva el título del problema sin correos, enlaces ni números largos; puede llevar un nombre o una dirección que la persona escribió con palabras, y va solo al equipo. Al momento salen veinte avisos al día como mucho; los demás, juntos cada hora. No le escribe a ningún usuario, no toca dinero ni permisos de personas; la ruta nueva pide el mismo permiso que «Marcar arreglado».

## Cómo se vuelve atrás

Revertir este cambio por el tren. Las columnas pueden quedarse: el código anterior no las usa. Los cerrados sin arreglo se verían como arreglados.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: cada problema que Camila anota le llega al equipo en el momento, se repite cada día hasta que alguien lo cierre y se ve en el número del menú. Lo que no era un fallo se cierra sin decirle a nadie que está arreglado.
Qué puede romper: con el correo lento, quien termina un reporte espera la respuesta unos segundos más. Los avisos salen como indispensables, del mismo cupo que los correos de los usuarios; el tope de veinte al momento puede pasarse por poco si varios reportes se cierran en el mismo segundo.
¿Puede esperar a la 1.0?: No. Hoy hay problemas anotados que nadie vuelve a ver.

Nota del revisor (27 dic): aprobado. La cita cubre los cuatro puntos. Una precisión sobre «sin datos personales»: el título quita correos, enlaces y números largos, pero deja pasar nombres y direcciones escritas con palabras; va solo a quien recibe los avisos de «sistema», y el resumen de antes ya lo mandaba igual. Segunda vuelta: el tope diario ya está puesto y ningún aviso se pierde, porque lo que pasa del tope sale junto en la vuelta de la hora. Quedan para después, sin bloquear: mandar el aviso sin hacer esperar la respuesta, y explicar «Cerrar sin arreglo» en la ayuda interna «?». No visto en la nube, en producción ni contra una base real.
