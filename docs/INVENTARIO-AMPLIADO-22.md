# Inventario ampliado de Divoox · 22 de diciembre de 2026

Lectura de Cloudflare Analytics y del inventario de YaDominios para tumbite. Sin cambios de cuenta, carga inducida, escrituras SQL ni traslado de usuarios.

## Destinos regionales

YaDominios Cosmos hasta el 10 de octubre de 2027. 26 bases de 9.999, quedan 9.973. Almacenamiento del sitio 7.096.172.344 de 53.687.091.200 bytes a las 07:01 UTC. El aviso de dominio del panel difiere de la consulta DNS, que devolvió ambos servidores esperados para divoox.com. No cambiar DNS por ese aviso.

Las 25 bases regionales tienen nombres de recurso distintos, región ENAM, 12.288 bytes cada una y cero tablas. El inventario carece de UUID y el registro reciente no aporta el vínculo físico. La consulta de metadatos de archivo SQLite fue rechazada. Sigue pendiente la relación oficial de identificadores físicos antes de cualquier corte. La principal tiene 538 tablas incluidas internas, 536 funcionales cuyos nombres coinciden exactamente con las declaraciones de schema.sql de 293793d149. El esquema ejecutado en SQLite local también contiene 536 tablas funcionales. El respaldo contiene 535 porque apps/servidor/src/copiaBase.ts excluye expresamente sesiones mediante NO_SE_RESPALDAN en ambas versiones.

| Conexión                     | Recurso                                   |
| ---------------------------- | ----------------------------------------- |
| DB_VE_AMAZONAS               | site-tumbite-db-ve-amazonas               |
| DB_VE_ANZOATEGUI             | site-tumbite-db-ve-anzoategui             |
| DB_VE_APURE                  | site-tumbite-db-ve-apure                  |
| DB_VE_ARAGUA                 | site-tumbite-db-ve-aragua                 |
| DB_VE_BARINAS                | site-tumbite-db-ve-barinas                |
| DB_VE_BOLIVAR                | site-tumbite-db-ve-bolivar                |
| DB_VE_CARABOBO               | site-tumbite-db-ve-carabobo               |
| DB_VE_COJEDES                | site-tumbite-db-ve-cojedes                |
| DB_VE_DELTA_AMACURO          | site-tumbite-db-ve-delta-amacuro          |
| DB_VE_DEPENDENCIAS_FEDERALES | site-tumbite-db-ve-dependencias-federales |
| DB_VE_DISTRITO_CAPITAL       | site-tumbite-db-ve-distrito-capital       |
| DB_VE_FALCON                 | site-tumbite-db-ve-falcon                 |
| DB_VE_GUARICO                | site-tumbite-db-ve-guarico                |
| DB_VE_LARA                   | site-tumbite-db-ve-lara                   |
| DB_VE_LA_GUAIRA              | site-tumbite-db-ve-la-guaira              |
| DB_VE_MERIDA                 | site-tumbite-db-ve-merida                 |
| DB_VE_MIRANDA                | site-tumbite-db-ve-miranda                |
| DB_VE_MONAGAS                | site-tumbite-db-ve-monagas                |
| DB_VE_NUEVA_ESPARTA          | site-tumbite-db-ve-nueva-esparta          |
| DB_VE_PORTUGUESA             | site-tumbite-db-ve-portuguesa             |
| DB_VE_SUCRE                  | site-tumbite-db-ve-sucre                  |
| DB_VE_TACHIRA                | site-tumbite-db-ve-tachira                |
| DB_VE_TRUJILLO               | site-tumbite-db-ve-trujillo               |
| DB_VE_YARACUY                | site-tumbite-db-ve-yaracuy                |
| DB_VE_ZULIA                  | site-tumbite-db-ve-zulia                  |

## Consumo directo en Cloudflare

Ventana UTC del 21 de diciembre a las 20:30 al 22 a las 20:20. Sumas del proveedor, sin extrapolar a facturación mensual.

| Servicio          | Solicitudes Worker | Errores Worker | Filas leídas D1 | Filas escritas D1 |
| ----------------- | -----------------: | -------------: | --------------: | ----------------: |
| Venezuela directa |         Sin series |     Sin series |      Sin series |        Sin series |
| Global ensayo     |                  5 |              0 |              53 |                 0 |
| Global F13        |             43.357 |              0 |         634.971 |             3.365 |
| Colombia          |                  1 |              0 |              46 |                 0 |

Colombia suma 45 filas de catálogo y una de Magdalena. La base de recuperación Global no tuvo series en la ventana. La cuenta directa de Venezuela no incluye las bases del sitio en YaDominios. Las tres consultas de suscripción respondieron HTTP 403. Faltan planes, cuotas y costos directos certificados.

## F13

La actividad observada de divoox-preview-f13-global se concentró entre las 20:30 y 21:00 UTC del 21. Sin actividad posterior registrada hasta el corte. La base ocupa 7.200.768 bytes. La automatización de origin/codex/f13-global-21dic solo verifica y prepara. Conservar ambos recursos hasta autorizar su retiro y verificar dependencias. No se hizo otra prueba de carga.
