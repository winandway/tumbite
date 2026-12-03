# Gastos de envíos: tarifas oficiales y reglas de cobro (C-GASTOS-ENVIOS)

Fecha: 2 dic 2026. Pedido de Richard vía Gerencia: «yo quiero ver cuánto estoy gastando… No quiero restricciones con esto… solo para saber cuánto estoy gastando». Aplica a todos los países.

## Fuentes

- [DOC] Meta, precios de la plataforma de WhatsApp Business: https://developers.facebook.com/docs/whatsapp/pricing (leída el 2 dic 2026; las tarifas en dólares salen del archivo «USD list rates», «Cost per message in USD on the WhatsApp Business Platform, effective October 1, 2026»).
- [DOC] Meta, tabla de mercados por código de país: misma página, sección «country calling codes».
- [DOC] Twilio, lista oficial de precios de SMS: https://assets.cdn.prod.twilio.com/pricing-csv/SMSPricing.csv (leída el 2 dic 2026).
- [DOC] Twilio, tarifas de operador en EE. UU. (T-Mobile, cambio de enero de 2026): https://support.twilio.com/hc/en-us/articles/44609260499995-T-Mobile-Messaging-Carrier-Fee-Changes-January-2026

## Reglas de Meta vigentes desde el 1 oct 2026 [DOC]

- Se cobra por mensaje ENTREGADO, según la categoría y el país del que lo recibe.
- Lo que la persona le escribe a la empresa nunca se cobra.
- Servicio (texto libre dentro de la ventana de 24 horas): 1.000 gratis por mes en cada número; desde la 1.001 se cobra a la tarifa de servicio.
- Utilidad dentro de una ventana abierta: era gratis desde el 1 jul 2025; desde el 1 oct 2026 su tipo de precio pasó de «free_customer_service» a «regular», o sea, se cobra.
- Dentro de una ventana de entrada gratis (anuncios que abren WhatsApp) nada se cobra.
- Respuesta a Richard («¿se cobran las conversaciones que van y vienen?»): lo que escriben no; nuestras respuestas son gratis hasta mil por mes en cada número y se cobran desde la mil uno.

## Tarifas en dólares por mensaje entregado, los mercados que usamos [DOC]

- Norteamérica (Estados Unidos y Canadá): marketing 0,025; utilidad 0,0034; autenticación 0,0034; servicio 0,0034.
- Resto de Latinoamérica (incluye Venezuela, +58): marketing 0,074; utilidad 0,0113; autenticación 0,0113; servicio 0,0113.
- Colombia: 0,0125; 0,0008; 0,0008; 0,0008. Perú: 0,0703; 0,03; 0,03; 0,03. México: 0,0397; 0,0085; 0,0085; 0,0085.
- La tabla completa (47 mercados) vive en `apps/servidor/src/gastosTarifasMeta.ts` y se edita en «Gastos».

## SMS [DOC]

- Twilio: EE. UU. 0,0083 más la tarifa del operador (entre 0,0035 y 0,005; se anota 0,0123 en total). Venezuela 0,2257; Perú 0,2476; Colombia 0,0592; México 0,1819.
- SMS Masivo (Venezuela) 0,045 y LabsMobile 0,09: los números con que el equipo ya calculaba su presupuesto (C-SMS-GASTO). [INF] Editables.

## Cómo cuenta el sistema [INF, decisión]

- Cada envío se cuenta una vez, desde donde ya queda guardado: códigos por WhatsApp y SMS en `sms_enviados` (con el prefijo del destino en la misma fila), avisos por WhatsApp en `rezagados_mensajes`, Camila en `camila_mensajes`, correos en `comunicaciones`, avisos al celular en `avisos_enviados`, IA en `camila_gasto`.
- Categorías: códigos = autenticación; avisos y recordatorios = utilidad (así están aprobadas las plantillas); respuestas de Camila y del equipo por WhatsApp = servicio.
- [NV] Meta no publica qué parte de la factura corresponde a cada mensaje: el cuadre muestra la diferencia y sus causas posibles.
