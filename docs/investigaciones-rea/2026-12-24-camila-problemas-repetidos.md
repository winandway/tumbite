# Camila: problemas repetidos y soluciones aprendidas: investigación y decisión

**Fecha:** 24 dic 2026 · **Rama:** `fase-camila-problemas-24dic` · **Quién pidió:** Richard (encargo al puesto de investigador) · **País:** todos.

## 1. Referencia estudiada

| Producto           | Qué se miró                                                             | Función     |
| ------------------ | ----------------------------------------------------------------------- | ----------- |
| Intercom (Fin)     | Topics Explorer, recomendaciones de contenido, definición de resolución | A y B       |
| Zendesk            | Artículos generados desde tickets, niveles de resolución automática     | B           |
| Gorgias            | Opportunities, métricas de automatización, privacidad                   | A y B       |
| Help Scout (Scout) | Buenas prácticas y exclusiones                                          | A y B       |
| Freshdesk (Freddy) | Generador de artículos                                                  | B (parcial) |

## 2. Evidencia y sus limitaciones

**Paquete REA:** `docs/investigaciones-rea/evidencia-rea-2026-12-24-camila-problemas-repetidos.json.gz` (13 registros, capturas de accesibilidad de páginas públicas como visitante, Chromium en perfil propio y descartable).
**sha256 del .gz:** `4a7581b845a89fde11baf1e6c4544a7e4a6496cb365398dd4525e09154d90a63`

Cada [REA] lleva el inicio de su `evidence_id`.

### Intercom

- I1 [REA ev_fe5f0aa1] La IA agrupa conversaciones en temas y subtemas, sin palabras clave fijas. Arranca con 90 días de historial y luego clasifica cada día las conversaciones cerradas. Pide al menos 15 preguntas o conversaciones para formar un subtema. Resume cada una en hasta tres preguntas clave. Excluye spam y conversaciones de un solo participante. Muestra volumen, tendencia, tasa de resolución y tiempo por tema. Se pueden renombrar, unir y mover temas. https://www.intercom.com/help/en/articles/11390087
- I2 [REA ev_fe5f0aa1] Trends revisa los temas cada semana y señala los cambios mayores en volumen, resolución y satisfacción (misma URL).
- I3 [REA ev_91e911cc, ev_948e6999] Las recomendaciones comparan fallos del agente con respuestas humanas que sí funcionaron. Cada una trae puntaje de impacto, resumen y las conversaciones de origen. El equipo edita, acepta o rechaza antes de que salga. Al aceptar un fragmento, queda disponible de inmediato; un artículo puede quedar en borrador. Las pendientes vencen a las cuatro semanas. https://www.intercom.com/help/en/articles/11394959
- I4 [REA ev_948e6999] Se disparan por volumen, por consultas regulares (una o más al día durante siete días) o por picos en cuatro días. Se filtran: sin respuesta humana, abandonadas, humano que repitió lo del agente, pedidos de función o reportes de fallo, y contenido ya publicado (misma URL).
- I5 [REA ev_ae47cb9a] Resolución: el cliente confirma, o se va sin pedir más ayuda. Si vuelve a pedir ayuda dentro de 48 horas de la primera respuesta, se descuenta. Saludar no cuenta. Una pregunta aclaratoria sin contestar no cuenta. Pedir una persona no cuenta. https://www.intercom.com/help/en/articles/8205718

### Zendesk

- Z1 [REA ev_3689c85c] Genera hasta 40 artículos propuestos desde tickets resueltos o cerrados, solo con contenido público (sin notas internas). Excluye spam, casos de una sola vez y lo que no se puede agrupar. Los artículos quedan **en borrador** para revisar y editar antes de publicar. Dice estar "diseñado para evitar" datos personales; no promete redacción total. https://support.zendesk.com/hc/en-us/articles/9409324793498
- Z2 [REA ev_15156ecb] Resolución "verificada": sin pedido de más ayuda y además un modelo lee la conversación y confirma que quedó resuelta. Si no pasa, es "contenida" y no se cobra. Mensajería y correo se dan por terminados a las 72 horas del primer mensaje. https://support.zendesk.com/hc/en-us/articles/9570369117338

### Gorgias

- G1 [REA ev_46c1bb7a] Opportunities (beta) propone cambios a partir de tickets del agente y de cómo el equipo los resolvió después del traspaso. Muestra cuántos tickets toca y la tasa de éxito actual. Se aprueba o se descarta con motivo. Al aprobar, redacta y enseña antes de publicar. Existe, a elección, "aprobar y ejecutar solo". https://docs.gorgias.com/en-US/continuously-improve-ai-agent-with-opportunities-beta-4858461
- G2 [REA ev_85331bf5] Automatizada solo cuando pasan 72 horas sin traspaso a humano. Si hubo traspaso, cuenta como traspaso. Tasa de éxito: resueltas sin escalar sobre todas las atendidas, incluidos los traspasos. Excluye spam. https://docs.gorgias.com/en-US/how-metrics-are-calculated-ai-and-automation-5666070
- G3 [REA ev_383b9507] Temas delicados (médicos, legales) se configuran como traspaso. Si no hay fuente, no contesta. Los proveedores de IA no entrenan ni retienen datos. https://docs.gorgias.com/en-US/security-and-privacy-faq-for-gorgias-ai-agent-1997987

