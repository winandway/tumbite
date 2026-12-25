# Divoox · Estado previo a la migración

20 de diciembre de 2026, Detroit. Registro de la rama de ensayo. Conservar la cronología local del 19 al conciliar. Sin autorización de corte.

## Cambios desde b7b4427

- El [PR 91](https://github.com/winandway/tumbite/pull/91) incorpora 15440ce. El [control anterior](https://github.com/winandway/tumbite/actions/runs/50581441322) aprobó 16 trabajos y omitió dos. No acredita este cambio.
- Global pasó de cero D1 a divoox-global-pruebas, con preferencia por el este de Norteamérica. No garantiza jurisdicción. Con Workers Free comprobado y sin usuarios se ejecutó dos veces global-pruebas.sql. D1 informó 10 tablas, siete índices explícitos, tres disparadores, una versión, cuatro servicios inactivos, cero identidades, marcador recuperado, quick_check correcto y foreign_key_check sin incidencias.
- Colombia mantiene dos D1 y Workers Free. Se confirmó el enlace único entre 33 regiones y Magdalena. Solo cobertura en borrador. El adaptador de Venezuela respondió por MCP tras el anterior 10000. Workers Paid en la cuenta directa, sin D1. Nada se provisiona allí.
- YaDominios respondió en producción y pruebas. Hay 520 tablas en ambos catálogos, 500 y 501 índices explícitos respectivamente. Las 25 lecturas individuales devolvieron cero objetos de aplicación. Falta conocer identificadores físicos, cuotas, equivalencia de definiciones y copias verificadas. No distribuir el esquema completo indiscriminadamente.
- Carabobo pasó de 1175 a 1290 residentes declarados y de 1243 a 1363 por zona. Coinciden 1277. De 99 diferencias, 15 carecen de marca de prueba. Doce requieren verificar zona y tres residencia. No mover cuentas por ubicación temporal.
- En laboratorio pasaron 48 pruebas de 12 archivos, con contactos entre módulos inyectados, sin red externa. La recuperación de Carabobo en memoria usó datos ficticios, 519 tablas respaldadas y 2362 filas. Dos apuntes conservaron 400 centavos. La sesión quedó excluida del respaldo. Estas cifras no miden al proveedor.

## Condiciones de apertura del ensayo

La configuración scripts/celdas/ensayo limita cuentas, módulos y enlaces por identificador. Verificar nuevamente las cuentas y el costo antes de cualquier cambio. Instalar co-consultas.sql solo en el catálogo de ensayo. Los módulos no importan la aplicación comercial. Exigir verificación oficial en el commit y revisión independiente si hay protecciones. No publicar desde la configuración de producción.

Guardar ESTADO_CO y SONDA_CO como secretos independientes de 32 bytes en hexadecimal en ambos servicios. ESTADO_VE es exclusivo de Global y no habilita Venezuela. Rotar en ventana cerrada, desactivar autorizaciones, renovar ambos extremos y rechazar el valor anterior. El reloj no acepta fechas futuras, validez 30 segundos, salida a Global limitada a tres segundos y sonda a cinco segundos. Cero reintentos automáticos. Ejecutar limpiarConsultas por tandas en cada base de consultas después del ensayo.

Confirmar GET de salud y POST firmado sin cuerpo en los dos hosts de ensayo. Obtener referencia y huella exclusivamente de una sesión ficticia canjeada. El operador de Global ejecuta comprobarColombia. Colombia exige identificador de uso único y pregunta dos veces por la vigencia a Global, antes y después de consultar las dos bases. No aceptar redirecciones ni caché. Probar corte, repetición, caducidad, rotación, recuperación y aislamiento. Las pruebas locales no certifican la red.

## Reversión

Deshabilitar los permisos del ensayo y el acceso a las rutas, conservar identificadores de versión, exportar solo los objetos de prueba y verificar integridad antes de restaurar una copia aparte. Volver a la versión compatible del Worker si existe. En una instalación inicial mantenerla cerrada. No borrar bases. Conservar marcadores de uso hasta su vencimiento. No reactivar credenciales ni sesiones restauradas. Falta comprobar recuperación independiente del proveedor, continuidad, costos, dispositivos y autorización final.

La ruta interna de sonda en Global solo acepta el identificador sintético sim-ensayo-20dic, con sesión y pase canjeado vigentes. Requiere OPERADOR como cuarto secreto independiente y una prueba firmada de 30 segundos para la audiencia exacta de la ruta. Conservar la ruta cerrada fuera del ensayo. Global inicia la llamada a Colombia y vuelve a comprobar la sesión al terminar. No se expone la emisión de credenciales al público.

## Revisión del 22 de diciembre de 2026

[Inventario de las tres cuentas y ensayos regionales](GERENCIA-EXPANSION-22DIC.md). Carabobo registra 18 diferencias sin marca de prueba. Continúa pendiente el corte.
