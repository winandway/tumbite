# Divoox Colombia · Santa Marta

**Bitácora de pruebas · 18 de diciembre de 2026 · Detroit**

El piloto permite revisar un área en el centro de Santa Marta. El mapa local y los datos de Cloudflare parten del mismo trazado. Al editar el mapa se genera una propuesta descargable. Ningún cambio se sincroniza automáticamente. Para el equipo local, descargar el HTML, abrir en Chrome con conexión, mover los círculos rojos, probar direcciones dentro y fuera y devolver el GeoJSON con los sectores faltantes. No enviar domicilios particulares.

## Colombia · Inventario D1 de ensayo del 18 de diciembre de 2026

Richard eligió mantener el acceso en Divoox y delegar después. Codex creó y consultó dos bases gratuitas bajo Divoox Colombia, con preferencia por el este de Norteamérica. La ubicación física no está confirmada.

| Base                                                                                                                                                          | Verificación de lectura en Cloudflare                                                          |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| [divoox-co-catalogo-pruebas](https://dash.cloudflare.com/0fa4bbfff567eadb6af1ba8f87e1e9f8/workers/d1/databases/89fec387-7f84-4af2-b02c-0d2be3f4cfa0/metrics)  | 32 departamentos y Bogotá D. C. El único enlace regional configurado apunta a Magdalena (47).  |
| [divoox-co-magdalena-pruebas](https://dash.cloudflare.com/0fa4bbfff567eadb6af1ba8f87e1e9f8/workers/d1/databases/641550f8-2e12-400c-b0ae-18ab486e9d65/metrics) | Santa Marta (47001), zona CO-MAG-SANTA-MARTA, COP, America/Bogota y seis vértices en borrador. |

El enlace nacional es una referencia por nombre. Falta conectar el servidor. No hay pedidos, usuarios reales ni zonas comerciales habilitadas en estas bases. No repetir las altas.

## Evidencia de esta noche

- El mapa funciona en Chrome con el callejero de OpenFreeMap. Con el primer proveedor se vio un error 403 al abrir el archivo local. Se sustituyó y se comprobó la vista, la detección interior y exterior, la restauración y la descarga. Falta comprobar dispositivos físicos. El polígono es manual. No es un límite municipal oficial.
- Se ejecutaron 28 pruebas locales en seis archivos con Vitest. Pasaron la revisión de tipos del servidor y del mapa y el análisis estático de los archivos TypeScript y del generador. No se ejecutó la verificación completa del repositorio ni se publicó el código.
- Se reconstruyeron ambas bases en memoria con los guiones de ensayo, dos veces sin duplicar. El catálogo rechazó una ciudad asignada al departamento equivocado, una región inexistente y un intento de activar el borrador. Es una reconstrucción de datos de prueba, no una copia de seguridad de producción.
- El motor de cobertura respondió correctamente a la apertura simulada, el exterior y la pausa. La sesión siguió válida en su base original. Una base distinta rechazó el mismo token con HTTP 401. No se ha implementado el inicio de sesión internacional.
- El usuario administrador de Global y Colombia es compartido. Antes de delegar, probar con un usuario individual restringido a Colombia y verificar que no vea Global ni Venezuela. No compartir la contraseña del administrador.

## Trabajo siguiente en orden

Cada revisión debe comprobar cambios previos, anotar qué ejecutó y saltar a otra tarea independiente si falta acceso. Mantener el piloto aislado. No desplegar, crear recursos, invitar, facturar ni copiar usuarios reales durante el seguimiento.

1. **Registro.** El selector de residencia en packages/compartido/src/lugarCuenta.ts admite VE y US. Preparar una opción de ensayo CO detrás de una configuración desactivada. Probar Magdalena → Santa Marta y conservar el registro anterior. Una ciudad sin datos debe mostrarse pendiente, nunca saltar a Miami o Valencia.
2. **Viaje.** Simular cuenta domiciliada en Valencia y punto de servicio en Santa Marta. Mantener la residencia, el identificador y el historial. Probar regreso a Venezuela, selección manual y GPS denegado. Separar el perfil de cliente de cualquier autorización laboral.
3. **Identidad.** Revisar apps/servidor/src/sesion.ts. Diseñar y probar localmente el intercambio por una sesión de alcance colombiano con identidad estable, expiración y revocación. Probar que una sesión cerrada y un rol de gerente venezolano no habiliten acceso colombiano. No copiar tablas de sesiones.
4. **Servidor.** Resolver 47001 → 47 → base de Magdalena desde una lista controlada. Simular enlace ausente, tiempo de espera y caída regional. Rechazar el pedido sin recurrir a otra región. Verificar que Venezuela siga respondiendo. Ensayar con datos ficticios.
5. **Mapa.** Comprobar teléfono y escritorio, bordes, puntos en el mar, vías de acceso, marcadores, trayectos y direcciones. Validar con el operador qué sectores incluir, en especial El Rodadero, Gaira, Taganga y aeropuerto. Ninguno se debe anunciar cubierto por defecto.
6. **Operación.** Ensayar tarifas en COP en centavos internos, cancelación, pago duplicado y devolución simulada. Validar aparte con dLocal Go la tarjeta guardada y el país de procesamiento. Exigir responsable local, atención de emergencias y conductores habilitados antes de abrir.
7. **Salida controlada.** Documentar prueba de respaldo y restauración, métricas de latencia y errores, alertas de consumo, reversión y prueba cerrada de punta a punta. Presentar a Richard los resultados, costos y decisiones antes de cualquier publicación.

## Reproducción local desde la raíz

```sh
node scripts/zonas/santa-marta/generar.mjs > /tmp/Divoox-Santa-Marta.html
node_modules/.bin/vitest run apps/servidor/src/zonas/santaMarta.test.ts apps/servidor/src/zonas/catalogoColombia.test.ts apps/servidor/src/territorio.test.ts apps/servidor/src/sesionSeRenueva.test.ts packages/compartido/src/zonaPorPais.test.ts packages/compartido/src/territorio.test.ts
```

Los archivos catalogo.sql y magdalena.sql de scripts/zonas/santa-marta son para bases independientes de ensayo. El piloto no se importa en la aplicación pública.

Referencias del mapa y de los códigos territoriales — [GeoNames](https://www.geonames.org/3668614/santa-marta.html), [Colombia en Mapas](https://www.colombiaenmapas.gov.co/?module=usosuelo_punto&u=47001), [OpenFreeMap](https://openfreemap.org/quick_start/).

## Comprobación del 20 de diciembre de 2026

El catálogo de prueba devolvió 33 regiones y solo Magdalena enlazada. La D1 regional devolvió CO-MAG-SANTA-MARTA, COP, America/Bogota, borrador y seis vértices. Se añadieron dos módulos de ensayo con destinos HTTPS fijos y pruebas de interrupción, repetición y revocación. El catálogo es el único destino de co-consultas.sql. Mantener las bases nacionales sin credenciales de Global. Ver [condiciones y reversión](ESTADO-PRE-MIGRACION.md). No se habilitan pedidos.
