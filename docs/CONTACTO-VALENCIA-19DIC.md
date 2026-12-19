# Divoox · Comunicación en Valencia

## Alcance

Base 74ce153 y corrección 9466602. Piloto apagado sin configuración. Solo VE-CAR-VALENCIA, viajes de pasajeros, sin terceros ni menores identificados. Consentimiento previo solo para el primer turno o explícito en el turno vigente. Se requiere conexión al autorizar y al pedir un número. El receptor que ya autorizó puede recibir la llamada celular con la aplicación cerrada. Sin autorización mutua, chat y LiveKit. No hay marcación automática. Retirar acceso no borra historiales, contactos ni el identificador de la SIM. Máximo de tres solicitudes de marcación por rol y turno y dos horas por consentimiento como límites propuestos.

## Evidencia y límites

Resumen de Richard del 19 de diciembre, pendiente de contrastar con los archivos originales. De 21 motos con una asignación, 8 con mensajes del conductor, 5 con respuesta y 3 sin ella. Las tres terminaron canceladas sin llegada ni llamada registrada. El permiso se observó denegado posteriormente y no había dispositivo activo en la consulta. Una marca de SMS enviado. No inferir el estado anterior, causalidad ni identidad de los informantes. Siete llamadas por app con una aceptación en la cohorte. La ventana del panel cubre viajes de pasajeros y excluye reasignaciones. No comparar directamente con el subconjunto de motos.

El cliente anterior podía confirmar mensajes posteriores a la descarga. El servidor nuevo acepta el límite hasta y admite versiones anteriores. Visto significa lote descargado en chat abierto, no comprensión humana. En chatViaje, tras guardar y moderar se comprueba bloqueo, se llama a notificar y se suma aceptación web y Expo. Un ticket no prueba recepción, pantalla ni lectura. El flujo de chat no consulta por sí mismo el recibo del ticket. Si falla notificar y devuelve null tampoco entra al respaldo. Revisar la campana, tokens por aplicación, permisos con fecha, bajas DeviceNotRegistered y recibos APNs/FCM donde existan. La app cerrada o restringida por batería no garantiza audio ni ejecución en segundo plano.

Para los dos SMS no acreditados, cruzar por operación, motivo y hora la reserva sms_respaldo_viaje y el resultado sms_enviados sin extraer teléfonos ni texto. Sin reserva, revisar aviso aceptado, bloqueo, excepción, interruptor, teléfono ausente, deduplicación y tres reservas diarias por persona. Con reserva sin salida, revisar consentimiento, plantilla, tope y proveedor. No repetir envíos. Llamada LiveKit aceptada no prueba audio bidireccional. El panel mide solicitudes al servidor para marcar, no el inicio ni la conexión celular. El acercamiento es una reducción de 100 m desde la primera muestra observada, no prueba exacta de salida. Puede faltar por GPS, señal o trayectos cortos.

## Alternativas y fuentes

- [Ridery](https://api.ridery.app/privacy) y [Yummy](https://www.yummysuperapp.com/privacy-policy) describen números generalmente protegidos y canales enmascarados respectivamente. [Uber](https://help.uber.com/es/riders/article/contacta-amb-un-conductor?nodeId=0e0bbf4e-2a95-42b6-9bc2-2566e8bd98dc) documenta anonimización. [DiDi Panamá](https://web.didiglobal.com/pa/centro-de-ayuda/quiero-comunicarme-con-mi-socio-conductor/) ofrece chat y teléfono. [inDrive](https://indrive.com/legal) condiciona los canales a la ubicación. No se observaron carreras ajenas.
- [Android](https://developer.android.com/guide/components/intents-common.html) e [iOS](https://developer.apple.com/library/archive/featuredarticles/iPhoneURLScheme_Reference/PhoneLinks/PhoneLinks.html). Enlace tel, sin acceso a llamadas, contactos ni historial. Tarifa del plan de la SIM. Ocultar el identificador de origen no protege el destino del marcador. LiveKit usa datos y micrófono.
- [Twilio](https://www.twilio.com/en-us/voice/pricing/ve) publica USD 0,1739/min a móviles, unos 0,3478/min por dos tramos salientes simultáneos antes de extras. [Glee](https://gleetelecom.com/rates/venezuela/) publica terminación para Digitel, Movistar y Movilnet, con número local bajo consulta. No hay validación de número entrante, identidad protegida, llamadas cruzadas, precio contractual ni cobertura efectiva. Conservar la intermediación de Estados Unidos sin ampliarla.
- [Apple](https://developer.apple.com/app-store/review/guidelines/), [Google Play](https://support.google.com/googleplay/android-developer/answer/10144311) y [Expo](https://docs.expo.dev/push-notifications/what-you-need-to-know/). Antes de activar, revisar privacidad local, uso de número vinculado a la cuenta para funcionalidad, entrega al otro usuario con consentimiento, declaraciones App Privacy y Seguridad de datos, y explicar en notas a revisión el interruptor, la ciudad y cómo probar ambos roles con cuentas controladas.

## Prueba y reversión

Tras revisión independiente, verificar rama, pantallas y tren. Probar en entorno aislado con dos teléfonos del equipo, nunca clientes. Primero solo orientación, después teléfono. Cruzar Android e iOS y alternar roles. Probar Digitel, Movistar y Movilnet, doble SIM, señal débil, datos apagados en cada extremo, primer y segundo plano, cierre y cierre forzado, bloqueo de pantalla, ahorro de batería, permiso denegado y restaurado, reinstalación, app anterior y nueva, referencia errónea y mover recogida. Confirmar punto, ruta, ETA si disponible, aviso, PIN y llegada. Probar cancelar el marcador sin inferir resultado, audio ida y vuelta, silencio y altavoz, retirar permiso, bloqueo y reasignar antes y después de abrir el marcador. Registrar solo versión, plataforma, red, tiempos y resultados.

No activar con una fuga, un acceso de la pareja anterior o una prueba física pendiente. Si aumentan errores o cancelaciones frente a la cohorte comparable, seleccionar Apagado en Configuración, junto al respaldo SMS. Confirmar que la consulta de contacto queda denegada y la ficha pierde piloto. Conservar LiveKit y chat. El marcador ya abierto puede conservar el número. Revertir por el tren sin borrar tablas. Requiere APTO de tiendas y respetar revisiones pendientes.

## Anexo de revisión para ambas tiendas

Borrador para añadir a las notas vigentes de cada aplicación. Mantener sus instrucciones de acceso y los demás servicios declarados. Comprobar en la compilación final que el revisor puede usar los dos roles en la zona de ensayo y que la modalidad indicada coincide con la configuración. No adjuntar números de clientes.

### Español

Divoox permite al pasajero confirmar la recogida en el mapa y responder voluntariamente. Divoox Driver utiliza ubicación mientras el conductor está conectado o tiene un viaje activo, incluso en segundo plano con autorización, para recibir ofertas y actualizar el recorrido. Los avisos dependen del permiso y de la conexión. Aceptar el viaje permite ir al punto sin esperar un mensaje.

En Valencia, Venezuela, el piloto puede estar apagado, mostrar solo orientación o incluir el marcador telefónico. Con las cuentas de revisión, solicitar moto o carro, permitir contacto opcional durante la búsqueda y aceptar desde Driver. Verificar las respuestas rápidas y la llamada privada por la app. Para usar «Llamar por teléfono», ambos deben permitir compartir sus números reales. Confirmar y cancelar en el marcador del sistema. El permiso previo vale para la primera asignación. Verificar que retirarlo, reasignar o finalizar corta el acceso. El historial del teléfono puede conservar el número. Divoox registra solicitudes de marcación y desconoce si se contestaron.

### English

Divoox lets riders confirm their pickup on the map and optionally reply. Divoox Driver uses location while online or on an active trip, including in the background with permission, to receive offers and update the route. Notifications depend on permission and connectivity. Drivers can navigate to pickup as soon as they accept.

In Valencia, Venezuela, the pilot can be off, guidance only, or guidance with phone calls. Use the review accounts to request a motorcycle or car ride, optionally allow phone contact during the search, then accept in Driver. Check quick replies and private in-app calling. Both people must agree to share their real numbers to use the system dialer. Confirm and cancel in the dialer. Advance permission covers the first assignment only. Verify that withdrawal, reassignment or ending the ride removes access. Phone history may retain the number. Divoox records dial requests and cannot tell whether the call was answered.

## Registro de campo

En ensayo, usar un pasajero y dos conductores del equipo. Colocar A junto al pasajero después de un traslado de 3 km y B entre 500 y 1.000 m. Repetir con A estacionado diez minutos y tras recuperar red. Alternar moto y carro, Android e iOS y las condiciones anteriores. Para cada intento registrar versiones, estado de pantalla, permisos, edad y precisión del GPS, distancia al punto en el teléfono, al recibirla y al despachar, orden de ofertas, aviso, recibo, descarga, sonido observado, aceptación, audio, llegada, PIN y fin. Sin identificadores ni coordenadas. Registrar las ausencias de datos como desconocidas. Separar el caso de A ya en el punto al evaluar el acercamiento de 100 m.