### Help Scout

- H1 [REA ev_0a3c1b7f] Resultados separados: ayudado (hubo respuesta y no pidió más), no ayudado y escalado a humano. Se revisan los no ayudados. Desde una conversación se añade una fuente de texto corta y se prueba antes. Muchas escaladas en un tema sugieren excluirlo. https://docs.helpscout.com/article/1771-ai-answers-best-practices
- H2 [REA ev_3ba75ae3] Exclusiones de ejemplo: reembolsos, cancelaciones, disputas de cobro, seguridad de la cuenta, privacidad, legal, seguridad física, precios especiales, cambios de pedido, pedir una persona, quejas, prensa. https://docs.helpscout.com/article/1800-manage-scout-exclusions

### Freshdesk

- F1 [REA ev_a9a5d1a7] El generador redacta a partir de indicaciones del agente. Pide revisar y ajustar siempre; publicar es un paso aparte; se puede apagar la función. https://support.freshdesk.com/support/solutions/articles/50000006259-about-solution-article-generator
- F2 [DOC] Freshworks ofrece alertas de tendencias y anomalías (Proactive Insights). https://support.freshdesk.com/support/solutions/articles/50000011660-proactive-insights-in-freshdesk (visto en resultados de búsqueda, no capturado).

### Límites

- Solo documentación pública. Sin cuentas: **no se vio ninguna pantalla interna**. Lo que cada producto hace por dentro (algoritmo de agrupación, redacción de datos) es [NV].
- Son funciones para negocios con mucho volumen. Sus umbrales no se trasladan tal cual.
- [NV] Salesforce Einstein: la página de ayuda no cargó su contenido. Front: no se investigó.
- [NV] Freshdesk: no se halló documentación de agrupación de preguntas sin respuesta; solo quedó una página capturada (por eso no cuenta entre los cuatro productos con dos páginas).
- [NV] Ninguna página leída describe un botón de "apagar respuesta aprendida" como tal. Lo que hay es rechazar antes, y editar o borrar el artículo o fragmento después.
- Con dos o más páginas oficiales capturadas: Intercom, Zendesk, Gorgias y Help Scout.

## 3. Diagrama técnico

Propuesta para Camila, con el origen de cada paso.

```mermaid
flowchart TD
  A[Conversaciones de WhatsApp, correo, chat y tickets] -->|"[REA] excluye spam y sin respuesta (I1, I4)"| B[Quitar datos personales - INF]
  B -->|"[REA] agrupa por tema, I1"| C[Tema: cuentas, tendencia, sin respuesta]
  C -->|sensible: REA H2 G3| H[Equipo, sin respuesta aprendida]
  C -->|fallo de la app: REA I4| F[Reporte de fallo]
  C -->|repetido| D[Propuesta con impacto y conversaciones de origen - REA I3]
  D -->|"editar / rechazar - REA I3 G1"| E{Un toque de aprobación}
  E -->|aprobar| G[Respuesta en uso]
  E -->|rechazar o 4 semanas| X[Archivada - REA I3]
  G --> R{Resultado}
  R -->|confirma| OK[Resuelta confirmada - REA I5]
  R -->|72 h sin volver| P[Resuelta presunta - REA G2 Z2]
  R -->|"sigue igual, pide persona o vuelve"| S[Fallo: se suspende y pasa al equipo - INF]
```

## 4. Comparación con lo nuestro

Rutas relativas a `apps/servidor/src/`.

| Hallazgo                                                  | Divoox hoy (archivo:línea)                                                                                                                                                                            | Veredicto                       |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| Temas descubiertos por la IA (I1)                         | Diez familias fijas (`camila/inteligencia.ts:8-47`, `temaDe` :52). Lo que cae fuera no se ve                                                                                                          | ❌                              |
| Juntar preguntas parecidas (I1)                           | `camila/aprendizaje.ts:28-35`: exige las mismas palabras (las ocho primeras de más de tres letras). Dos redacciones distintas no se juntan                                                            | 🟡                              |
| Fuente de las preguntas sin respuesta                     | Solo lo anotado como "no supo" (`camila/herramientas.ts:451`, `camila/cerebro.ts:1538`). No entra lo que contestó mal ni lo que resolvió el equipo en texto libre                                     | 🟡                              |
| Volumen, tendencia y sin respuesta por tema (I2)          | Lista por veces (`rutas/camila.ts:741-765`) y contadores del motor. Sin tendencia; cuenta mensajes, no cuentas                                                                                        | ❌                              |
| Aprender de respuestas humanas (I3, G1)                   | `proponer` (`inteligencia.ts:211`) y `extraer` (:199) solo enlazan una guía pública ya existente. No redactan una respuesta nueva desde lo que dijo el equipo                                         | 🟡                              |
| Revisión humana antes de usar (I3, Z1, G1, F1)            | Propuesta, aprobar o rechazar (`rutas/camila.ts:773-798`). `buscarAprobadas` (`camila/conocimiento.ts:258`) solo usa "aprobada"                                                                       | ✅                              |
| Activación sin aprobación                                 | El motor activa solo guías públicas con tres cuentas y sin fallos (`inteligencia.ts:151`, `resolver` :320, piloto 10 % :348). Ningún producto revisado publica texto nuevo sin aprobación por defecto | ✅ (mantener el límite a guías) |
| Resolución confirmada (I5)                                | `confirmaResultado` (`inteligencia.ts:234`): solo confirmación expresa o avance observable; el silencio no vota                                                                                       | ✅ (más estricto)               |
| Medir resueltas, presuntas, fallidas y traspasos (H1, G2) | Confirmaciones y fallos solo en respuestas aprendidas por el motor. Las aprobadas a mano no tienen resultado                                                                                          | 🟡                              |
| Exclusiones (H2)                                          | Lista por palabras (`inteligencia.ts:48-49`) más dinero, pedir persona y molestia. Se aplica al motor; la lista semanal (`aprendizaje.ts:37`) no la usa                                               | 🟡                              |
| Datos personales (Z1)                                     | `aprendizaje.ts` copia la pregunta cruda a la propuesta. La limpieza queda a cargo de quien aprueba (`docs/CAMILA-2.md`)                                                                              | ❌                              |
| Apagar o corregir (I3)                                    | El servidor permite rechazar cualquier id (`aprendizaje.ts:80`), pero la lista de aprobadas del panel no tiene botón (`apps/panel/src/panel/SuperCamila.tsx:975-992`)                                 | 🟡                              |
| Vencimiento de propuestas (I3)                            | No vencen                                                                                                                                                                                             | ❌                              |
| Fallos de la app fuera del conocimiento (I4)              | Existe el reporte de fallos (`camila/fallos.ts`)                                                                                                                                                      | ✅                              |

## 5. Decisión de implementación

Las cifras son recomendación nuestra [INF], ajustadas a un volumen chico. No son de ningún producto.

1. **Cuándo es "repetido":** cuentas distintas, nunca mensajes. **Tres cuentas en 7 días**: alerta "está creciendo". **Cinco en 30 días**: entra a la lista. Pico: el doble de la semana anterior con al menos tres cuentas. Dinero, seguridad o algo que no deja trabajar: **una sola** sube al equipo, sin esperar umbral. Referencia: Intercom pide 15 por subtema [REA I1] y para nosotros sería ciego.
2. **Cómo agrupar:** cambiar la clave de palabras exactas por temas abiertos. Cada conversación cerrada se resume en una pregunta corta sin datos personales y se asigna a un tema existente o crea uno, con el modelo barato ya autorizado, en lotes y con tope. El equipo puede unir y renombrar [REA I1]. Sin permiso de la persona para IA, esa conversación queda fuera.
3. **"Resuelto":** dos categorías, siempre separadas. _Confirmada_: la persona lo dice o se observa el avance. _Presunta_: 72 horas sin volver, sin pedir persona y sin reclamo [REA G2, Z2]. Se anula si vuelve con el mismo tema en 7 días. **Solo las confirmadas habilitan aprender**; la presunta solo se reporta.
4. **Activación:** **un toque de aprobación**, siempre, para cualquier texto nuevo salido de respuestas humanas. Camila prepara el borrador en español e inglés (más chino donde aplique), con impacto y conversaciones de origen. Se conserva la activación automática actual solo para guías públicas ya escritas. No se construye "aprobar y ejecutar solo" [REA G1].
5. **Exclusiones** (ni borrador ni respuesta aprendida): pagos, cobros, saldo, bonos, reembolsos; acceso, códigos, claves y seguridad de la cuenta; aprobación o rechazo de documentos; accidentes, acoso y seguridad física; legal, permisos y privacidad; quejas y molestia; pedir una persona; cancelaciones o cambios de un viaje o pedido concreto. Los fallos de la app van a fallos, no a conocimiento. El tema excluido **sí se cuenta** en el tablero: es justo lo que el equipo debe arreglar de raíz.
6. **Datos personales:** limpiar antes de guardar la propuesta (teléfonos, correos, cédulas, placas, enlaces, números largos, nombres, direcciones). La propuesta guarda identificadores de las conversaciones de origen, no copias. Lo específico de una cuenta nunca se vuelve regla.
7. **Corregir o apagar:** en la lista de aprobadas, "Editar" y "Apagar" con un toque, quién y cuándo. Un solo "sigue igual" en una respuesta aprobada la suspende hasta revisión [INF]. Las propuestas sin decidir vencen a las cuatro semanas [REA I3].
8. **Cómo medir**, por tema y por semana: cuentas, cambio contra la semana anterior, sin respuesta, usos de la respuesta, confirmadas, presuntas, fallidas y traspasadas. Tasa de resolución = (confirmadas + presuntas) / usos, mostrando las dos partes; confirmadas en verde. Los traspasos se cuentan en el total [REA G2]. La satisfacción queda fuera hasta que haya encuesta.
9. **Qué se reutiliza:** `camila_conocimiento`, las rutas de aprendizaje, la pestaña Aprendizaje, el motor de guías y sus candados, `esCasoDeDinero`, `pideHumano`, `estaMolesta`.
10. **Riesgos:** escrituras en la nube (solo se escribe al cerrar conversación y en el resumen semanal; nada por mirar); columnas nuevas en tablas existentes van por migración; costo del modelo con tope diario. **No tocar:** C-CAMILA-APRENDE (nada se usa sin aprobar) ni C-CAMILA-SIN-AVISO.

Antes de programar: pasa por el dueño del módulo (`docs/DUENOS-DE-MODULO.md`), que dice si entra ahora o después de la 1.0.

## 6. Pruebas de aceptación

Cada una primero en rojo.

1. Tres redacciones distintas del mismo problema, de tres cuentas, forman **un** tema.
2. Diez mensajes de una sola cuenta no lo vuelven "repetido".
3. Tres cuentas en 7 días dan la alerta; cinco en 30 días, la propuesta.
4. Una respuesta del equipo con confirmación genera un borrador en estado "propuesta"; Camila no la usa antes de aprobarla.
5. Un teléfono, correo, cédula, placa y nombre en la pregunta no aparecen en la propuesta guardada.
6. Un tema de dinero, códigos o accidente no genera borrador, pero sí se cuenta en el tablero.
7. Silencio de 72 horas cuenta como presunta y no habilita aprendizaje; volver en 7 días la anula.
8. "Apagar" desde el panel: la siguiente consulta ya no recibe esa respuesta.
9. Un "sigue igual" suspende la respuesta aprobada y abre caso.
10. Una propuesta de más de cuatro semanas sale de la lista.
11. Una conversación de quien negó el permiso de IA no entra al agrupado.
12. En el sitio de pruebas: recorrido del panel con capturas en español e inglés (ejemplos de cada país). La guía va en la ayuda interna "?", nunca en Docs públicos.

## Estado al 24 dic 2026: espera a la 1.0

El dueño del módulo `camila` contestó que este cambio puede esperar a la versión estable (papel:
`docs/autorizaciones/2026-12-24-camila-problemas.md`). No se programó. Queda anotado en
`docs/DESPUES-DE-LA-1.0.md`. El borrador del módulo del servidor, sin pruebas ni enganches, está en
`docs/investigaciones-rea/2026-12-24-camila-problemas-borrador.ts.txt`.

### Lo que el dueño exige corregir antes de construirlo

1. Guardar la solución aprendida en las tablas nuevas, sin alterar `camila_conocimiento`.
2. Contar y marcar cada caso en un solo lote: si falla, no se vuelve a contar ni a pagar.
3. Una solución aprendida nunca sale por el camino general de respuestas aprobadas: solo a su país y a
   su tipo de usuario. Un país desconocido no vale para todos.
4. Solo lo que la persona confirmó habilita aprender. El silencio se cuenta aparte, como en el motor de hoy.
5. Se cuentan cuentas distintas, no casos. Un caso y su ticket no cuentan doble.
6. Interruptor «Aprendizaje de soluciones» que apague el análisis y el uso en vivo.
7. Revisar nombres y direcciones también en títulos y frases, y quitar los nombres antes de salir al
   proveedor. En tickets, comprobar la versión del permiso aceptado.
8. Al encajar una pregunta: manejar negaciones, dejar que el equipo vea y edite las frases, y reconocer
   temas sensibles también en chino.
9. Volver a aprobar una solución reinicia su cuenta de fallos.
10. Lecturas por índice y medidas contra el tope; el catálogo no recorre toda la tabla en cada pasada.
11. Un fallo del modelo se anota y no frena la cola.
12. El presupuesto de escrituras cuenta también las del gasto de cada llamada al modelo.
13. Cada punto con su prueba vista en rojo.
