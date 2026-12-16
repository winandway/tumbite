## C-FLEX-OPTIMIZAR-TIEMPO (29 oct 2026) — pruebas

- **Qué pasó:** la prueba «150 paradas en menos de un segundo» falló en GitHub (1,28 s) con todas las pruebas corriendo a la vez; en esta computadora tarda unos 0,3 s. No fue un cambio del optimizador.
- **Arreglo:** en GitHub (`CI`) el tope es 2,5 s; en la computadora sigue en 1 s, así una lentitud real del optimizador se sigue viendo aquí.
