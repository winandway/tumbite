# Camiones como avisos clasificados: investigación y decisión

**Fecha:** 26 dic 2026 · **Rama:** fase-camiones-clasificados-26dic · **Quién pidió:** Richard · **Puesto:** investigador
**Países:** el servicio es para Venezuela. La entrada se ve desde cualquier país. Moto, Carro y la Carga de precio fijo no cambian.

## 1. Referencia estudiada

| Referencia                        | Qué parte                                                                      |
| --------------------------------- | ------------------------------------------------------------------------------ |
| uShip                             | Publicar, comparar ofertas, reservar, pagos, datos de contacto                 |
| inDrive (fletes)                  | Precio propuesto, contraoferta, comisión prepaga. Su sitio bloqueó REA         |
| Lalamove                          | Guía del conductor, billetera                                                  |
| Airbnb, eBay, Mercado Libre       | Solo la política de contacto antes de contratar (Airbnb, además, calificación) |
| Thumbtack, TaskRabbit             | Reseñas y cargo de cancelación                                                 |
| Central Dispatch, Super Dispatch  | Avisos de carga a transportistas                                               |
| Nuestro código y sitio de pruebas | Lo que ya existe                                                               |

Estudios de Richard: son de comida y no hablan de fletes.

## 2. Evidencia y sus limitaciones

**Paquete:** `evidencia-rea-2026-12-26-camiones-clasificados.json.gz` (18 registros de `capture_browser_scenario`, navegador sin ventana, sin cuentas ni clics).
SHA-256 del archivo: `78d504179d6aae7abd636659f96bde9e175f4ee0329516888ae98b572d15f451`. Cada [REA] lleva el inicio de su `evidence_id`.

### 2.1 Lo que sí se vio con REA

| Id            | Página                                   | Qué muestra                                                                                                                                                                                                                                  |
| ------------- | ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ev_91f42a24` | uship.com/learn/shippers/getting-started | Se publica qué se envía, recogida, entrega y fechas deseadas. Los transportistas ofertan. El cliente compara reseñas, envíos cancelados, credenciales y equipo. Luego se coordina por la mensajería propia                                   |
| `ev_a7d69e25` | uship.com/safeshipping/contactinfo       | Publicar o pedir datos de contacto antes de reservar viola su acuerdo. Pide marcar el contenido y reservar solo aceptando una cotización en el sitio                                                                                         |
| `ev_0be884a9` | uship.com/learn/shippers/secure-payments | Dos formas: pago total retenido hasta confirmar la entrega, o depósito al reservar y el resto directo al transportista en la entrega (envíos grandes o ciertas categorías)                                                                   |
| `ev_c902fda0` | uship.com/learn/carriers/secure-payments | El cliente paga al reservar, recibe un código y lo entrega al recibir. Con ese código el transportista libera el pago                                                                                                                        |
| `ev_8510ad13` | lalamove.us, guía del conductor          | La oferta muestra tipo, recogida y destino, distancias, tarifa, vehículo y notas. Sin penalidad por pasar. Llamada en la app después de aceptar. Foto al recoger; foto o firma al entregar. En efectivo se cobra antes de tocar «Completado» |
| `ev_35a068fc` | airbnb.com/help/article/209              | Prohíbe sacar la comunicación de la plataforma antes de reservar. Bloquea mensajes con palabras o números que puedan ser datos de contacto                                                                                                   |
| `ev_d7252ba5` | airbnb.com/help/article/2799             | Antes de reservar toda la comunicación va dentro. Sanciones: aviso, suspensión o retiro                                                                                                                                                      |
| `ev_795f5485` | airbnb.com/help/article/13               | Las dos partes califican. Plazo de 14 días. Se publica cuando ambos enviaron o al vencer el plazo. Con cancelación antes del día, nadie califica                                                                                             |
| `ev_50d0945d` | help.thumbtack.com, pedir reseñas        | El profesional puede pedir la reseña al terminar el trabajo                                                                                                                                                                                  |
| `ev_767b0e71` | staging.tumbite.com/docs                 | Nuestro Docs de pruebas. La captura no aporta nada sobre camiones                                                                                                                                                                            |

### 2.2 Lo que REA no pudo ver (no se saltó ninguna verificación)

| Id            | Página                                         | Resultado                                                                                                                                                            |
| ------------- | ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ev_c3c84291` | indrive.com, pagos de servicio                 | 403 de CloudFront                                                                                                                                                    |
| `ev_3166f2a3` | help.uship.com                                 | Verificación contra robots                                                                                                                                           |
| `ev_fad1e085` | ebay.com, datos de contacto                    | Verificación contra robots                                                                                                                                           |
| `ev_c973cf5b` | lalamove.com/en-sg/tnc/driver                  | 404: la página ya no existe                                                                                                                                          |
| `ev_2fc1b613` | help.thumbtack.com/article/responding-to-leads | 404                                                                                                                                                                  |
| `ev_99aa1edb` | lalamove.com/en-ae/faq                         | Cargó, sin nada útil para estas preguntas                                                                                                                            |
| `ev_36101530` | Billetera de Lalamove Singapur                 | Es la del cliente, no la del conductor. No prueba nada sobre comisiones                                                                                              |
| `ev_d51303bd` | Tribune (Filipinas), 15 jul 2025               | Prensa: inDrive dice cobrar 10 % y reembolsar la comisión en cancelaciones justificadas en menos de 24 h. Vale para viajes en Filipinas, no para fletes en Venezuela |

