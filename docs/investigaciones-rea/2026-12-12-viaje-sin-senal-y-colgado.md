# Ficha: conductor sin pasajero, sin señal y viaje colgado

Fecha: 2026-12-12. Puesto: investigador. Método: documentación pública y observación de páginas de ayuda y blogs de ingeniería. No se usó REA sobre apps de terceros, ni cuentas, ni tráfico ajeno (límite legal del proyecto). Alcance: lado del CONDUCTOR. País de destino del hallazgo: Venezuela (y todos los países, salvo donde se diga lo contrario).

## 1. Pasajero que no aparece (no-show)

- [DOC] Uber: la espera por «wait time» empieza a cobrarse al pasajero 2 minutos después de que el conductor llega (5 en Uber Black, salvo aeropuertos con 2). Depende de la ciudad. Un pasajero con cargo de cancelación o no-show no paga además el de espera. https://help.uber.com/h/22b6db22-0f86-4765-ac72-da549a2302d7
- [DOC] Uber: la hora de llegada que cuenta para la ventana se mide por GPS y puede no coincidir exactamente con la posición real. Misma página.
- [DOC] Uber: si el pasajero cancela cuando el conductor ya va hacia la recogida, el conductor puede ganar igual la tarifa de no-show/cancelación. https://www.uber.com/us/en/blog/extra-pay-for-extra-time/ (resumen de buscador; el número exacto de minutos de la ventana no lo confirmé en una página oficial vigente: [NV]).
- [OBS] Uber 2016: prueba de ventana de 5 minutos antes de cobrar no-show completo. Prensa, antigua: https://www.engadget.com/2016/04/28/uber-tests-stricter-waiting-time-charges-for-late-passengers/
- [DOC] Lyft: el conductor toca «llegué», espera a que el temporizador llegue a cero, intenta llamar y entonces marca no-show. En viajes compartidos, mínimo 120 segundos por pasajero (hasta 5 min dinámicos en no emparejados). El no-show cobra al pasajero y la tarifa suma a las ganancias del conductor. https://www.lyft.com/hub/posts/ratings-and-cancellations
- [DOC] Lyft: el conductor puede cancelar desde el menú del viaje y elegir «no cobrar» si el pasajero no tiene la culpa; por seguridad puede cancelar y avisar a soporte. Misma página.
- [OBS] Lyft: la duración típica del temporizador estándar es de unos 5 minutos y de unos 10 en Lux; viene de blogs de terceros, no de Lyft: [INF]/[NV]. https://www.ridesharingdriver.com/lyft-cancellation-fee-how-can-you-avoid-the-5-charge/
- [DOC] DiDi (Australia): si el pasajero no está, el conductor lo llama; hay cargo de cancelación si esperó al menos 3 minutos en el punto. Otra página de DiDi Australia dice que el «waiting fee» solo empieza tras 5 minutos de espera. https://web.didiglobal.com/au/help-center/what-should-i-do-if-the-rider-is-not-at-the-pickup-location-when-i-arrive y https://web.didiglobal.com/au/help-center/waiting-fee . Las dos cifras (3 y 5) son de Australia y de productos distintos; Venezuela: [NV].
- [DOC] inDrive: esperar 5 minutos en el punto, intentar contacto por llamada o chat en la app, luego menú «Problema con el viaje» > «El pasajero no apareció». Consecuencia al pasajero: baja la calificación y, si se repite, se bloquea el perfil. https://indrive.com/help/support-and-safety/what-if-the-passenger-or-driver-doesnt-show-up (el cargo en dinero al pasajero no se menciona: [NV]).
- [DOC] Bolt: el conductor solo puede tocar «Llegué» a 150 m o menos del punto; debe esperar al menos 5 minutos y contactar al pasajero antes de cancelar con tarifa. Sin tarifa si toca «Llegué» o cancela estando lejos, si pide al pasajero que cancele, o si no iba rumbo al punto (puede haber cancelación automática sin pago). En efectivo la tarifa no es automática: se pide a soporte. https://bolt.eu/en-my/driver/guide/cancellation-fee/
- [DOC] Bolt: el pasajero no paga cargo si el conductor cancela antes de cumplir los 5 minutos en el punto. Misma página.
- [DOC] Bolt: se permite mover el auto mientras espera solo si no puede estacionar con seguridad, y debe quedarse cerca. Misma página.
- [OBS] Cancelación libre por el conductor: en Lyft y Bolt el conductor puede cancelar en cualquier momento, pero sin tarifa de no-show si no cumplió llegada y espera; Bolt además lo registra en su tasa de cancelación del conductor. Grab (no pedido, referencia): https://grab.com/my/blog/driver/passenger-no-show-cancellation-feature
- [INF] Patrón común: tope de espera mínima de 3 a 5 minutos tras «llegué» verificado por distancia o GPS, intento de contacto obligatorio en la app, y solo entonces cobro al pasajero. Cancelación automática por espera máxima no encontrada en ninguna fuente pública: [NV].
- [INF] Cuando el conductor no estaba en el punto, ninguna de las plataformas revisadas cobra al pasajero por no-show: el cobro depende de «llegué» válido (Bolt lo dice explícito; en Uber/Lyft se infiere de que la ventana arranca con la llegada).

## 2. Sin señal / sin conexión

- [DOC] Uber, blog de ingeniería «Driver App Optimistic Mode»: la app del conductor permite iniciar y terminar viaje sin conexión; usa la última estimación de tarifa recibida del servidor; las acciones se encolan, se guardan en disco (sobreviven a reinicios de la app) y se envían al volver la red; si el servidor rechaza una acción, la app vuelve al estado anterior y muestra error; si una solicitud dependiente espera demasiado, falla con error de red (sin valor de tiempo publicado). https://www.uber.com/blog/driver-app-optimistic-mode
- [DOC] Uber, pagos en efectivo del conductor: las peticiones fallidas se anotan, guardan y reintentan al volver la conectividad. https://eng.uber.com/driver-app-cash-payments/
- [OBS] Un artículo secundario indica que a veces el conductor debe llegar a una zona con señal para cerrar el viaje. Es contradictorio con el modo optimista en casos de tiempo agotado: [INF] límite real existe pero no se publica.
- [NV] Lyft Driver, DiDi conductor, inDrive y Bolt: no hallé documento público sobre iniciar o terminar sin conexión ni sincronización posterior. No se afirma que no lo hagan.
- [NV] Páginas de ayuda de Uber para «sin red al terminar viaje» no aparecieron en la búsqueda; solo el blog de ingeniería.

## 3. Viaje colgado / no se puede terminar

- [DOC] Uber (anuncio 2017): si el conductor olvida marcar inicio o fin, puede actualizar el viaje y ajustar la tarifa. Referido en búsqueda; no abrí la página: [OBS]. https://phys.org/news/2017-07-uber-latest-drivers.pdf
- [DOC] Uber: el pasajero puede pedir revisión si la tarifa final sube sin cambio de ruta; Uber revisa y ajusta si procede. https://help.uber.com/h/f5a6c432-2a21-431e-966d-623087cb24e2
- [OBS] Casos de prensa: viaje sin terminar por el conductor que siguió corriendo horas; Uber reconoció que no se terminó pero la primera respuesta fue negar el ajuste. https://viewfromthewing.com/passenger-took-an-uber-to-the-airport-driver-kept-the-trip-running-increasing-fare-168/ . Anécdota, no política.
- [INF] La responsabilidad de terminar el viaje es del conductor; el cierre posterior lo hace soporte con revisión de tarifa (por «Fare review» en la app o por teléfono). Cierre automático por tiempo no encontrado en fuentes públicas de Uber, Lyft, DiDi, inDrive ni Bolt: [NV].
- [NV] Cualquier tiempo concreto de cierre automático de un viaje colgado.

## Qué aplica a Divoox

Reglas propuestas (las cifras son decisión de producto basada en el rango observado 2 a 5 minutos; no son un dato de mercado confirmado por país):

1. «Llegué» solo se habilita a 150 metros o menos del punto de recogida (Bolt, [DOC]). Sin «llegué» válido, no hay cobro al pasajero ni marca de no-show.
2. Espera mínima de 5 minutos desde «llegué» antes de poder marcar «no se presentó» con cargo (Bolt, inDrive [DOC]; Lyft y DiDi usan temporizador propio). Mostrar el cronómetro al conductor.
3. Antes de marcar no-show, exigir intento de contacto en la app (llamada o chat), como Lyft, inDrive y Bolt.
4. El conductor puede cancelar siempre, pero sin cargo al pasajero si no hay «llegué» válido o no esperó 5 minutos; esa cancelación se anota en su tasa de cancelación.
5. Con señal nula: permitir en la app del conductor «llegué», «iniciar» y «terminar» sin conexión, guardando la hora y la posición local, usando la última tarifa estimada y sincronizando al volver la red (modelo optimista de Uber [DOC]). El servidor valida al sincronizar y, si rechaza, la app avisa en lenguaje claro y deja el viaje en revisión, no lo borra.
6. Al sincronizar, el servidor toma como momento real el sellado por el teléfono (con tope de diferencia razonable) y no el de recepción, para no cobrar de más al pasajero por el tiempo sin señal. [INF]
7. Viaje colgado: si pasan más de 30 minutos tras la llegada estimada a destino sin cierre (cifra propuesta [INF], no hay referente público), el servidor lo marca «por revisar» y avisa al conductor y a soporte; soporte lo cierra con la última posición válida y recalcula la tarifa con distancia y tiempo hasta ese punto. Ningún cierre automático cobra más que la tarifa hasta la última posición conocida.
8. El pasajero puede pedir revisión de tarifa y el conductor puede corregir inicio o fin dentro de las 24 horas siguientes (ajuste con aprobación de soporte, siguiendo la idea de Uber 2017 [DOC/OBS]). Cada ajuste queda registrado con quién lo hizo.

Pruebas de aceptación sugeridas: sin «llegué» a más de 150 m no se activa el cobro de no-show; a los 4 min 59 s el botón sigue inactivo; terminar sin red y sincronizar tras reinicio de la app; viaje sin cierre a 30 min pasa a «por revisar» y soporte puede cerrarlo con tarifa topada.
