# Web pública de Divoox · El enlace compartido del viaje muestra el mapa en vivo con la ruta real

Módulo: web
Tipo: normal
Autor: sesión Driver y mapas (M5), rama fase-mapa-enlace-compartido-26dic
Ordenó: Richard
Cita: «autorizo romper el congelamiento de web para el manual de Comercios y el mapa del enlace compartido»
Commit:

Nota del autor sobre la cita: Richard escribió esa frase él mismo en el chat de control (la sesión de Gerencia) el 26 de diciembre de 2026 hacia las 04:29 UTC. A mí me llegó copiada textual por Gerencia en un mensaje entre sesiones; yo no la leí en mi chat. Antes, hacia las 03:56 UTC, había escrito también «autorizo romper el congelamiento de web». Lo dejo dicho para que quien revise sepa de dónde sale.

## Qué se cambia

En el módulo: solo `apps/panel/src/sitio/ViajeCompartido.tsx` (y su prueba). La página del enlace compartido (`/ride/…`) hoy no tiene mapa: muestra el estado del viaje y un enlace que saca a la persona a Google Maps con un punto. Ahora muestra, dentro de la página, el mapa en vivo con el conductor encajado sobre la ruta real por las calles, la recogida mientras viene y el destino con el pasajero a bordo. Fuera del módulo: el servidor entrega esa línea a quien tiene el enlace (`GET /datos/publico/viaje/:codigo/ruta-mapa`) y la lógica de la ruta pasó a la pieza compartida.

Actualización tras la devolución del dueño (26 dic): corregidos los dos fallos (el carro se pinta en el comienzo de lo que falta por recorrer, y la cámara ya no se reencuadra: la marca se desliza). La duda de privacidad se comprobó y era cierta: el mapa de Google manda la dirección de la página. Por eso este mapa ya no se carga en la página: va en el marco de dirección fija de C-MAPA-EN-MARCO (cambio aparte, `2026-12-26-web-mapa-en-marco.md`), del que este depende. El recorrido de Carro abre un enlace real y falla si el código sale del sitio.

## Por qué

Richard hizo un viaje real de Carro en Novi el 25 de diciembre y pidió que el cliente vea por dónde va, como en Uber, y que la web del seguimiento quede igual (orden por Gerencia del 26 dic). El enlace compartido es lo que recibe el familiar del pasajero y la persona sin app para quien se pidió el viaje: es justo quien más necesita ver por dónde va el carro. Dejarlo sin mapa mientras la app ya lo tiene es dejar la función por la mitad.

## Riesgo y consecuencias

La página es pública y sin cuenta. Riesgos: (1) cada visita con viaje en marcha carga un mapa de Google; es una carga por visita, sin consultas de rutas nuevas (la línea es la que el servidor ya guardó). (2) Si el mapa fallara, la página sigue mostrando el estado, el código, el botón de Seguridad y el enlace de siempre: el mapa es un bloque aparte. (3) Privacidad: no se muestra nada que la página no mostrara ya (ubicación del conductor y direcciones); con el viaje terminado no entrega nada. No toca dinero.

## Cómo se vuelve atrás

Revertir el commit por el tren: la página vuelve a mostrar solo el enlace a Google Maps. Alrededor de una hora. Sin llave de mapas en la compilación del panel, el mapa no aparece y queda el enlace de siempre.

## Respuesta del dueño

Contesta: revisor-calidad

Qué gana: quien recibe el enlace (el familiar, o la persona sin app para quien se pidió el viaje) ve el carro y la ruta dentro de la página, sin salir a Google Maps. Es una función nueva: no arregla nada roto.

Qué puede romper: la página que abre una persona sin cuenta durante el viaje. En ea8f3a738b8 están corregidos la marca del carro, el reencuadre con cada ubicación y la carga de Google en una página con código. El fallo de encuadre al pasar de la recogida al viaje quedó corregido en 2bdde5eed57; no se ha visto en un navegador con el mapa de Google pintado, así que al publicar se comprueba en `/ride/` que pinta, que encuadra al cambiar de tramo y que el código no sale. Suma una carga de mapa por visita y depende del marco de C-MAPA-EN-MARCO.

¿Puede esperar a la 1.0?: Sí. Nada de clientes ni de dinero queda roto sin este cambio. Entra porque la cita trae la frase de Richard con «Ordenó: Richard»; la acepto como la trae Gerencia, por su regla de que una autorización suya citada por Gerencia vale. No la leí de su mano.

Contestado el 25 dic 2026 como dueño de «web», sobre ea8f3a738b8. Revisión del cambio: VISTO BUENO en 2bdde5eed57.
