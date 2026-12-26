# Web pública de Divoox · El enlace compartido del viaje muestra el mapa en vivo con la ruta real

Módulo: web
Tipo: normal
Autor: sesión Driver y mapas (M5), rama fase-mapa-enlace-compartido-26dic
Ordenó: Gerencia
Cita: «Richard AUTORIZÓ en el chat de control (26 dic 2026, respondiendo "Acepto" a "¿Autorizas romper el congelamiento de web, para el mapa en el enlace compartido del viaje, su guía pública y el recibo de viaje?")… Lo tuyo: el mapa en la página del enlace compartido del viaje y la guía de Docs con capturas en español e inglés»
Commit:

Nota del autor sobre la cita: la autorización de Richard me llegó por un mensaje de Gerencia entre sesiones, no escrita por él en este chat. Por eso el papel dice «Ordenó: Gerencia» y cita a Gerencia; no pongo en boca de Richard una frase que yo no leí. Si el dueño contesta que puede esperar, este cambio no entra hasta que Richard escriba su frase.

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

Contesta: revisor-calidad (dueño de «web»), 25 dic 2026, sobre 33dcb1b5a62.

Qué gana: quien recibe el enlace (el familiar, o la persona sin app para quien se pidió el viaje) ve el carro y la ruta dentro de la página, sin salir a Google Maps. Es una función nueva: no arregla nada roto. Hoy la página muestra el estado, el código, Seguridad y el enlace a la ubicación del conductor.

Qué puede romper: la página que abre una persona sin cuenta durante el viaje. En 33dcb1b5a62 hay dos fallos: la marca del conductor se pinta al comienzo de la línea guardada y no donde va el carro (`ViajeCompartido.tsx`, `carroEnElMapa(carro, vigente)`), y la cámara vuelve a encuadrar con cada ubicación (falta `deslizar`). Además, falta comprobar si el mapa de Google, al cargarse en `/ride/<código>`, envía a Google la dirección con el código secreto (C-ENLACE-SECRETO-NO-SALE); no lo capturé. Suma una carga de mapa por visita.

¿Puede esperar a la 1.0?: Sí. Nada de clientes ni de dinero queda roto sin este cambio, y la carta dice que ante la duda puede esperar. La frase exacta que la carta pide («autorizo romper el congelamiento de `web`», con «Ordenó: Richard») no está en este papel: lo que hay es un «Acepto» citado por Gerencia. No firmo. Si Richard escribe la frase, el cambio entra cuando esté corregido y con su visto bueno de revisión.
