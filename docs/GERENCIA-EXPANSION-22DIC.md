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

## Segundo corte del 22 de diciembre · posterior al push en ensayo

Esta sección sustituye los pendientes del primer corte donde se indica un avance. No hubo traslados reales ni despliegue al sitio principal.

1. [Carabobo](CONCILIACION-CARABOBO-22.md). 1.620 residentes, 1.711 por zona, 1.605 coincidencias. Mismas 18 excepciones sin marca de prueba. El control local devolvió 2 y retuvo el conjunto para revisión. Siguen pendientes 15 zonas y 3 declaraciones de residencia. El control de conciliación se ejecuta aparte del motor. Cinco pruebas aprobadas.
2. [Tablas nuevas](ENSAYO-VE-AMPLIADO.md). Se validaron las 16 con datos sintéticos. Las 536 tablas funcionales coinciden por nombre con 293793d149. El respaldo excluye sesiones, de ahí las 535. Se restauraron 2.385 filas antes y 2.384 en destino. La tarifa cancelada se conserva en la central.
3. [Identidades físicas](INVENTARIO-AMPLIADO-22.md). Confirmadas las 25 vinculaciones lógicas y su estado vacío. YaDominios no expuso los identificadores físicos.
4. [Push de Global y Colombia](https://github.com/winandway/tumbite/commit/14bce7fbf551acffd9b3658e2e6c3a67edd90684) en codex/salud-global-colombia-22dic. Aprobación de calidad para ensayo con 48 pruebas en 11 archivos. Versiones servidas al 100 % del tráfico de cada host de ensayo. Global 30f4cd44-fd34-47ff-9e8a-3b82e97b6b5e, Colombia 8062b9be-b3ad-409c-889b-8ee8c9dc7448. Versiones anteriores respectivas 63f5ab27-d7b3-4f16-afb5-8ec74aaf4371 y 46126a72-b953-4a6a-b8aa-1b18b2228fa0. Se preservó la fecha efectiva 2026-12-20. Se comprobaron el código activo, los vínculos por identificador, los nombres de secretos y las respuestas de salud 204. Las rutas de estado, sonda y visita sin autorización devolvieron 403.
5. Intercambio firmado. La única identidad remota de ensayo se encontró desactivada, con cero sesiones vigentes y cuatro controles cerrados. Sin apertura remota. Con ambos módulos descargados desde Cloudflare, Miniflare en local, fecha compatible del repositorio 2026-10-01 y tráfico dirigido entre procesos simulados, la sonda firmada recibió 204. La repetición y la revocación recibieron 403. Al retirar un disparador de Global o invalidar el polígono de Colombia en memoria, cada servicio respondió 503. Queda pendiente repetir el caso firmado entre los dos dominios con una sesión sintética válida.
6. [Capacidad](INVENTARIO-AMPLIADO-22.md). Plan Cosmos de YaDominios. Uso de 26 bases sobre 9.999 y 6,61 GiB de 50 GiB del sitio. Suscripciones directas de Cloudflare sin verificar por 403 en las tres cuentas.
7. [F13](INVENTARIO-AMPLIADO-22.md). 43.357 solicitudes del 21 de diciembre sin errores del Worker. Sin más actividad registrada hasta el corte. Se preservaron el servicio y su base.
8. Ensayo de ida, recuperación y reversión. La revisión 293793d149 permitía el cambio de directorio con copia incompleta. La corrección del piloto se integró sobre esa revisión en la rama local codex/carabobo-bloqueo-copia-22dic, commit b5fb8aeea2. Pasaron las 41 pruebas del motor, cuentas y destinos regionales, y el control de tipos del servidor. No se publicó en Venezuela. El corte real sigue bloqueado.

La [verificación oficial](https://github.com/winandway/tumbite/actions/runs/51161164054) sobre 14bce7fbf5 terminó con éxito. Pasaron 16 trabajos, incluidas las ocho tandas y cobertura. El flujo omitió recorrido y candado visual. La publicación de ensayo se hizo tras la revisión especializada mientras continuaba la verificación general.
