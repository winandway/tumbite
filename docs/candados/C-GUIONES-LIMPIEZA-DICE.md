## C-GUIONES-LIMPIEZA-DICE · una limpieza final fallida pone el guion en rojo y dice por qué (26 dic 2026, Gerencia) — todos los países · guiones de pruebas

- **Qué se rompió:** ocho guiones de la vista previa anotaban «LA LIMPIEZA FALLÓ» dentro de un resultado con «ok: true»: el paso salía en verde. El del regalo la tenía rota en las dos corridas leídas (52005269092 y 52012318760) y nadie lo vio.
- **Causa real:** el aviso era un texto más en la lista de casos. En el del regalo, además, se intentaba borrar el asiento del libro, que es inmutable (`libro_inmutable`): fallaba siempre.
- **Qué se hizo:** la limpieza fallida va a la salida de errores con lo que contestó el servidor y pone `process.exitCode = 1`; el resultado dice `ok` según eso. También lo que se devuelve a como estaba (quién paga Moto, la comisión del restaurante, la ciudad del agente). El guion del regalo ya no toca el libro. `cerrarAlFinal` (`cerrarColgados.mjs`) hace lo mismo con un viaje que no se pudo cerrar.
- **Segundo fallo tapado (27 dic):** sin el borrado del libro, la limpieza del regalo seguía fallando (vista previa 52032135068): `moto/limpiar` no borraba `sms_respaldo_viaje` ni `equipo_cuentas` y la base se negaba. Ahora borra todo lo que cuelga de un viaje (`CUELGAN_DEL_VIAJE`) y, si algo la frena, contesta qué tabla es.
- **Cómo comprobar:** `guionesLimpieza.test.ts` y `guionRegaloLimpia.test.ts` (corre el guion real) en el «verify» de la nube. Rojos: 52031969586 y 52037719223.
- **Qué NO tocar:** no volver a meter un fallo en la lista de casos; no borrar asientos del libro.
