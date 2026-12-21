## C-CAMILA-RESOLUCION · Resolver antes de escalar

El primer piloto asignaba todos los urgentes a administradores aunque pudieran contestarse por reglas. La marca de derivación bloqueaba el segundo análisis. El seguimiento enviaba al equipo hasta la inactividad sin señales de avería tras dos avisos. Ver [operación](../CAMILA-2.md).

El cambio «fix(soporte): resuelve consultas antes de escalar y vigila inactividad sin insistir» sustituye la asignación del reloj por revisión por último mensaje. Conservar la condición de concurrencia, el lote transaccional, la comprobación posterior del envío y de las fotos, el canal existente y los filtros de reclamo. Las pruebas de fotos e inactividad fallaron antes del cambio. Ejecutar las suites de resolucion.test.ts y trabadasAuto.test.ts. Deben impedir cierres con datos insuficientes, duplicados y terceros avisos. Si hay anomalías, pausar el piloto y reconciliar las entregas fallidas antes de reintentar. La pausa no retira un correo entregado.
