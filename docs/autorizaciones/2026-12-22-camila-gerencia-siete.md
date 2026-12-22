# Divoox · camila · 22 dic 2026

Módulo: camila
Tipo: normal
Autor: Desarrollo de soporte
Ordenó: Richard
Cita: «Haz push de Camila, Valencia y las tarifas especiales sin activar aumentos.»
Commit: b904110077575d97bb0ad144ec412ba10fc80b57

## Qué se cambia

Separar el conteo de primeras licencias del umbral de elegibilidad y avisar de fallos temporales de archivos de WhatsApp.

## Por qué

Cinco primeras cargas de cuentas distintas aparecían como tres. Soporte confundía interrupciones recuperables con archivos ausentes.

## Riesgo y consecuencias

Duplicar avances al reanudar, contar una carga como solución o exponer adjuntos entre ciudades. Calidad verificó 124 casos locales y la creación idempotente de las dos tablas vacías. Los circuitos de dinero siguen sin prueba real. No autoriza activar recargos.

## Cómo se vuelve atrás

Ante una regresión, restaurar por la compuerta de publicación el código previo 6c66507b45 y comprobar salud y permisos. Conservar ambas tablas y los datos. Mantener apagados los incrementos durante toda la recuperación. Requiere un ciclo de publicación.

## Respuesta del dueño

Contesta: revisor-calidad
Qué gana: Separar el conteo de primeras licencias del umbral de elegibilidad y avisar de fallos temporales de archivos de WhatsApp.
Qué puede romper: Duplicar avances al reanudar, contar una carga como solución o exponer adjuntos entre ciudades.
¿Puede esperar a la 1.0?: No, el piloto ya subcuenta los avances y los agentes necesitan distinguir una caída recuperable.

## Verificación de la integración

Gerencia revisó la corrección de la limpieza de referencias de WhatsApp al borrar la cuenta y las dos guías del tabulador sincronizadas. El historial conserva sus operaciones con la cuenta anonimizada. Verificadas 414 guías y 109 pruebas de conocimiento y tono. La autorización original mantiene desactivados ambos alcances. Esta revisión no autoriza envíos a tiendas ni operaciones reales de dinero.
