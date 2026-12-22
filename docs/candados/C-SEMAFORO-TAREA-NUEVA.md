## C-SEMAFORO-TAREA-NUEVA · una tarea nueva del reloj, sin su primera marca, no tumba la publicación (17 dic 2026, Gerencia) — todos los países · servidor

- **Qué se rompió:** la publicación del tren a57971b (00:41 UTC del 17 dic) quedó marcada como FALLIDA (00:57:37, «pasaron a rojo: relojHorarias») aunque la versión ya estaba viva y sana. A los pocos minutos la salud volvió a verde sola.
- **Causa real:** el tren traía una tarea nueva del reloj (la copia de la base, de fondo, contada como «de cada hora»). `saludRelojHorarias` pide que cada tarea tenga marca del turno actual o del anterior; una tarea que nace en la versión no tiene marca hasta su primera vuelta, y esa vuelta llega unos minutos después del cambio de versión. El semáforo de la publicación miró en ese hueco y la vio como «error».
- **Qué se hizo:** `saludRelojHorarias` recibe la edad de la instancia que responde. Una tarea SIN marca (nunca corrió) cuenta como «pendiente» mientras la instancia tenga menos de 15 minutos (`MS_TAREA_NUEVA`; `ARRANQUE_INSTANCIA` en `reloj.ts`, se pasa desde la salud en `app.ts`). Con la instancia más vieja, una tarea que nunca corrió vuelve a ser «error». Una tarea CON marca vieja es «error» siempre. Sin la edad (otros usos y pruebas) rige la regla de antes.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `reloj.test.ts` → «C-SEMAFORO-TAREA-NUEVA…»: con la regla vieja da «error» donde debe dar «pendiente».
- **Qué NO tocar:** el rojo de una tarea con marca atrasada, ni el rojo de una tarea que nunca corrió pasados los 15 minutos de la instancia. No darle a esta regla una marca escrita en la base al leer (la salud no escribe).

## Segunda vuelta (21 dic 2026): la edad de la instancia se toma en su primera petición

- **Qué se rompió:** al publicar el tren de comercio (294e19e), la tarea nueva `comercio_contactos` salió en rojo en `relojHorarias` y la publicación, sana, quedó marcada como fallida. A los quince minutos la pieza volvió sola a verde.
- **Causa real:** la edad de la instancia se medía contra `ARRANQUE_INSTANCIA = Date.now()` tomado al cargar el código. En los Workers la hora no corre fuera de una petición (al arrancar vale 0 o queda congelada), así que la edad salía enorme y la protección de «tarea nueva» nunca se aplicaba en producción. En las pruebas locales sí corre el reloj, por eso no se veía.
- **Qué se hizo:** `edadInstanciaMs()` en `apps/servidor/src/reloj.ts` toma la hora en la primera petición que atiende la instancia (el primer filtro de `app.ts` la marca). La prueba de `reloj.test.ts` fija la primera petición y mide la edad desde ahí.
- **Cómo comprobar:** con la hora de arranque en cero, la prueba falla («expected 1797469020000 to be 0»); con el arreglo pasa.
- **Qué NO tocar:** no volver a leer la hora en el ámbito global del módulo para nada que mida tiempo.
