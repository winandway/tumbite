## C-CORREO-ENCUENTRA-SU-ESTADO · el correo de soporte reconoce a quien vive en la base de su estado (1 ene 2027, orden de Richard) — Venezuela · servidor

- **Qué se rompió:** con Carabobo en su base, quien escribía a soporte desde allá habría sido una desconocida. No llegó a producción: los estados siguen apagados.
- **Causa real:** el correo entra sin sesión, por la central.
- **Qué se hizo:** `entornoDelCorreo` (`baseDelRemitente.ts`) busca la base en el directorio, también con los alias que Camila ya reconoce. El contador diario del buzón y sus fallos (`camila_correo_dia`) viven en la central: un solo tope y el canario los ve. La limpieza diaria lo borra fuera del lote.
- **Cómo comprobar (vista en ROJO tres veces: sin la ruta, sin el contador central y con el lote mezclado):** `correoDelEstado.test.ts` y `celdasTopesIa.test.ts`.
- **Qué NO tocar:** no volver a leer `camila_correo_dia` en la misma consulta que otra tabla: iría entera a la central.
