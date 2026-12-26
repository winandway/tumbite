# Web pública de Divoox · Página del recibo de saldo que se abre con un enlace secreto

Módulo: web
Tipo: normal
Autor: desarrollador (rama fase-saldo-recibo-fiado)
Ordenó: Richard
Cita: «autorizo romper el congelamiento de web» — escrito por Richard en el chat de control de Gerencia el 26 de diciembre de 2026, hacia las 03:56 UTC, en el mismo mensaje en que autorizó billetera, y pasado a esta sesión por Gerencia. Su pedido original, del 25 de diciembre: «cuando uno le recarga al usuario, uno no ve el ticket o la factura… que se genere un ticket cada vez, para yo poderle mandar el ticket por WhatsApp y llevar un control de que él sepa cuánto debe».
Commit:

## Qué se cambia

En el módulo: un archivo nuevo, `apps/panel/src/sitio/ReciboSaldoPublico.tsx`, que dibuja el recibo de una carga de saldo cuando alguien abre el enlace que el equipo le mandó por WhatsApp (`/balance-receipt/<llave>` y `/es/balance-receipt/<llave>`). Muestra el logo, el número del recibo, el monto, el nombre de pila, el motivo y la fecha, y un botón para bajar el PDF. Fuera del módulo: nueve líneas en `apps/panel/src/App.tsx` que mandan esa dirección a la página nueva. No cambia la portada, el pie, el menú, ningún texto de las páginas que ya existen ni el mapa del sitio.

## Por qué

Es la mitad visible del pedido de Richard del 25 de diciembre de 2026 (caso C-6 de Gerencia): poder mandarle al conductor, por WhatsApp, el recibo de cada carga de saldo. Hoy no existe ningún comprobante que se pueda compartir. El recibo se guarda en el servidor (candado C-FIADO-RECIBO, papel de billetera del 25 de diciembre); sin esta página, el enlace que se comparte no tendría dónde abrirse.

## Riesgo y consecuencias

La página solo existe para una dirección con una llave de 43 caracteres al azar; cualquier otra dirección sigue como estaba. No se indexa (lleva `noindex` y el servidor responde con la cabecera que lo impide), no entra en el mapa del sitio y su dirección está en la lista de enlaces secretos, así que no viaja a la medición de anuncios. Solo muestra lo mínimo: ni apellido, ni celular, ni quién hizo la carga, ni lo que la persona debe. Si saliera mal, el efecto sería que un recibo compartido no abre; no toca pedidos, cobros ni el resto de la web. Después de la respuesta del dueño (26 dic) se corrigieron sus dos observaciones: ante un fallo de red la página ya no muestra el error en crudo, dice que no pudo abrir el recibo y deja reintentar; y tiene sus pruebas automáticas en `apps/panel/src/panel/SaldoFiado.test.tsx` (lo mínimo, sin indexar, enlace que no existe y fallo de red). La prueba en navegador contra el servidor local abre la página en español y en inglés y comprueba que no dice el apellido ni el nombre de quien cargó.

## Cómo se vuelve atrás

Revertir el commit por el tren: la dirección deja de existir y el enlace cae en la página de «no encontrado». Alrededor de una hora. Los recibos guardados no se pierden.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: el enlace que se manda por WhatsApp abre en el celular una página clara con el recibo, en español o en inglés, además del PDF.
Qué puede romper: poco, porque es una ruta nueva y aislada; pero toca el enrutador de toda la web (`App.tsx`), la página no tiene prueba automática y ante un fallo de red muestra el error en crudo.
¿Puede esperar a la 1.0?: sí, porque el mismo recibo ya sale en PDF desde el servidor y el mensaje de WhatsApp puede enlazar ese PDF sin tocar la web; solo dejaría de esperar si Richard escribe «autorizo romper el congelamiento de web».
