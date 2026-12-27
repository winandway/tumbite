# Armazón del panel · el nombre de cada renglón no se fija arriba en las tablas

Módulo: superadmin-armazon
Tipo: normal
Autor: desarrollador (rama fase-camiones-guia-panel-27dic)
Ordenó: Richard
Cita: «autorizo romper el congelamiento de base, comun, app-divoox, app-driver, avisos, publicidad, registro, superadmin-armazon, superadmin-pantallas, web, docs y publicacion para construir Camiones, y ordeno cambiar el candado de los ocho íconos para que el cuarto cuadro sea Camiones y el de anuncios para permitir el banner «Contrata camiones» en el carrusel» — escrito por Richard en el chat de control de Gerencia el 26 de diciembre de 2026, a las 19:52 UTC. El arreglo de esta tabla lo pidió Gerencia el 27 de diciembre.
Commit: c5c1792825b

## Qué se cambia

Una regla en `apps/panel/src/panel/armazon/armazon.css`: el nombre de cada renglón de una tabla (`tbody th`) deja de quedarse fijo arriba y lleva la letra normal del renglón. La cabecera sigue fija.

## Por qué

En «Camiones por ciudad», con cuarenta ciudades, al bajar la lista la columna con el nombre de la ciudad se ve vacía: los nombres quedan pegados arriba, bajo la cabecera. Quien enciende o apaga una ciudad no sabe cuál es.

## Riesgo y consecuencias

La regla vale para todas las tablas del panel que usan ese nombre de renglón: ambulancias, tabulador por sectores, edades por país, ficha de Camila y comparación de documentos en Verificaciones. No toca gastos, que usa su propia tabla. En la comparación, el dato que no coincide conserva su fondo amarillo (`verificaciones.css`). En esas, menos en Verificaciones, que ya la tenía normal, cambia la letra del nombre, de mayúscula pequeña gris a letra normal. No toca datos, permisos ni botones.

## Cómo se vuelve atrás

Revertir el commit por el tren, alrededor de una hora.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: en las tablas largas del panel el nombre de cada renglón se queda en su renglón, así nadie enciende o apaga la ciudad equivocada en Camiones.
Qué puede romper: solo el aspecto del nombre del renglón en camiones, ambulancias, tabulador, edades, ficha de Camila y comparación de documentos; no toca datos, permisos ni botones.
¿Puede esperar a la 1.0?: no, porque Camiones se está abriendo ahora y sin esto el equipo no sabe qué ciudad está cambiando.
