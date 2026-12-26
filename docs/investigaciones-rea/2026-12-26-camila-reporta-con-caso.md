# Camila: «lo reporto» abre un caso con número: investigación y decisión

**Fecha:** 26 dic 2026 · **Rama:** `fase-camila-reporta-caso-26dic` · **Quién pidió:** Richard («Acepto» a la pregunta de Gerencia) · **País:** todos.

## 1. Referencia estudiada

| Qué                                | Qué se miró                                                              |
| ---------------------------------- | ------------------------------------------------------------------------ |
| Nuestro chat de soporte en pruebas | El recorrido real de un mensaje que pide reportar algo (REA, navegador)  |
| Nuestro código de Camila           | Dónde nace la promesa y dónde se abre un caso                            |
| Producción, solo lectura           | Cuántas promesas quedaron sin caso y quién sigue sin respuesta           |
| Intercom, Help Scout, Gorgias      | Cómo cuentan un traspaso a una persona (ficha del 24 dic, misma carpeta) |

## 2. Evidencia y sus limitaciones

**Paquete REA:** `docs/investigaciones-rea/evidencia-rea-2026-12-26-camila-reporta-con-caso.json.gz` (1 registro, escenario de navegador sobre nuestro sitio de pruebas, como visitante).
**sha256 del .gz:** `777553af373dbbb2095b1796b127df80e760dfb68fd36144561de6fa903735c0`

- R1 [REA ev_0026a429] En el chat público de soporte del sitio de pruebas se escribió «No puedo conectarme en Divoox Driver, por favor reportalo al equipo tecnico». El navegador hizo un POST a `/datos/camila/mensaje` (respuesta 200) y pintó la respuesta de Camila. No hubo ninguna otra llamada: todo lo que pasa con esa promesa se decide dentro de `recibirMensaje`, en el servidor. Por eso el arreglo va en el servidor y vale igual para web, apps, WhatsApp y correo.
- C1 [OBS, nuestro código] La respuesta del modelo es texto libre. Un caso solo se abría si el modelo llamaba a la herramienta de pasar a una persona, o si el código detectaba dinero, enojo o un «no supo». El filtro de tono (`PROMETE_SIN_HACER`) no cubría «lo reporto», «lo paso al equipo» ni «una persona te responde».
- C2 [OBS, nuestro código] El reporte de fallo conversado (el que da un número F-) corre en web, app y correo, no en WhatsApp, que es por donde escriben casi todos los conductores.
- P1 [OBS, producción en solo lectura, 26 dic] Un conductor de Valencia recibió cuatro veces «lo reporto al equipo técnico» sin que se abriera nada. En la semana: cuatro personas, quince mensajes. Dos conductores (Valencia y Guacara) tienen un ticket abierto sin respuesta del equipo desde el 25 dic.
- G1 [REA, ficha del 24 dic: I5, H1, G2] Los grandes separan «resuelto por el agente» de «pasado a una persona»: pedir una persona nunca cuenta como resuelto, y el traspaso queda como una conversación asignada al equipo, a la vista en su bandeja.
- G2 [INF] Que el cliente reciba un número al abrirse su caso es práctica común de las mesas de ayuda. No se capturó una página que lo documente para estos productos.

### Límites

- El registro de REA guarda la secuencia de red y los pasos, no el texto de la respuesta. El texto exacto de las promesas sale de producción en solo lectura.
- No se miró ninguna pantalla interna de terceros ni se usó ninguna cuenta ajena.
- [NV] Cómo detectan los grandes, por dentro, que su agente prometió algo.

## 3. Diagrama técnico

```mermaid
flowchart TD
  A[Texto final de Camila: modelo, reglas, formulario, traducción] --> B{¿Promete reportar, pasar o que alguien responde?}
  B -->|no, o ya trae número| Z[Sale igual]
  B -->|sí| C{¿Quien escribió es un contestador automático?}
  C -->|sí| Q[Se quita la promesa; si no queda nada, Camila calla]
  C -->|no| D{¿Hay un caso abierto?}
  D -->|no| E[Abrir caso, motivo reporte]
  D -->|sí| F[Anotar el problema en ese caso y pasarlo a reporte]
  E --> G{¿Se pudo escribir?}
  F --> G
  G -->|sí| H[Agregar: Tu número de caso es S-XXXXXX]
  G -->|no| I[Quitar la promesa o decir que no se pudo anotar]
  H --> J[Bandeja del equipo con el mismo número]
```

## 4. Comparación con Tumbite

| Punto                                  | Antes                                | Ahora                                  |
| -------------------------------------- | ------------------------------------ | -------------------------------------- |
| Promesa del modelo sin herramienta     | Salía sin dejar nada escrito         | Abre caso y da número, o no sale       |
| WhatsApp                               | Sin reporte conversado               | Mismo guardián que los demás canales   |
| El equipo se entera                    | Solo si alguien leía la conversación | Caso en la bandeja con motivo y número |
| La persona puede preguntar por su caso | Solo los fallos F-                   | También los casos S-                   |
| Si la base falla                       | La promesa salía igual               | La promesa se quita                    |

## 5. Decisión

Un guardián en código sobre el texto final, no una instrucción más al modelo: una instrucción se puede ignorar y el guardián no. El número se deriva de la llave del caso para no crear tabla ni columna. Se reutiliza `abrirCaso` y la bandeja que ya existe. Lleva interruptor en Ajustes para volver atrás al instante. El caso con número entregado no se cierra por falta de noticias mientras el equipo no haya contestado.

Lo que queda para después, en su propia rama: aprobar lo que Camila aprende y ver lo mínimo de la cuenta por WhatsApp (el dueño del módulo dijo que pueden esperar a la 1.0).

## 6. Pruebas de aceptación

- La frase real del conductor por WhatsApp abre un caso y la respuesta trae su número.
- Una respuesta sin promesa no abre nada.
- Con la tabla de casos fallando, la promesa no sale.
- A un contestador automático no se le abre caso.
- Con un caso ya abierto, el problema nuevo queda anotado y se da ese número.
- Interruptor apagado: todo como antes.
- Ninguna salida de `recibirMensaje` se salta el guardián (barrido estático).
- El peor turno cabe en el presupuesto de escrituras.
- El panel muestra el número y el motivo en español y en inglés.

Todas en `apps/servidor/src/camila/reportaConCaso.test.ts` y `apps/panel/src/panel/SuperCamilaReporta.test.tsx`, vistas en rojo con el guardián apagado.