### 2.3 Fuentes leídas sin REA [DOC]

Salen de resultados de búsqueda (resúmenes), no de la página leída entera. Hay que tratarlas con cautela.

- inDrive, fletes: el cliente describe la carga con foto y propone precio; el conductor acepta, rechaza o contraoferta; el cliente ve precio y calificación. <https://promo.indrive.com/tpost/6vt4ncznu1-indrive-launches-freight-service-in-moro> · <https://www.ajot.com/news/revolutionizing-logistics-indrive-launches-groundbreaking-name-your-price-freight-service-in-south-africa>
- inDrive, comisión: el porcentaje varía por lugar y sale del saldo recargado. La ayuda dice que se cobra al llegar o llamar; un documento legal dice que se aparta al aceptar, se cobra al completar y se libera si no se completa. **Las dos fuentes no coinciden.** <https://indrive.com/help/drivers/what-are-the-charges-and-service-payments> · <https://indrive.com/en-np/legal>
- uShip, cancelación: el cliente cancela antes de la recogida; con pago total se devuelve el 90 %; con depósito se acredita en su cuenta. Las cancelaciones cuentan para un recargo al cliente y no bajan su puntuación. Si cancela el transportista, se anula su cargo y no hay compensación por gastos. <https://help.uship.com/hc/en-us/articles/206464327> · <https://help.uship.com/hc/en-us/articles/205735358> · <https://help.uship.com/hc/en-us/articles/205835908>
- uShip, pagos: pedir el cobro antes de entregar viola la política. <https://help.uship.com/hc/en-us/articles/205735238>
- Airbnb: el teléfono se comparte solo tras la reserva confirmada. <https://www.airbnb.com/help/article/209>
- eBay prohíbe intercambiar datos de contacto antes de la transacción. <https://www.es.ebay.com/help/policies/member-behavior-policies/contact-information-sharing-policy?id=4373>
- Mercado Libre restringe datos de contacto en publicaciones y preguntas. <https://www.mercadolibre.com.ar/seguro_publicacion.html>
- TaskRabbit: cargo al cliente que cancela dentro de las 24 horas. <https://support.taskrabbit.com/hc/articles/46260411471899>
- Central Dispatch: aviso por texto y correo de búsquedas guardadas, con tope de 20 al día en la prueba gratuita. <https://www.centraldispatch.com/resources/carrier-notifications-for-saved-searches>
- Super Dispatch: alertas de carga por correo y texto. <https://support.superdispatch.com/hc/en-us/articles/35619844910099>
- Lalamove Singapur: en efectivo, la comisión sale de la billetera del conductor (documento de 2021). <https://www.lalamove.com/hubfs/SG%20DVR/SG%202021/Lalamove%20Orders%20General%20Info.pdf>

