# Web pública de Divoox · El código secreto de «confirma dónde recibes» deja de salir hacia Google al abrir el mapa

Módulo: web
Tipo: normal
Autor: sesión Driver y mapas (M5), rama fase-mapa-en-marco-26dic
Ordenó: Richard, por su regla permanente (no es una orden nueva suya para este cambio)
Cita: «UN FALLO SE ARREGLA PARA TODOS, no solo para quien lo reportó: de raíz, buscando dónde más vive el mismo fallo»
Commit:

Nota del autor: nadie ordenó este cambio por su nombre. Lo encontró el revisor de calidad el 26 de diciembre al revisar otro trabajo, y la cita es la regla general de Richard, no una autorización suya para romper el congelamiento. Si el dueño contesta que puede esperar, no entra.

## Qué se cambia

En el módulo: `apps/panel/src/sitio/ElegirPunto.tsx` deja de cargar el mapa de Google en la página y lo pone en un marco de dirección fija (`MapaEnMarco.tsx` y `MarcoMapa.tsx`, nuevos). Fuera del módulo: la ruta `/map-frame` en `App.tsx`, y en el servidor esa única ruta se deja enmarcar por nuestro propio sitio.

## Por qué

Es privacidad de clientes y ya está en producción. La página `/deliver/<código>` que una empresa de Flex le manda a quien recibe un paquete carga el mapa de Google al tocar «Ver en el mapa». Se capturó en la red el 26 de diciembre que el mapa de Google manda la dirección completa de la página, con su código, en el cuerpo de una llamada a Google; la política de referente no lo evita. Con ese código se abre la entrega de esa persona.

## Riesgo y consecuencias

Toca la pieza con la que se marca el punto exacto de entrega (también en los lugares del panel). Si el marco fallara, la persona no vería el mapa y no podría arrastrarlo; siguen «Estoy aquí», la búsqueda y la referencia escrita. No toca dinero. El servidor abre un permiso nuevo (enmarcar), limitado a una ruta exacta y a nuestro propio sitio, con prueba en rojo.

## Cómo se vuelve atrás

Revertir el commit por el tren: la pieza vuelve a cargar Google en la página (y vuelve la fuga). Alrededor de una hora.

## Respuesta del dueño

Contesta: revisor-calidad (dueño de «web»), 25 dic 2026, sobre 11a735d2793.

Qué gana: el código secreto de «confirma dónde recibes» deja de salir hacia Google al abrir el mapa. Cierra una fuga que ya está en producción.

Qué puede romper: marcar el punto arrastrando el mapa, en esa página y en los lugares del panel. Si el marco falla, quedan «Estoy aquí», la búsqueda y la referencia escrita. Antes de tocar «Ver en el mapa» el marco deja un hueco en blanco bajo el botón. El mapa pintado dentro del marco y el arrastre no se han visto en un dominio autorizado: al publicar se comprueban en vivo, y ahí mismo se mira en la red que el código no salga en la dirección, el cuerpo ni el referente.

¿Puede esperar a la 1.0?: No. Es privacidad de quien recibe un paquete, está pasando hoy y el arreglo es acotado. Lo decido como dueño: la regla general citada arriba no es una orden de Richard para romper el congelamiento.

Revisión del cambio: DEVUELTO por una línea. El candado C-MAPA-EN-MARCO dice que el recorrido de Carro vigila la fuga, y esa prueba no está en esta rama. Sin firma hasta corregirlo.
