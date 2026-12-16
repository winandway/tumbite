## C-TOPE-VUELTA-8000 · la corrida continua de pruebas cabe en su tope y no frena las publicaciones (2 dic 2026) — todos los países

- **Qué pasó.** La corrida de pruebas continuas de las 4:25 UTC escribió 6 024 filas con las pruebas nuevas; el tope por corrida era 6 000. La pieza `pruebasContinuas` de la salud del sitio de pruebas quedó en error todo el día (503) y el semáforo de `publicar` frenó TODAS las publicaciones. Las piezas de pánico y de aprobados no elegibles también estaban en rojo (cuentas de ejemplo sin marca de prueba), pero son de operación: avisan sin dar 503. Esas cuentas se marcaron de prueba en el sitio de pruebas, por orden de Gerencia.
- **Qué se hizo.** `TOPE_VUELTA_PRUEBAS` sube a 8 000 por corrida; el tope del día (600 000) no cambia.
- **Candado.** `vueltaPruebas.test.ts`, «C-TOPE-VUELTA-8000» (rojo comprobado con el tope viejo).
- **Qué NO tocar.** Si una corrida vuelve a pasar el tope, primero ver qué prueba nueva escribe de más antes de subirlo otra vez.
