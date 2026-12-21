# Llamar a su número en el viaje (C-LLAMADA-NUMERO)

Módulo: viajes
Tipo: normal
Autor: sesión de llamadas del viaje (Claude)
Ordenó: Richard
Cita: «Yo diría que sería mejor colocar los números de allí, el del usuario, el del cliente, y que la llamada sea desde su teléfono… es mejor que tenga esas dos opciones, voz IP y directo del número… Vamos a trabajar en la otra opción, va a ser mucho mejor.»
Commit: pendiente

## Qué se cambia

Durante un viaje activo (asignado, conductor llegó o en curso), en los países encendidos en Configuración (nace con Venezuela), el viaje que ya cargan Driver y Divoox trae el celular del otro: el conductor ve el de quien pidió el viaje y el pasajero el del conductor. Debajo de «Llamar por la app» aparece «Llamar a su número», que abre el marcador del teléfono. Si la llamada por internet falla, no contesta o la rechazan, la pantalla de la llamada ofrece ese mismo botón. Tocarlo queda anotado como `numero_marcado` en `llamadas_viaje`. Archivos: `apps/servidor/src/rutas/llamadaApp.ts`, `apps/servidor/src/mudanza.ts`, `packages/movil/src/LlamadaPorApp.tsx`, `packages/movil/src/llamadaApp.ts`, `apps/panel/src/panel/LlamadaAppConfig.tsx` y la política de privacidad.

## Por qué

En la base central de producción, del 18 al 21 de diciembre, hubo 108 llamadas por la app en 50 viajes de Venezuela y solo 31 se contestaron (22 viajes lograron hablar). Los usuarios reportan en los grupos que se pasan el número por el chat para llamarse cuando se pierden, porque el internet móvil allá es malo. La línea del teléfono no depende del internet.

## Riesgo y consecuencias

El número del otro queda a la vista de los dos del viaje: después del viaje se pueden llamar por fuera de Divoox (Uber y DiDi lo esconden por eso). Si la comprobación de quién pide fallara, otra cuenta podría ver un celular: la prueba `C-LLAMADA-NUMERO` cubre al extraño, el viaje terminado y el país apagado, y se vio en rojo con el fallo puesto. No toca dinero, tarifas ni el estado del viaje. La llamada la cobra el operador de cada uno.

## Cómo se vuelve atrás

En el panel, Configuración → «Llamada por la app» → «Llamar a su número», desmarcar Venezuela: al instante el servidor deja de mandar el número y el botón desaparece en la próxima carga del viaje, sin compilar. Si hiciera falta quitar el código, se revierte el commit por el tren.

## Respuesta del dueño

Contesta:
Qué gana:
Qué puede romper:
¿Puede esperar a la 1.0?:
