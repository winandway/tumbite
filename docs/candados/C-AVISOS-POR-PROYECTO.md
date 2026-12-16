## C-AVISOS-POR-PROYECTO · Un aviso a quien tiene dos apps llega a las dos (13 dic 2026, Gerencia) — todos los países · servidor

- **Qué se rompió:** el canario mostró «avisosCelular: error» con el motivo «Expo respondió 400». Los 1414 tokens activos estaban bien formados. 56 personas tenían tokens activos de dos apps (cliente y Driver, o tokens viejos sin app guardada).
- **Causa real:** `notificarExpo` manda en UN solo envío todos los teléfonos de la persona, y los avisos masivos mandan lotes de 100 mezclados. Expo rechaza entero un envío con teléfonos de proyectos distintos (`PUSH_TOO_MANY_EXPERIENCE_IDS`, 400). A esas personas no les llegaba el aviso en ninguna app.
- **Qué se hizo:** `mandarAExpo` en `notificaciones.ts`. Ante ese error separa los teléfonos por proyecto con el mapa `details` que devuelve Expo, manda cada grupo en su propio envío y devuelve los boletos en el orden original. Lo usan los avisos de siempre y los masivos.
- **Cómo comprobar:** la prueba `C-AVISOS-POR-PROYECTO` de `notificaciones.test.ts` falla sin el cambio. En producción, «avisosCelular» deja de ponerse en rojo con «Expo respondió 400».
- **Qué NO tocar:** no volver a mandar en un mismo envío teléfonos de apps distintas sin el reparto por proyecto.
- **C-AVISOS-CONTADOS (pedido de Gerencia, mismo día):** cada aviso que falla queda contado en la base, porque la memoria de la instancia se pierde al reiniciar. Va en una fila de `config` por hora (`avisos_fallos:AAAA-MM-DDTHH`, en `avisosFallos.ts`) con los fallos por código del proveedor y las personas que no recibieron en ningún teléfono, hasta 500 por hora. Solo se escribe cuando algo falla. «DeviceNotRegistered» no cuenta. Los avisos masivos también cuentan. En `/datos/salud`, `detalles.avisosCelular` da `fallos24h`, `personasSinAviso24h`, `fallosUltimaHora` y `codigos`. La pieza se pone roja desde 3 fallos en la hora (`FALLOS_HORA_ROJO`): uno suelto no la pone roja. Prueba: `C-AVISOS-CONTADOS` en `notificaciones.test.ts`, que falla si no se guarda el conteo.

### C-PRECIO-SIN-PRUEBA-EN-PRODUCCION (13 dic 2026)

- **Qué se rompió:** la app de clientes mostraba «Precio de prueba (sitio de pruebas)» en la cotización de Moto en Valencia, en producción, a clientes reales y a la cuenta de revisión de Apple.
- **Causa real:** toda ciudad abierta con «abrir ciudad» guarda su tarifa con `de_prueba = 1` (valor por defecto) y la app rotula así cualquier cotización con `dePrueba`.
- **Qué se hizo:** la ruta `POST /datos/viajes/cotizar` devuelve `dePrueba: false` cuando el sitio es producción. La marca interna de la tarifa no cambia (el panel la sigue viendo).
- **Cómo comprobar:** prueba «abierto Venezuela, Moto funciona en Caracas en producción…» en `motoVenezuela.test.ts`; en la app de producción, cotizar un viaje en Valencia: sin el rótulo de prueba.
- **Qué NO tocar:** no volver a mandar `dePrueba` crudo en producción.
