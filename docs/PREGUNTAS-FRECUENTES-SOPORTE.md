# Preguntas frecuentes de soporte y qué contesta Camila sola

Fecha: 11 de diciembre de 2026. Orden de Richard: automatizar ya las respuestas a lo frecuente, porque las campañas pagadas en Valencia, El Vigía y Puerto Ordaz van a traer miles de preguntas.

Fuente: la base de producción, solo lectura, los últimos 30 días. Sin nombres ni datos de nadie (el repositorio es público). Los correos a soporte de divoox.com ya entran a Camila desde el 20 de noviembre, así que están contados en el canal «correo».

## Lo que llegó en 30 días

### Tickets del panel: 66

| Grupo                                                 | Cuántos | Qué hace Camila ahora                                                                                                                          |
| ----------------------------------------------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Lista de espera («avísame cuando abran en mi ciudad») | 40      | Contesta sola: ya estás en la lista, te avisamos por correo, y los enlaces de Divoox Driver y Divoox Merchant por si quiere trabajar o vender. |
| Cómo ser conductor o registrarse en Driver            | 13      | Contesta sola con el enlace de Driver de su celular, los pasos y lo que pide la app.                                                           |
| Código, verificar el celular o no puedo entrar        | 5       | Al equipo, prioridad alta (cuenta).                                                                                                            |
| Regalo, bono o dinero                                 | 3       | Al equipo, prioridad urgente (dinero). El regalo de un cliente lo sigue contestando C-CAMILA-REGALO-CLIENTE con el estado real.                |
| Otros (reclamos de un viaje, frases sueltas)          | 5       | Al equipo, prioridad alta.                                                                                                                     |

### Mensajes a Camila: 479 (378 por WhatsApp, 68 en la web, 21 en la app, 12 por correo)

| Grupo                                                          | Cuántos (aprox.) | Qué hace Camila                                                                  |
| -------------------------------------------------------------- | ---------------- | -------------------------------------------------------------------------------- |
| Saludos y cortesías («hola», «gracias», «ok»)                  | 62               | Saludo corto (C-CAMILA-CORTESIA).                                                |
| Códigos automáticos y respuestas automáticas de otros negocios | 41               | Silencio, sin caso (C-CAMILA-AUTOMATICOS).                                       |
| Código o verificar celular                                     | 31               | Busca su cuenta y le dice en qué va (C-CAMILA-DATO-SUELTO).                      |
| Cómo ser conductor                                             | 21               | Respuesta fija con el enlace de Driver para Android y iPhone.                    |
| Regalo, bono, saldo o dinero                                   | 18               | Al equipo (C-CAMILA-DINERO-AL-EQUIPO).                                           |
| No hay conductor, el viaje no llegó, cancelé                   | 11               | Al equipo.                                                                       |
| Cómo pedir un viaje o usar la app                              | 8                | Guía de pedir moto, o cómo instalar Divoox y crear la cuenta.                    |
| Precios («cuánto cuesta de A a B»)                             | varios           | Tarifas reales de su ciudad (C-CAMILA-TARIFAS-DE-LA-BASE).                       |
| Ropa, bolsos y distintivos                                     | 3                | Lo que hay en la app, y el equipo confirma lo demás.                             |
| Recomendar la app, código de invitación                        | 2                | Al equipo.                                                                       |
| Restaurante o comercio                                         | 1                | Respuesta fija con Divoox Merchant y prioridad alta para que el equipo lo llame. |

Los 25 casos abiertos de «Camila · Soporte» eran casi todos de WhatsApp de personas sin el permiso de IA. Lo frecuente ya se contesta desde el código sin ese permiso (no sale nada al proveedor de IA).

## Qué contesta Camila sola (C-CAMILA-TICKETS)

Camila mira quién es (su cuenta, lo que eligió en el formulario o lo que dice) y qué quiere.

- **Motodriver o Autodriver (moto o carro), o repartidor:** cómo instalar Divoox Driver, crear la cuenta (con los mismos datos si ya es cliente), qué pide la app (documento de identidad, licencia, foto de la cara, datos y papeles del vehículo) y la guía «Empezar a repartir».
- **Camión o pick-up de carga:** Divoox Driver, registrar el camión (con el enlace que ya trae el camión elegido) y la guía del camión.
- **Restaurante, supermercado o comercio:** Divoox Merchant, crear la cuenta, cargar el menú o los productos. Además el ticket queda con prioridad alta para que el equipo lo acompañe.
- **Cliente o pasajero:** cómo instalar Divoox, crear la cuenta y confirmar el celular, y la guía «Crear tu cuenta».
- **Lista de espera:** la respuesta que Richard escribía a mano, con los enlaces de Driver y Merchant.
- También las frecuentes de antes: no me llegan carreras, el seguro RCV y cómo pedir un viaje.

Los enlaces van según el celular:

- Android: la ficha de Google Play de cada app.
- iPhone: la app web, que se instala desde Safari con «Agregar a inicio» (divoox.com/app, /driver, /driver/camion y /restaurant). Ninguna de las tres apps está todavía en el App Store.
- Si no se sabe el celular, van los dos.

Todos comprobados con respuesta 200 el 11 de diciembre.

Si la persona escribe en inglés, la respuesta va en inglés.

## Qué NO contesta (va al equipo, con prioridad)

- Seguridad (accidente, robo, amenaza): urgente.
- Dinero, regalo, bono, saldo, recargas, cobros: urgente.
- Reclamos o tickets atados a un pedido o a un viaje: alta.
- Cuenta trabada, suspendida, código que no llega, no puedo entrar: alta.
- Pide hablar con una persona: alta.
- No está segura: alta. A la persona se le dice que una persona del equipo le responde.

## Costos

- Todo lo de arriba sale del código, sin IA: lo repetido no cuesta nada.
- Solo cuando las reglas no saben, y solo si la persona dio su permiso de IA, el modelo barato de Camila (DeepSeek Flash) elige una categoría de una lista cerrada. El texto de la respuesta nunca lo escribe el modelo. Cada llamada cuenta para el tope diario de Camila (C-CAMILA-TOPE).

## Cómo lo ve el equipo

- En el ticket, la respuesta de Camila sale como «Camila (respuesta automática)» con el botón «Corregir esta respuesta», que la copia a la casilla para mandar la versión corregida.
- Arriba del hilo dice si Camila respondió sola o por qué lo dejó al equipo.
- El aviso por correo al equipo dice «Camila ya le respondió» o «Camila lo dejó para el equipo» con la prioridad.

## Atrasados

La tarea del reloj «camila_tickets_atrasados» (cada media hora, de a 20) pasa por Camila los tickets abiertos de los últimos 30 días que nadie contestó, con su correo de «Nueva respuesta». Así se contestaron los abiertos del panel al publicar.