### 2.4 No verificable [NV]

- Cuánto dura abierto un aviso en inDrive o uShip, y cuántas ofertas admiten.
- Si uShip tapa los números por máquina o solo los sanciona.
- Con cuántos datos muestra alguien un precio de referencia de fletes, y cómo lo rotula.
- Cómo califican y cuándo publican uShip e inDrive.
- Qué pasa en inDrive Fletes en Venezuela cuando el conductor no tiene saldo.
- Código abierto: los dos repositorios hallados son pruebas viejas (2020 y 2021) con licencia dudosa. **No se leyó ni se usó código.**
- No se probaron nuestros flujos con sesión ni apps en emulador.

## 3. Diagrama

```mermaid
stateDiagram-v2
  [*] --> Abierto: el cliente publica [DOC uShip/inDrive]
  Abierto --> Abierto: oferta con precio [REA uShip]
  Abierto --> Abierto: chat con aviso amarillo [INF, orden de Richard]
  Abierto --> Vencido: pasó el día de la carga [INF]
  Abierto --> Cerrado: el cliente lo quita
  Abierto --> Propuesto: el conductor envía la tarjeta de acuerdo [INF]
  Propuesto --> Abierto: el cliente pide cambio o no acepta
  Propuesto --> Contratado: el cliente acepta, se aparta la comisión [DOC inDrive]
  Contratado --> CargaRecogida: foto [REA Lalamove]
  CargaRecogida --> EnViaje
  EnViaje --> Entregado: foto o nombre de quien recibe [REA Lalamove]
  Entregado --> Pagado: el conductor confirma el pago móvil [INF]
  Pagado --> [*]: califican los dos
  Contratado --> Cancelado: cualquiera, antes de recoger [DOC uShip]
```

La comisión se cobra al pasar a «Entregado» y se libera al pasar a «Cancelado».

## 4. Comparación con Divoox

| Pieza                                           | Divoox hoy                                                                                                          | Veredicto                                                                    |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Vehículos de carga y quién es camión            | `packages/compartido/src/carga.ts`, `carrocerias.ts`; C-CARGA y C-CARGA-PILOTO                                      | ✅ reutilizar                                                                |
| Carga con precio fijo                           | C-CARGA (reparto de un pedido con precio de la ciudad)                                                              | ✅ se queda; el aviso clasificado es otro camino                             |
| Aviso, ofertas y tarjeta de acuerdo             | No existe                                                                                                           | ❌                                                                           |
| Lista de camiones de la ciudad, conectados o no | No existe                                                                                                           | ❌                                                                           |
| Chat antes del acuerdo                          | `rutas/chatViaje.ts`, tabla `mensajes_viaje` (`schema.sql:4664`): solo con viaje asignado                           | 🟡 falta chat por oferta                                                     |
| Trato a teléfonos en el chat                    | `sinContacto` (`rutas/viajesHistorial.ts:42`) **borra** todo grupo de 7 cifras o más                                | ❌ aquí no sirve: Richard pide avisar, y además borraría montos en bolívares |
| Comisión apartada y cobrada                     | `reservarComisionViaje` (`finanzas/conductor.ts:254`), usada en `rutas/viajes.ts:1011-1058`; sin saldo no se acepta | ✅ reutilizar                                                                |
| Crédito de la ciudad y aviso de saldo bajo      | C-CREDITO-CONDUCTOR, C-SALDO-BAJO                                                                                   | ✅                                                                           |
| Activación legal del prepago                    | `docs/REQUISITO-MONETIZACION-PREPAGO-MULTISERVICIO.md`: no rige sin revisión aprobada                               | 🟡 comprobar la política de carga en Venezuela                               |
| Calificación de dos lados                       | `calificaciones_viaje` (`schema.sql:4457`), una fila por lado                                                       | 🟡 falta publicar a ciegas                                                   |
| Aviso a conductores desconectados               | `agenteOferta.ts`, push y SMS a Venezuela con tope                                                                  | 🟡 reutilizable                                                              |

