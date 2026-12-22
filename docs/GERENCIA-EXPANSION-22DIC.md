# Expansión de Divoox · 22 de diciembre de 2026

Sesión recuperada **Bases por estado V4: crear producción y ensayar Carabobo**. Revisión de solo lectura de las tres cuentas. Se cerró el permiso puntual al concluir el inventario. No se creó ni se eliminó infraestructura, no se trasladaron datos ni se abrió tráfico.

## Inventario comprobado

| Cuenta directa | Bases D1 | Workers | Observación                                                                                                                     |
| -------------- | -------: | ------: | ------------------------------------------------------------------------------------------------------------------------------- |
| Venezuela      |        0 |       0 | El sitio tumbite de YaDominios reúne la principal con 535 tablas y 25 bases regionales vacías.                                  |
| Global         |        3 |       2 | Ensayo y recuperación. También permanecen una base y un servicio temporales de la prueba F13. Su presencia no acredita consumo. |
| Colombia       |        2 |       1 | Catálogo con 33 regiones y cobertura de Magdalena. Santa Marta 47001 sigue en borrador, con COP y America/Bogota.               |

Las conexiones de ensayo de Global y Colombia coincidieron con los destinos configurados. Ambos servicios respondieron HTTP 204 en salud. Los cuatro permisos de canje y consulta de estado de VE y CO estaban apagados. La consulta de suscripciones devolvió 403 en las tres cuentas. Quedan sin certificar los planes, límites y costos.

## Carabobo

1.616 residentes declarados, 1.707 registros por zona y 1.601 coincidencias. De las 121 diferencias, 18 carecen de marca de prueba, frente a 15 el 20 de diciembre. Hay 15 residentes sin zona y 3 casos con zona sin residencia declarada. El recuento arrojó 14 sesiones activas, un conductor y cero operaciones abiertas en ese momento. No se asignó a nadie automáticamente.

## Ensayos locales y pendientes en orden

1. **Venezuela**. [Recuperación regional](ENSAYO-VE-22DIC.md) en c3ca066ce5. Pasaron 26 casos por esquema, con 519 y 535 tablas, además de recuperación de 25 libros y tres pruebas de aceptación. Conciliar los 18 casos y confirmar los identificadores físicos de las bases, ya que el inventario solo distingue destinos lógicos. Comparar el motor del piloto con la versión vigente y repetir con datos sintéticos en las 16 tablas nuevas. Mantener pendiente el corte.
2. **Global y Colombia**. [Global](ENSAYO-GLOBAL-22DIC.md) y [Colombia](ENSAYO-CO-22DIC.md) en 14bce7fbf5. Se corrigieron localmente respuestas de salud que podían indicar disponibilidad sin una base válida. Prueba conjunta de piloto y Carabobo con 49 de 49 pruebas aprobadas en 12 archivos. Estos cambios permanecen en la rama aislada codex/expansion-tres-22dic. Integrar con la versión vigente, verificar y publicar en ensayo antes de comprobar el intercambio firmado de ida y vuelta y su revocación. Mantener Santa Marta en borrador hasta validar la cobertura.
3. **Capacidad**. Confirmar cuotas y consumo, revisar el uso de los dos recursos F13 y decidir su retiro antes de una nueva prueba de carga. Sin prueba de carga remota en esta revisión.
