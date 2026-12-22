## C-CAMILA-RESOLUCION · Resolver antes de escalar

El primer piloto asignaba todos los urgentes a administradores aunque pudieran contestarse por reglas. La marca de derivación bloqueaba el segundo análisis. El seguimiento enviaba al equipo hasta la inactividad sin señales de avería tras dos avisos. Ver [operación](../CAMILA-2.md).

El cambio «fix(soporte): resuelve consultas antes de escalar y vigila inactividad sin insistir» sustituye la asignación del reloj por revisión por último mensaje. Conservar la condición de concurrencia, el lote transaccional, la comprobación posterior del envío y de las fotos, el canal existente y los filtros de reclamo. Las pruebas de fotos e inactividad fallaron antes del cambio. Ejecutar las suites de resolucion.test.ts y trabadasAuto.test.ts. Deben impedir cierres con datos insuficientes, duplicados y terceros avisos. Si hay anomalías, pausar el piloto y reconciliar las entregas fallidas antes de reintentar. La pausa no retira un correo entregado.

### Aprendizaje con evidencia de inicio

El historial se recorría sin reconocer el alta ni confirmaciones después de una cortesía. En ad2ef3476e se enlaza la guía de inicio con la primera licencia posterior en 48 horas y se admite una cortesía neutra. En 14be1fc8f8 se distingue ese avance en ambos idiomas. Antes de estos cambios fallaban las pruebas de inteligencia y del panel. Ejecutar inteligencia.test.ts e InteligenciaCamila.test.tsx. Tres cuentas aportan una guía, una cuarta recibe la respuesta y un reporte la retira. Conservar negativas, separación por canal, filtros sensibles y distinción entre avance y cierre. Nunca usar envíos aprendidos para autoalimentar el umbral.

En cc7e7983e0 se corrigió la pérdida de confirmaciones en pasado. La reproducción aislada con el corte de producción contabilizaba un uso y cero confirmaciones ante «Ya me funcionó». La prueba de conversación de inteligencia.test.ts exige uno de cada uno. Conservar el filtro de signos y el reconocimiento de frase completa porque también protege el cierre de tickets.

### C-CAMILA-CONTEO-AVANCES · 22 dic 2026

El contador de primeras licencias se detenía en tres por usar la muestra de aprendizaje. La corrección «fix(camila): cuenta primeras licencias por cuenta y guía sin limitar el total a tres» separa la muestra del conteo. Un conjunto en memoria por guía distingue cuentas incluso si coinciden en la misma cubeta. Al completar un corte reanudado se vuelven a leer las recomendaciones candidatas de ambos canales hasta los límites del corte para deduplicar entre páginas. No se guardan identificadores adicionales. El total se actualiza al finalizar un nuevo ciclo.

En inteligencia.test.ts dos casos dieron tres en vez de cinco antes del cambio. Exigir cinco, tres evidencias para el umbral y una sola confirmación explícita. La prueba incluye reintentos entre páginas y canales, falta de consentimiento, cargas previas, futuras y posteriores a 48 horas. Mantener los filtros de aprendizaje, los reportes y las confirmaciones independientes del conteo.
