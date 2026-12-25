# Colombia · Verificación local de Santa Marta · 22 de diciembre de 2026

Base del ensayo b6bca7f72b. El primer commit de este archivo identifica la corrección mediante `git log --diff-filter=A -- docs/ENSAYO-CO-22DIC.md`. Solo datos sintéticos. Sin despliegue, escrituras remotas ni pedidos comerciales.

## Qué se corrigió

El Worker respondía 204 en la consulta de salud al comprobar solo la dirección y el entorno. Dos pruebas fallaron porque faltaban bases independientes o el polígono era incorrecto. Ahora la entrada de Colombia devuelve 503 sin datos privados en esos casos, si faltan tablas o si las consultas fallan. Mantener la validación de origen y de las solicitudes de visita separada de la salud.

El control verifica las 33 regiones del catálogo y el enlace de Santa Marta, DIVIPOLA 47001, a Magdalena. SQLite comprueba los nombres de la tabla de consultas y sus columnas mediante una subconsulta vacía. No se exige que existan consultas anteriores. La segunda base debe conservar el polígono autorizado, moneda COP, horario de Bogotá y estado de borrador. No activar cobertura para hacer pasar una prueba.

## Evidencia reproducible

- Ejecutar con Vitest los archivos colombia.worker.test.ts, servidores.test.ts, colombia.test.ts, pedidoSantaMarta.test.ts y catalogoColombia.test.ts. Pasaron las 13 pruebas de esos cinco archivos, además de la revisión de tipos de servidor y ESLint de los dos archivos del Worker.
- Por la entrada real del Worker en memoria se lanzaron diez tandas de 30 consultas de salud. Las 300 devolvieron 204 y el registro de visitas quedó vacío. El dominio incorrecto recibió 403. La recuperación del polígono devolvió la salud a 204.
- scripts/celdas/capacidad_local.py recuperó el catálogo con 33 regiones y una ciudad y la base de Magdalena con una cobertura. Cero diferencias. Un bloqueo simulado de Magdalena permitió seguir escribiendo en Carabobo y volver a escribir en Magdalena al liberar el bloqueo. La carga de conductores de ese guion corresponde a Venezuela.

## Pendiente externo

Verificar permisos y cuota antes del ensayo remoto. Comprobar la configuración de las dos bases de ensayo, la tabla de consultas, la salud y el viaje sintético entre Global y Colombia. Medir latencia y restauración en el entorno de ensayo. Un 204 local no certifica la operación en Cloudflare ni la apertura comercial.