## 5. Decisión recomendada

Los interruptores viven en el servidor (Configuración, Países y servicios). Todos los números de esta sección son [INF] salvo que se diga otra cosa. Sin pantallas, casillas ni avisos extra.

**Interruptor general:** `camiones_clasificados` (apagado hasta comprobarlo en el sitio de pruebas).

1. **Publicar y recibir ofertas.** Campos: qué lleva, recogida, destino (`CampoDireccion`) y día. Foto y tipo de camión, opcionales. Abierto hasta el fin del día de la carga, con máximo de 7 días y «extender». Sin tope de ofertas. Una oferta viva por camión, que el conductor puede cambiar hasta que haya contrato. El cliente ve precio, foto, capacidad, verificado, estrellas, viajes hechos y cancelados (lo que muestra uShip). Interruptores: `camiones_dias_abierto` (7), `camiones_max_ofertas` (0 = sin tope).
2. **Contacto antes del acuerdo.** Solo avisar, en amarillo, sin bloquear (orden de Richard). El mercado es más duro: Airbnb bloquea [REA] y uShip lo prohíbe [REA]. El detector reconoce el celular venezolano completo (también con espacios y con +58), no cualquier fila de cifras. No usar `sinContacto` para borrar. Después del acuerdo: llamada por la app sin mostrar números; los datos de pago móvil salen en «Entregado». Interruptores: `camiones_contacto` = `avisar` | `tapar`; `camiones_compartir_numero` apagado.
3. **Comisión.** 15 %, y 10 % en Ciudad Guayana (regla de Richard), según la ciudad de recogida. Se aparta cuando el cliente acepta, se cobra en «Entregado» y se libera si se cancela. No se cobra en «Pagado»: depende de que el conductor lo toque. Sin saldo (ni crédito de la ciudad): puede ver avisos, chatear y ofertar, pero no enviar la tarjeta de acuerdo; se le dice cuánto recargar. Si el saldo se fue antes de que el cliente acepte, no nace el contrato. Interruptor: `camiones_comision` (usa `politicas_financieras`).
4. **Cancelación.** Antes de «Carga recogida», cualquiera de los dos, sin cargo en dinero, con motivo. La comisión se libera. Queda contada y visible en el perfil de quien canceló, sin bajar sus estrellas [DOC uShip]. Después de recoger no hay botón: se abre un caso. Interruptor: `camiones_cargo_cancelacion` apagado (cobrar cargos es decisión de Richard).
5. **Quién propone.** El conductor llena la tarjeta (carga, ruta, día, precio). El cliente toca «Aceptar precio» o «Pedir cambio», con el precio que propone. Cada tarjeta nueva anula la anterior. En inDrive propone el cliente y en uShip el transportista. Interruptor: `camiones_contraoferta_cliente` encendido.
6. **Aviso a camiones no conectados.** Notificación a todos los camiones de la ciudad de recogida. Mensaje de texto solo a quien no tiene notificaciones o no abre Driver hace más de un día. Topes: 10 notificaciones y 3 textos al día por conductor, sin textos de 9 de la noche a 6 de la mañana, con enlace para dejar de recibirlos. Interruptores: `camiones_sms`, `camiones_tope_sms` (3), `camiones_tope_push` (10).
7. **Precio de referencia.** Apagado al inicio. Se enciende solo con 10 acuerdos o más, de 3 conductores distintos o más, misma ruta de ciudad a ciudad y mismo vehículo, en 90 días. Muestra la franja central (no el mínimo ni el máximo): «Viajes parecidos se acordaron entre X y Y». Sin fuente de mercado para el umbral [NV]; el 10 copia nuestra regla de calificación pública. Interruptor: `camiones_precio_referencia`.
8. **Calificación.** Se pide en «Pagado», o 24 horas después de «Entregado». Se publica cuando los dos calificaron o a los 14 días [REA Airbnb]. Con cancelación antes de recoger, nadie califica [REA Airbnb]. Interruptor: `camiones_calificacion_ciega` encendido.
9. **Pago directo.** Orden fijo: «Entregado», luego el cliente puede tocar «Ya pagué» y el conductor confirma «Me llegó», que pone «Pagado». El adelanto es un campo opcional de la tarjeta («Adelanto al cargar»), solo anotado: Divoox no lo cobra ni lo garantiza. Base: en Lalamove el efectivo se cobra al entregar [REA] y uShip admite depósito más resto en la entrega [REA]. Interruptor: `camiones_adelanto` encendido.

