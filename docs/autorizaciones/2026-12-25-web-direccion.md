# Web pública de Divoox · La ubicación y la dirección que da la persona no viajan en la consulta de la página

Módulo: web
Tipo: normal
Autor: sesión Recibo de viaje, rama fase-direccion-fuera-de-la-consulta-25dic
Ordenó: Gerencia
Cita: «construye ya el arreglo de la dirección y las coordenadas en la consulta… cubriendo ?direccion=, ?lat= y ?lng=… Es privacidad de clientes: pide al dueño del módulo web su respuesta con ese argumento»
Commit:

## Qué se cambia

En el módulo: `apps/panel/src/sitio/Buscador.tsx` deja de mandar a la app web con `/app/?lat=…&lng=…&direccion=…`. Guarda el punto y la dirección escrita en el almacenamiento de la sesión del navegador (pieza `packages/compartido/src/llegadaPortada.ts`) y abre `/app/` a secas; solo si el navegador no deja guardar usa la consulta, como antes. Pruebas nuevas en `Buscador.test.tsx` y `medicion.test.ts`. Fuera del módulo: la app del cliente toma esos datos de la sesión y limpia la barra si llega un enlace viejo; el servidor no mide la carga que todavía llegue con `lat`, `lng` o `direccion` y solo deja viajar el origen; y el guion `apps/panel/public/medicion.js` no manda la página al píxel cuando la dirección lleva esos parámetros o un código. Candado C-DATOS-FUERA-DE-LA-CONSULTA.

## Por qué

Es privacidad de clientes. Hallazgo del revisor de calidad del 25 de diciembre de 2026, al cerrar C-ENLACE-SECRETO-NO-SALE; orden de Gerencia del mismo día. Se observó en una visita real a la portada qué manda el píxel en cada carga: la dirección completa de la página, con todo lo que va después del «?», y la dirección completa de la página anterior. Con el buscador como estaba, dónde está la persona (latitud y longitud) y la dirección que escribió salían de Divoox hacia la medición de anuncios en cada búsqueda. La política de privacidad no dice que eso se comparta.

## Riesgo y consecuencias

Toca el camino portada → app, el paso que más se usa. Si la app no encontrara lo guardado, la persona vería la app con su última ubicación o el GPS, y tendría que escribir la dirección otra vez; no se rompe ningún pedido ni cobro. Las pruebas cubren guardar y tomar una sola vez, el navegador que no deja guardar (se llega igual, por la consulta) y el enlace viejo. La medición del paso portada → app se conserva: `/app/` se sigue midiendo, solo deja de llevar esos datos. El recorrido que abre la app con el enlace viejo sigue sirviendo.

## Cómo se vuelve atrás

Revertir el commit por el tren: el buscador vuelve a mandar la dirección en la consulta. Alrededor de una hora.

## Respuesta del dueño

Contesta:
Qué gana:
Qué puede romper:
¿Puede esperar a la 1.0?:
