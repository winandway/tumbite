# Casos de soporte para gerencias: investigación y decisión

**Fecha:** 25 dic 2026 · **Rama:** `fase-casos-soporte-25dic` · **Quién pidió:** encargo al puesto de investigador · **País:** todos.

Función estudiada: Gerente de Zona, Gerente de Operaciones y Fleet Partner abren casos con el equipo central. Cada caso tiene número corto (C-214), estado, bitácora en dos capas, correos por cambio de estado, respuesta por correo que cae en el mismo caso, un asistente que contesta el estado, buscador, aprendizaje de casos cerrados y alarma de 24 horas.

## 1. Referencia estudiada

| Producto                 | Qué se miró                                                              |
| ------------------------ | ------------------------------------------------------------------------ |
| Zendesk                  | Estados, cierre, reapertura, hilo de correo, pausas de SLA, macros       |
| Intercom                 | Categorías de estado de un ticket y lo que hace la respuesta del cliente |
| Salesforce Service Cloud | Código de hilo y cabeceras en Email-to-Case                              |
| Freshdesk                | Respuesta frente a nota privada                                          |
| Jira Service Management  | Comentario interno frente a respuesta al cliente, y su efecto en el SLA  |
| DoorDash (comercios)     | Canales de soporte a socios                                              |
| Uber (conductores)       | Página pública de contacto y bandeja de mensajes                         |
| Rappi (aliados)          | Hoja pública de canales de soporte                                       |
| Estudios de Richard      | Los dos PDF de la carpeta de proyectos                                   |

## 2. Evidencia y sus limitaciones

**Paquete REA:** `docs/investigaciones-rea/evidencia-rea-2026-12-25-casos-soporte-gerencias.json.gz` (6 registros, árbol de accesibilidad de páginas públicas como visitante, Chromium en perfil descartable).
**sha256 del .gz:** `d2ff79c3ce4f83de9ece7b31a572718f9fef035cad8b112dcae7d351924cd474`

Cada [REA] lleva el inicio de su `evidence_id`. Lo marcado [DOC] se leyó por búsqueda o descarga de texto, sin captura.

### Zendesk

- Z1 [REA ev_b46e4106] Seis estados: New, Open, Pending, On-hold, Solved, Closed. **Pending** espera al solicitante y vuelve solo a Open cuando contesta. **On-hold** espera a un tercero y es interno: el solicitante lo ve como Open. https://support.zendesk.com/hc/en-us/articles/8263915942938
- Z2 [REA ev_b46e4106] Closed lo pone el sistema, nunca una persona, y no se reabre. Por defecto cierra 4 días después de Solved (28 como tope si se apagan las reglas).
- Z3 [REA ev_b46e4106] Contestar un caso Solved lo reabre y vuelve a quien lo resolvió. Contestar uno Closed crea un **caso de seguimiento** que enlaza al original.
- Z4 [REA ev_daae01f9] Un correo entrante se enlaza por tres vías: cabeceras `References` e `In-Reply-To` (mensajes de los últimos 30 días), código del caso entre corchetes en el cuerpo, y código dentro de la dirección receptora (`support+id<código>@…`). https://support.zendesk.com/hc/en-us/articles/8396827889946
- Z5 [DOC] El código es opaco (no el número visible). Una cabecera fija repetida mete correos ajenos en un mismo caso. https://support.zendesk.com/hc/en-us/articles/4408821051034
- Z6 [DOC] El reloj del SLA se detiene en Pending según la métrica; las versiones del artículo no coinciden del todo. https://support.zendesk.com/hc/en-us/articles/4408825745690
- Z7 [DOC] Una macro pone respuesta pública o nota interna. Fuente de terceros y búsqueda general. https://www.eesel.ai/blog/zendesk-macro-add-internal-note
- Z8 [REA de la ficha del 24 dic, ev_3689c85c] Los artículos propuestos desde tickets cerrados usan **solo contenido público**, excluyen casos únicos y quedan en borrador. Ver `2026-12-24-camila-problemas-repetidos.md`.

### Intercom

- I1 [REA ev_25d025f1] Cuatro categorías: Submitted, In progress, Waiting on customer, Resolved. Cada estado tiene una etiqueta interna y otra que ve el cliente. https://www.intercom.com/help/en/articles/9730130-how-ticket-states-work
- I2 [REA ev_25d025f1] La respuesta del cliente saca el ticket de «Waiting on customer» solo. Ese estado puede pausar el SLA. Contestar un ticket Resolved **no** lo reabre salvo regla. El cliente ve los cambios en el chat, en el correo y en el portal cuando el ticket se le comparte.

### Salesforce Service Cloud

- S1 [DOC] Combina código de hilo (en asunto, cuerpo o ambos, con forma `thread::…::`) y cabeceras `In-Reply-To` / `References`; uno respalda al otro. https://developer.salesforce.com/docs/atlas.en-us.apexref.meta/apexref/apex_System_EmailMessages_methods.htm
- [NV] La página del formato del código devolvió 403. No se leyó la numeración de casos ni las reglas de escalamiento.

### Freshdesk y Jira Service Management

- F1 [DOC] La respuesta sale por correo; la nota privada no la ve el solicitante; una nota privada no cuenta como respuesta para el SLA. Estados base: Open, Pending, Resolved, Closed. https://support.freshdesk.com/support/solutions/articles/37600
- [REA ev_a72618fb] La captura del artículo «nota frente a respuesta» devolvió página inexistente. Se registra como fallo y no sostiene ningún hallazgo.
- J1 [DOC] Comentario interno: el cliente no recibe correo y no detiene el SLA. Lo habitual es parar el reloj con un estado «esperando al cliente». https://support.atlassian.com/jira/kb/customers-not-receiving-email-notification-when-changing-internal-comment-to-public-comment

### Plataformas de reparto y movilidad

- D1 [REA ev_56763d08] DoorDash: el comercio abre un caso desde el portal (icono de ayuda), o llama, escribe o chatea. Los pedidos en curso van por teléfono o chat, aparte de lo de cuenta. La página pide tener a mano el identificador de la tienda. **No describe número de caso, estados ni consulta de avance.** https://merchants.doordash.com/en-us/learning-center/doordash-merchant-support
- D2 [DOC] Otra página de su centro de aprendizaje promete respuesta en unas 24 horas. https://get.doordash.com/en-us/learning-center/doordash-merchant-support
- U1 [REA ev_91ffd409] La página pública de Uber para conductores solo manda al centro de ayuda. No muestra estados ni números.
- U2 [DOC, fuente de terceros, débil] Los hilos se ven en «Support Messages» de la app y se contestan allí o respondiendo el correo. https://www.ridesharingdriver.com/uber-drivers-contact-uber/
- R1 [DOC] Rappi aliados (Colombia): tres canales (chat del portal, chat de órdenes en curso y WhatsApp), 24/7, separados por tipo de tema. No habla de número de caso ni de estados. sha256 del PDF leído: `d93956093146c1da0e3bb34a8a2d8955ddcdbcd8901a28876d995d6d097e5493`. https://images.rappi.com/web/Aliados/soporte/CO_CanalesSoporte_Onepage_Rest.pdf

### Estudios de Richard

No tratan casos, tickets ni soporte a gerencias. Lo que sí dicen (número de página del PDF):

- `Estudio-plataforma-de-comida-DoorDash-Uber-Eats-Rappi.pdf`, p. 20: soporte decide con evidencia y motivo guardado (sello roto, foto rechazada, reclamo por no recibir); ante falta de repartidor se escala al operador.
- Mismo estudio, p. 32: propone una «consola de soporte» y un control de usuarios, roles, auditoría e incidentes.
- Mismo estudio, p. 17: soporte puede autorizar una excepción con motivo y prueba.
- `Estudio_Delivery_Tumbite.pdf`, p. 7: cada cambio se guarda con quién y cuándo, como prueba ante disputas; p. 14: el administrador ve disputas con evidencia.

### Límites

- Solo documentación y web pública. Sin cuentas: no se vio ningún panel interno. Cómo escalan DoorDash, Uber o Rappi por dentro es [NV].
- [NV] Ninguna fuente leída trae una alarma fija de «24 horas sin movimiento» ni un formato de número corto. Las dos cosas son requisito nuestro.

## 3. Diagrama técnico

Propuesta [INF], con el origen de cada regla.

```mermaid
stateDiagram-v2
  [*] --> Nuevo: el gerente abre el caso, se asigna C-214
  Nuevo --> EnRevision: el equipo lo toma (REA Z1)
  EnRevision --> EsperaTuRespuesta: nota pública con pregunta (REA Z1, I1)
  EsperaTuRespuesta --> EnRevision: responde por panel o correo (REA Z1, I2)
  EnRevision --> EsperaTercero: interno, se ve "En revisión" (REA Z1)
  EsperaTercero --> EnRevision
  EnRevision --> Resuelto: con nota pública de solución
  Resuelto --> EnRevision: responde dentro del plazo (REA Z3)
  Resuelto --> Cerrado: lo cierra el reloj (REA Z2)
  Cerrado --> Nuevo: otra respuesta crea seguimiento enlazado (REA Z3)
```

```mermaid
flowchart TD
  A[Cambio de estado o nota pública] --> B["Correo con [C-214] en el asunto, dirección de respuesta con clave opaca y cabeceras de hilo (REA Z4, DOC S1)"]
  B --> C[El gerente responde]
  C --> D[Worker de correo: descarta automáticos, rebotes y remitentes sin autenticar]
  D --> E{Clave en la dirección}
  E -->|sí| G
  E -->|no| F{Cabeceras o número en el asunto}
  F --> G{El remitente puede ver ese caso}
  G -->|no| Y[Bandeja del equipo, sin tocar el caso]
  G -->|sí| H[Nota pública del gerente en el mismo caso]
  H --> I[El caso vuelve a En revisión y avisa al equipo]
  Q[Pregunta por el estado] --> R["Asistente: lee solo la tabla pública"]
  T[Reloj] -->|"24 h sin movimiento del equipo (INF)"| U[Alarma al equipo, una por ventana]
```

## 4. Comparación con Divoox

Rutas relativas a `apps/servidor/src/`.

| Hallazgo                                              | Lo que tenemos                                                                                                                                        | Veredicto       |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| Caso abierto por una gerencia hacia el equipo central | No se encontró. `soporteGerente.ts:40` es al revés: el gerente atiende a la gente de su ciudad. `rutas/gerente.ts` es la puerta del gerente de correo | ❌              |
| Número corto y visible                                | Tickets y casos de Camila usan identificadores largos (`schema.sql`, tablas `tickets` y `camila_casos`)                                               | ❌              |
| Estados (Z1, I1)                                      | Tickets: abierto, respondido, cerrado. Casos de Camila: abierto, cerrado                                                                              | 🟡              |
| Dos capas de nota (F1, J1)                            | `ticket_mensajes.autor` solo admite persona o equipo: todo es visible para quien escribió. No se encontró nota interna                                | ❌              |
| Correo al contestar                                   | Sí: `rutas/tickets.ts:1263-1310`, con enlace secreto. No avisa los demás cambios de estado                                                            | 🟡              |
| Responder el correo cae en el caso (Z4, S1)           | Solo para Camila: `camila/correoHilo.ts:22` (dirección con clave) y `:41` (cabeceras). `camila/correoEntrante.ts` no toca tickets                     | 🟡              |
| Cabeceras de hilo al salir                            | `correo.ts:398-420`, por el Worker de correo, con respaldo sin cabeceras                                                                              | ✅              |
| Asistente que contesta el estado                      | Camila existe; no tiene un caso de gerencia que leer                                                                                                  | ❌              |
| Buscador                                              | La lista de tickets filtra por estado, tipo, asignado y servicio; hay buscador interno general (`rutas/buscar.ts`) que no trae casos de gerencia      | 🟡              |
| Respuestas guardadas (Z7)                             | `respuestas_guardadas` en dos idiomas                                                                                                                 | ✅              |
| Prioridad y asignado                                  | Columnas `prioridad` y `asignado_a` en tickets (`esquema.ts:365-366`)                                                                                 | ✅ (copiar)     |
| Alarma 24 h                                           | Contador de vencidos en `camila/inteligencia.ts:652-662`; no se encontró aviso activo                                                                 | 🟡              |
| Aprender de casos cerrados (Z8)                       | `camila/aprendizaje.ts` con aprobación. `camila_problemas` está en el esquema; la función quedó para después de la 1.0                                | 🟡              |
| Fallos reportados                                     | `camila/fallos.ts` los agrupa y cierra el círculo                                                                                                     | ✅ (no mezclar) |

## 5. Decisión de implementación

Los plazos y cifras son recomendación nuestra [INF].

1. **Antes de programar:** pasa por el dueño del módulo (`docs/DUENOS-DE-MODULO.md`), por el congelamiento hasta la versión estable.
2. **Tablas nuevas**, sin alterar `tickets`: el caso, las notas públicas, las notas internas y el historial. **Las dos capas van en tablas separadas**, no en una columna de visibilidad: las consultas del gerente, del correo y del asistente no pueden leer lo interno ni por descuido.
3. **Número:** `C-` más un consecutivo, nunca reutilizado. Es para hablarlo y buscarlo, no es llave: da acceso solo la sesión o la clave opaca.
4. **Estados:** Nuevo, En revisión, Esperando tu respuesta, En espera de un tercero (interno, se muestra «En revisión»), Resuelto, Cerrado. Cierre automático **7 días** después de Resuelto; contestar antes reabre; contestar después crea un caso nuevo enlazado.
5. **Correos:** uno al abrir y en cada cambio de estado **visible** o nota pública. Lo interno nunca manda correo. Cambio de estado y nota hechos a la vez salen en un solo correo. Idioma y país de quien abrió.
6. **Hilo**, en este orden: clave opaca en la dirección de respuesta, cabeceras `In-Reply-To`/`References`, número en el asunto. En las tres se comprueba que el remitente pueda ver el caso. Queda [NV] si el identificador que devuelve nuestro envío es el `Message-ID` real: probarlo antes de confiar en las cabeceras.
7. **Permisos:** cada gerencia ve solo sus casos; el Gerente de Operaciones, los de su Gerente; el Fleet Partner, los suyos; el equipo central, todos. Se comprueba en el servidor.
8. **Alarma:** 24 horas sin una acción del equipo en Nuevo o En revisión. «Esperando tu respuesta» detiene el reloj (I2, J1); una nota interna no cuenta como respuesta al gerente, aunque sí como movimiento. En espera de un tercero sigue contando. Un aviso por caso y por ventana, desde el reloj de producción. Arriba de la lista y marcado.
9. **Asistente:** contesta número, estado, fecha del último movimiento y la última nota pública. Lee solo tablas públicas; no promete plazos, no cambia estados ni mueve dinero. Si no hay dato, lo dice y pasa al equipo. Respeta C-CAMILA-SIN-AVISO.
10. **Buscador:** por número, nombre, ciudad, estado y texto. El gerente busca solo en lo público suyo.
11. **Respuestas guardadas y soluciones aprendidas:** reutilizar `respuestas_guardadas`. Al resolver, el equipo escribe la solución pública. De ahí salen propuestas que una persona aprueba; nunca de notas internas (Z8), nunca automáticas. Se conecta con `camila_problemas` cuando el dueño la abra.
12. **Pantallas:** tarjeta por caso con ciudad y botones que nombran a la persona (C-TARJETA-POR-CASO), filtro por ciudad, menú por uso. La nota interna se distingue a la vista y el botón dice a quién le llega.
13. **Lo que no hace:** un caso no paga, no reembolsa ni borra; si trata de dinero o de algo legal, se marca para quien decide.
14. **Costo:** mirar no escribe; el vencimiento se calcula al leer; el reloj solo anota que ya avisó.

**Tarea para el desarrollador** (la reparte Gerencia):
`[para: desarrollador] Casos de soporte para gerencias según docs/investigaciones-rea/2026-12-25-casos-soporte-gerencias.md, previo sí del dueño del módulo.`

## 6. Pruebas de aceptación

Cada una primero en rojo.

1. Dos casos abiertos a la vez reciben números distintos y consecutivos.
2. Una nota interna no aparece en la API del gerente, ni en su correo, ni en la respuesta del asistente, ni en su buscador.
3. «En espera de un tercero» se ve como «En revisión» y no manda correo.
4. Cada cambio visible manda un solo correo con el número en el asunto, en el idioma de quien abrió.
5. Responder ese correo agrega la nota pública al mismo caso y lo devuelve a En revisión.
6. El mismo correo entregado dos veces entra una sola vez.
7. Un correo de otra persona con el número en el asunto, o con la clave reenviada, no toca el caso ni recibe datos.
8. Una respuesta automática o un rebote no cambia el estado ni genera otro correo.
9. Un gerente no ve ni busca casos de otra gerencia.
10. Responder un Resuelto lo reabre; responder un Cerrado crea un caso nuevo enlazado.
11. Con el reloj fijo: a las 23 horas no hay alarma; a las 24 hay una; en la vuelta siguiente no se repite; en «Esperando tu respuesta» no hay.
12. El asistente contesta el estado de un caso propio y se niega con uno ajeno.
13. Una solución no se usa sin aprobación y su borrador no contiene texto interno ni datos personales.
14. En el sitio de pruebas: recorrido completo con capturas en español e inglés (ejemplos de cada país) y una vuelta real de correo. Guía para la gerencia en Docs; lo del equipo central, en la ayuda interna «?».
