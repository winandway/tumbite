# Camila por WhatsApp: formato, una pregunta a la vez y formulario conversacional (1 dic 2026)

Pedido de Richard por Gerencia: Camila como «una reina» que toma por WhatsApp los datos que le faltan a
cada usuario, con mensajes cortos, una pregunta a la vez y todo guardado en su ficha, con seguridad.

## Referencias y evidencia

| Hallazgo                                                                                                                                                                                                                                                                                                           | Etiqueta                                                     |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------ |
| Meta recomienda mensajes cortos y escaneables en WhatsApp: una idea por mensaje o por renglón, listas con viñetas y negritas con `*texto*`.                                                                                                                                                                        | [DOC] guía de buenas prácticas de WhatsApp Business          |
| Para recoger datos, Meta ofrece dos caminos: la conversación (una pregunta, la respuesta, la siguiente) y **WhatsApp Flows** (un formulario de varias pantallas dentro de WhatsApp, con validación de campos). Flows exige plantilla aprobada o mensaje dentro de la ventana de 24 h y un punto de cifrado propio. | [DOC] documentación de WhatsApp Flows de Meta                |
| Los mensajes interactivos (hasta 3 botones de respuesta o una lista de hasta 10 opciones) reducen errores de escritura cuando la respuesta es una opción.                                                                                                                                                          | [DOC] documentación de mensajes interactivos de la Cloud API |
| Los bots de reparto y transporte que operan por WhatsApp en Latinoamérica (soporte de apps de reparto, reservas de viaje por WhatsApp) piden UN dato por mensaje, confirman lo entendido y al final muestran un resumen de lo guardado.                                                                            | [OBS] uso público como visitante                             |
| Ningún bot serio cambia correo, teléfono o datos de cobro sin un código de verificación enviado al canal ya confirmado.                                                                                                                                                                                            | [OBS] + [INF]                                                |
| Los documentos (cédula, licencia, fotos) se aceptan como imagen o PDF en la conversación y pasan a la misma revisión que la app.                                                                                                                                                                                   | [INF] (no verificable desde fuera)                           |

Límites: no se analizó con REA ninguna app de terceros (lo prohíben sus términos). REA se usa sobre
Camila y el sitio de pruebas al comprobar.

## Comparación con Divoox hoy

- Camila contesta con el modelo en «dos o tres frases», pero sin reglas de formato: llegan párrafos
  pegados y, a veces, varias preguntas juntas.
- Camila ya sabe quién escribe (C-WHATSAPP-CUENTA) y ya lee su estado (herramientas de cuenta), pero
  no GUARDA datos en la ficha.
- La pieza de lo que le falta a un conductor existe (`fichasDe`, la de «Mi equipo»).

## Decisión

1. **Formato (parte 1):** una pieza única `formatoDeChat` pasa toda respuesta de chat (web, app,
   WhatsApp, SMS; el correo no) a una idea por renglón, con un renglón en blanco entre bloques, las
   listas intactas y **una sola pregunta** por mensaje. Las instrucciones del modelo dicen lo mismo.
2. **Formulario conversacional (parte 2):** por conversación, no con Flows (Flows pide plantillas y
   cifrado aparte, y la conversación sirve igual en el chat de la web y de la app). Un estado por
   persona («qué dato estoy pidiendo»), la misma validación del registro, guardado en su ficha y
   resumen al final.
3. **Documentos (parte 3):** la imagen que llega por WhatsApp entra a su verificación con la misma
   revisión automática.
4. **Postulación a Gerente (parte 4):** la misma tabla y el mismo aviso que el formulario de la web.
5. **Seguridad:** solo la ficha del número que escribe, ligado a su cuenta; cambios sensibles con
   código; todo en la auditoría.

## Pruebas de aceptación (parte 1)

- Un párrafo de cuatro frases sale en cuatro renglones.
- Dos bloques quedan separados por un renglón en blanco.
- Una lista numerada o con viñetas no se toca.
- Con tres preguntas, sale solo la primera.
- Un enlace nunca se parte.
- El correo no cambia.
