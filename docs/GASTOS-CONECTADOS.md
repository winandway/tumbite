# Gastos conectados: de dónde sale cada dato y cómo ahorrar en mapas

Todos los países. 1 ene 2027. Candados C-GASTOS-CONECTADOS y C-GASTOS-AVISOS.

## De dónde sale cada dato

| Proveedor           | Consulta (solo lectura)                                                                                         | Qué trae                                                                               | Variables                                                                                  |
| ------------------- | --------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| WhatsApp            | `pricing_analytics` de la cuenta                                                                                | cobrado en el mes                                                                      | `META_WHATSAPP_TOKEN`, `META_WHATSAPP_WABA_ID`                                             |
| DeepSeek            | `GET /user/balance`                                                                                             | saldo; lo usado sale de nuestros contadores de IA o de lo que baja el saldo (lo mayor) | `DEEPSEEK_API_KEY`                                                                         |
| ElevenLabs          | `GET /v1/user/subscription`                                                                                     | plan, próximo cobro, factura sin pagar                                                 | `ELEVENLABS_API_KEY`                                                                       |
| Expo                | `meActor` en `api.expo.dev/graphql` (la consulta de su propia herramienta; no está en su documentación pública) | plan, próxima factura, pago vencido                                                    | `EXPO_FACTURACION_TOKEN`                                                                   |
| SMS Masivo y Twilio | `sms_enviados` por la tarifa anotada                                                                            | gastado en mensajes de texto                                                           | ninguna                                                                                    |
| Google Cloud        | exportación de facturación a BigQuery                                                                           | costo del mes, con horas o un día de atraso                                            | `GOOGLE_FACTURACION_CUENTA` (cuenta de servicio, solo lectura), `GOOGLE_FACTURACION_TABLA` |
| Meta Ads            | `act_<cuenta>` con `balance`, `account_status` e `insights` del mes                                             | gastado, por cobrar, pago trabado                                                      | `META_ADS_TOKEN` (con `ads_read`), `META_ADS_CUENTA`                                       |
| Cloudflare          | `accounts/<id>/billable-usage` (versión alfa)                                                                   | uso cobrable del periodo; no trae planes fijos                                         | `CLOUDFLARE_FACTURACION_TOKEN` («Billing Read»), `CLOUDFLARE_FACTURACION_CUENTAS`          |
| fal                 | `/v1/account/billing?expand=credits`                                                                            | saldo; el gasto es lo que baja                                                         | `FAL_FACTURACION_KEY` (con `billing:usage:read`)                                           |

Límites que hay que saber:

- **Meta Ads:** su documentación confirma que los montos de la cuenta van en la unidad menor de la moneda (centavos). Que el `spend` de `insights` venga en dólares no quedó confirmado en la página oficial: se comprueba contra la factura el día que haya permiso.
- **Google Cloud sin permiso o sin primer dato:** la pantalla muestra la estimación de mapas, no la factura. Con la llave puesta y sin `GOOGLE_FACTURACION_TABLA` dice «esperando el primer dato». Cuando Google crea la tabla, su nombre completo va en esa variable.
- **Google Cloud cuando falla:** sigue la última factura leída del mes, con su hora; la estimación nunca la tapa. Sin factura del mes, sale en «Falta sumar» aunque haya estimación.
- **Cloudflare sin renglones:** no es cero. Dice «esperando», o nombra cuántas cuentas no trajeron nada.
- **Google Cloud siempre va a medias:** publica con horas o un día de atraso; la cifra dice qué días trae. Cada consulta tiene un tope de 100 MB leídos: si se pasa, no corre ni cobra.
- **Presupuestos de Google Cloud:** en su documentación no aparece el gasto actual, solo el plan y las reglas. Por eso se usa BigQuery.
- **Expo y ElevenLabs anotados a mano:** si también están conectados, se cuentan una sola vez. Manda el dato del proveedor; sin él, queda la nota.
- **Lo que el sistema no puede ver:** un cobro de un servicio que no está en la lista. Haría falta leer los recibos del correo o el banco, y eso no está construido.
- **Precios de mapas:** en `gastosMapas.ts`, leídos el 1 ene 2027 en la página oficial. Lo gratis se reparte por cuenta de facturación.

## Límites que nos pusimos

La lista única vive en `apps/servidor/src/gastosLimites.ts` y se ve en «Gastos». Los de Google se ponen en su consola y se anotan a mano: al cambiar uno allá, se cambia el número y `GOOGLE_COMPROBADO`. Los demás se leen de su constante, su variable o sus ajustes. No aparece ahí la recarga sin comprobante: no tiene un tope propio por día, usa el de venta de cada Gerente y el de su país.

## Ahorro en mapas: propuestas

Ordenado por lo que más puede bajar la cuenta sin que nadie note un cambio.

1. **Saber el país sin preguntarle a Google.** `destinoEnElPais.ts` usa «Nearby Search», la consulta más cara de las que hacemos (32 USD cada 1.000 después de 5.000 gratis), y solo para saber en qué país cae un destino fuera de nuestras ciudades. Su memoria se pierde cada vez que el servidor se reinicia. Con el contorno de cada país en el código (datos de dominio público) se responde gratis, y a Google solo se le pregunta cerca de una frontera. Mejora: la comprobación deja de depender de que Google conteste.
2. **Contar lo que hoy no se cuenta.** No dejan contador: el lugar elegido, las tres búsquedas de lugares cercanos, la búsqueda por texto del tabulador y los mapas de la web. Sin eso no se puede explicar la factura entera. Una muestra de una de cada diez, como ya hace el buscador, casi no escribe.
3. **Menos consultas por búsqueda de dirección.** Construido en su propia rama (C-BUSCADOR-MENOS-CONSULTAS): espera medio segundo y no repite la misma búsqueda. Lo demás de esta lista no está hecho.
4. **Hora de llegada: tráfico cuando importa.** Hoy se recalcula con tráfico como mucho cada 90 segundos por viaje (10 USD cada 1.000 después de 5.000 gratis). Propuesta: con tráfico al aceptar, al cambiar de tramo y si el conductor se sale de la ruta; entre medio, seguir la ruta ya guardada con su posición, que es gratis. Hay que compararlo en viajes reales antes de cambiarlo, y por la regla de los mapas se prueba primero en la calle, en Novi.
5. **Buscador del tabulador del Gerente:** pide sugerencias sin sesión. Con la misma pieza que las demás casillas, lo escrito y lo elegido van en una sola sesión.

Lo que NO se puede hacer: guardar las respuestas del buscador para repetirlas. Las condiciones de Google solo dejan guardar el identificador del lugar y, hasta 30 días, las coordenadas.

Además, un tope diario por consulta en Google Cloud corta un gasto disparado aunque falle todo lo demás. Están puestos desde el 1 ene 2027 (ver «Límites que nos pusimos»).