**Qué no se toca:** Carga de precio fijo, el chat de viajes actual, el motor financiero (una sola billetera), C-MODELO-GERENTE-ZONA.

**Esperando a Richard (👤):** confirmar que la comisión de carga en Venezuela tiene aprobada su activación; presupuesto de mensajes de texto; cualquier cargo por cancelación; qué número se comparte tras el acuerdo, si no basta la llamada por la app.

## 6. Pruebas de aceptación (cada una en rojo primero)

1. Un aviso publicado llega a todos los camiones registrados de la ciudad de recogida, conectados o no, y a ningún auto.
2. La lista de camiones de una ciudad se ve sin estar en Venezuela, con foto, capacidad y estado.
3. Un conductor tiene una sola oferta viva por aviso y puede cambiarla; tras el contrato, no.
4. «mi número es 0414 000 00 00» llega completo a la otra persona y muestra el aviso amarillo; «son 1.500.000 bolívares» no lo muestra.
5. Antes del contrato, ninguna respuesta del servidor trae el teléfono ni el correo de la otra parte.
6. Aceptar la tarjeta crea un solo contrato aunque se toque dos veces o desde dos aparatos; las demás ofertas quedan cerradas.
7. Aceptar aparta 15 % (10 % en Ciudad Guayana); «Entregado» cobra una sola vez; cancelar devuelve todo.
8. Sin saldo ni crédito, no se puede enviar la tarjeta y el texto dice cuánto falta.
9. Los pasos no se saltan; no hay «Entregado» sin foto o nombre de quien recibe.
10. Cancelar antes de recoger no cobra y suma una cancelación a quien canceló; después de recoger no hay botón.
11. El cuarto texto del día a un mismo conductor no sale.
12. Con 9 acuerdos, o con 10 de solo 2 conductores, no hay precio de referencia.
13. Una calificación no se ve hasta que la otra parte califica o pasan 14 días.
14. En producción, con el interruptor apagado, nada de esto aparece. Guía de Docs en español e inglés con capturas reales.

## A qué transportistas les llega una carga (agregado el 26 dic 2026)

- [DOC] DAT, guía de su bolsa de carga: el origen se busca por ciudad y el campo «DH-O» es cuántas
  millas está dispuesto el transportista a ir a recoger, hasta 450.
  https://www.dat.com/resources/wp-content/uploads/resource-assets/whitepaper/complete-guide-to-using-the-dat-load-board.pdf
- [DOC] DAT, preguntas frecuentes: el radio se mide en línea recta, no en kilómetros de carretera.
  https://dat.com/faq
- [DOC] Uber Freight, ayuda «Find the right loads»: la búsqueda lleva lugar de recogida y radio de
  recogida, que pone el transportista.
  https://uberfreight.zendesk.com/hc/en-150/articles/360051173113-Find-the-right-loads
- [DOC] Uber Freight, «Reloads»: cargas que se recogen cerca de donde el camión descarga.
  https://www.freightwaves.com/news/uber-adds-new-app-features
- [NV] Ninguno publica un radio de fábrica. Nuestro valor de arranque es una inferencia.
