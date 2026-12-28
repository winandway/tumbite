# Autorización para tocar un módulo congelado

Módulo: camila
Tipo: normal
Autor: desarrollador (sesión de la arquitectura de Camila)
Ordenó: Richard (27 dic 2026, hacia las 21:25 UTC; pasada por Gerencia)
Cita: «Autorizo» a la pregunta: «¿Autorizas romper el congelamiento de camila para que, si alguien ya contó un problema y su nota de voz no se pudo entender, se abra su caso en vez de quedarse esperando?»
Commit: 6e1f63988f46d9c4217f014de658ced619a07b68

## Qué se cambia

Por WhatsApp, si en las últimas dos horas la persona escribió un problema y su nota de voz no se pudo entender, se abre su caso desde ese primer audio, con lo que ya contó. Si ya tenía un caso abierto, sigue ese. La persona recibe la misma frase de hoy, sin promesas nuevas.

Quien no ha contado ningún problema sigue igual: el primer audio recibe su frase y el caso se abre si insiste.

Archivos: `camila/cerebro.ts` y sus pruebas (`whatsappEntrante.test.ts`, `camila/percepcion/enCurso.test.ts`). Sin tablas nuevas.

## Por qué

A quien ya había contado su problema se le pedía escribirlo otra vez, y nadie del equipo se enteraba.

## Riesgo y consecuencias

Riesgo medio. El equipo verá algunos casos más. Reconocer «contó un problema» usa la misma regla de las fotos: si no lo reconoce, pasa lo de hoy.

## Cómo se vuelve atrás

Revertir este cambio por el tren. No deja datos que limpiar.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: quien ya contó su problema y manda una nota de voz que no se entiende queda con su caso desde el primer audio, con lo que contó.
Qué puede romper: puede abrirse un caso de más si el problema contado en las últimas dos horas ya estaba resuelto.
¿Puede esperar a la 1.0?: No. Es gente con un problema de la que nadie del equipo se entera.

Nota del revisor (27 dic): aprobado. La cita cubre el cambio. No duplica casos: si ya hay uno abierto, sigue ese. Sin problema contado, el primer audio no abre caso. Queda dicho que solo vale para WhatsApp y que la frase que recibe la persona no cambia. No visto en la nube ni en producción.
