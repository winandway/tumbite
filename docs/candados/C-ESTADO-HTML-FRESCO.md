## C-ESTADO-HTML-FRESCO · 28 dic 2026 · HTML público del estado en ambos idiomas

- **Fallo.** En la segunda lectura de https://divoox.com/status y https://divoox.com/es/status el borde anunciaba hasta 14 400 segundos de vigencia y la etiqueta de la plantilla se repetía aunque cambiara la medición. Una petición condicional podía recibir 304 antes de insertar el estado nuevo. La cabecera por sí sola no prueba que se conservaran datos viejos cuatro horas ni explica la decisión de indexación de Google.
- **Causa.** El servidor reenviaba las condiciones de la copia anterior a los archivos estáticos. El HTML dinámico conservaba los identificadores de esa plantilla y permitía que una caché externa lo guardara.
- **Corrección.** Solo en las dos páginas, `app.ts` omite If-None-Match e If-Modified-Since al pedir el archivo. En `estadoPublico.ts`, `conEstadoInicial` envía Cache-Control no-store y retira ETag, Last-Modified y Content-Length antes de insertar el estado, incluso si falta la medición. Conserva los 45 segundos de caché interna. No se modifica el reloj de medición.
- **Comprobación.** En `apps/servidor/src/app.test.ts` y `estadoPublico.test.ts` fallaban tres casos antes del cambio (304 en ambos idiomas y política pública de 45 segundos). Ahora GET y HEAD condicionales devuelven 200 sin identificadores de plantilla y la página de términos sigue admitiendo 304. Tras el despliegue, comprobar ambas direcciones dos veces, incluida una recarga condicional, y verificar la última medición en el HTML sin ejecutar JavaScript.
- **Referencia.** El HTML se corrigió en `84790e9d74d`. No extender no-store al resto del sitio ni suprimir la caché interna.

### Actualización de la página y del pie

El borde también anunciaba cuatro horas de vigencia en las copias de https://divoox.com/datos/estado-publico y https://divoox.com/datos/estado-publico/resumen. Una actualización del navegador podía volver a mostrar datos anteriores al HTML recibido. Solo estas dos respuestas JSON llevan `private, max-age=30`. El navegador puede reutilizarlas durante 30 segundos. Se conservan `noindex` y la caché interna común de 45 segundos.

Dos pruebas en `estadoPublico.test.ts` fallaron con `public, max-age=30, s-maxage=45`. Con la corrección pasaron los cinco casos seleccionados. Comprueban la política privada y `noindex`, y que cinco consultas consecutivas y la consulta del pie no vuelven a leer la base. Tras el despliegue, repetir dos veces cada petición y comprobar las cabeceras, la hora de medición y el nivel general frente a las páginas de ambos idiomas. Ver el cambio con `git log -S CABECERAS_ESTADO -- apps/servidor/src/rutas/estadoPublico.ts`.

- **Commits verificados localmente.** 84790e9d74d y cd1c6375f15.
