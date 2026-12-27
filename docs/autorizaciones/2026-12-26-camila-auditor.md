# Camila: un auditor independiente que mide si la respuesta sirvió

Módulo: camila
Tipo: normal
Autor: desarrollo de Camila (sesión fase-camila-auditor-26dic)
Ordenó: Richard
Cita: «autorizo romper el congelamiento de camila para el auditor independiente, el asunto con sus siete estados y las señales de resultado» (Richard, chat de Gerencia, 26 dic 2026, 17:12 UTC).
Commit:

Riesgo: alto. Agrega dos tablas y una tarea de cada hora que lee las conversaciones de soporte.

## Qué se cambia

Todos los países. Candado C-CAMILA-AUDITOR. Diseño: `docs/CAMILA-AUDITOR.md`.

- Dentro del módulo, solo el panel: una pestaña nueva, «Auditor», en `SuperCamila.tsx`, con su componente `SuperCamilaAuditor.tsx` y su prueba.
- Fuera del módulo: la carpeta `apps/servidor/src/auditor/`, las tablas `auditor_asuntos` y `auditor_historial`, un disparador que impide cambiar el historial, la tarea del reloj `auditor_camila` (cada hora, minuto 36), tres rutas en `rutas/auditor.ts`, el borrado con la cuenta, la mudanza de base y la guía de la ayuda interna.
- No cambia ningún archivo de `apps/servidor/src/camila/`, ninguna tabla de Camila ni nada de lo que ella contesta. No hay llamadas al modelo ni datos nuevos hacia el proveedor.

## Por qué

Hoy no hay forma de saber si una respuesta de soporte resolvió algo. Camila no puede juzgar su propio trabajo: lo mide un módulo aparte, con registros que ella no escribe.

## Riesgo y consecuencias

- Lecturas: cada hora mira los mensajes nuevos y hasta doscientos asuntos vivos, en tandas de cincuenta personas y por índice. La consulta de bloqueos levantados recorre su tabla, porque hoy su índice solo guarda los vivos.
- Escrituras: hasta 1.500 filas por vuelta declaradas al reloj, y cero si nada cambió. Al principio escribe más, mientras repasa los últimos treinta días por partes.
- Privacidad: guarda la ficha, el tema, el estado y las horas de las señales. No guarda textos, nombres ni contactos, y se borra con la cuenta.
- Una cifra mal entendida: «Confirmado» no prueba que Camila lo causó, y el tema se reconoce por palabras sin medir todavía su acierto. La pantalla lo dice.
- No toca dinero: de las recargas y cargas solo lee su estado y su hora.

## Cómo se vuelve atrás

En «Camila · Soporte», pestaña «Auditor», se toca «Apagar el auditor»: la tarea deja de leer y de escribir sin publicar nada. Para quitar el código se revierte el cambio en un tren; las dos tablas pueden quedar sin uso.

## Respuesta del dueño

PENDIENTE_DUENO
