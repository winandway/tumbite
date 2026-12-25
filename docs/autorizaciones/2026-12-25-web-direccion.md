# Web pública de Divoox · La dirección que escribe la persona no viaja en la consulta de la página

Módulo: web
Tipo: normal
Autor: sesión Recibo de viaje, rama fase-direccion-fuera-de-la-consulta-25dic
Ordenó: Gerencia
Cita: «la portada que manda a la app web con la dirección en la consulta: escribe el papel del módulo web y déjalo listo para el dueño; es privacidad, no espera a la 1.0 sin que el dueño lo diga»
Commit:

## Qué se cambia

Todavía no hay código: este papel se presenta antes de construir. El buscador de la portada (`apps/panel/src/sitio/Buscador.tsx`) manda a la app web con la dirección escrita por la persona en la consulta: `/app/?direccion=<texto>` y, con un servicio elegido, `&direccion=<texto>`. Esa página se mide, así que la dirección escrita viaja en la medición de anuncios. El cambio propuesto: el buscador guarda la dirección en el almacenamiento de la sesión del navegador (mismo sitio, se borra al cerrar la pestaña) y abre `/app/` sin la dirección en la consulta; la app web la lee de ahí y la borra. Para los enlaces viejos que todavía lleguen con `?direccion=`, el servidor no pone la medición en esa carga (`PARAMETROS_CON_CODIGO` de `apps/servidor/src/seguridad.ts`, fuera de este módulo), y la app quita el parámetro de la barra al llegar.

## Por qué

Hallazgo del revisor de calidad del 25 de diciembre de 2026, al cerrar C-ENLACE-SECRETO-NO-SALE. No es un código secreto, pero es un dato de la persona (dónde está o adónde va) que sale de Divoox sin necesidad. La política de privacidad no dice que la dirección escrita se comparta con la medición de anuncios.

## Riesgo y consecuencias

Toca el camino portada → app, que es el paso que más se usa. Si la app no encontrara la dirección guardada, la persona tendría que escribirla otra vez; por eso la prueba cubre el viaje completo (escribir, llegar a la app, ver la dirección puesta) y el caso de navegador sin almacenamiento de sesión. La medición del paso portada → app se conserva: la página `/app/` se sigue midiendo, solo deja de llevar la dirección. Antes de construir se mira con REA cómo pasan la dirección los grandes de la portada a su app web.

## Cómo se vuelve atrás

Revertir el commit por el tren: el buscador vuelve a mandar la dirección en la consulta. Alrededor de una hora.

## Respuesta del dueño

Contesta:
Qué gana:
Qué puede romper:
¿Puede esperar a la 1.0?:
