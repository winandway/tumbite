## C-RETIRADA-SIN-BARRIDOS · quitar lo ya mudado no frena al resto del país (1 ene 2027) — Venezuela · servidor

- **Qué se rompió:** en el ensayo de Carabobo en la nube, al quitar de la central las filas ya mudadas, una cuenta de Mérida recibió errores a ratos durante casi dos minutos (20 de 627 intentos). En producción lo habría sentido todo el país.
- **Causa real:** por cada fila borrada, SQLite busca en las tablas hijas quién la nombra. Sin índice en esa columna recorre la tabla entera: unas 49 mil filas por cuenta y 35 mil por pedido en el ensayo, cientos de millones en total.
- **Qué se hizo:** antes de quitar, `ponerIndicesDeRetirada` crea los índices que faltan en las tablas con filas; al terminar los borra. Si se corta, «terminar» sigue y los borra al final; un índice que quede no cambia ningún dato.
- **Cómo comprobar (vista en ROJO sin crear los índices y sin borrarlos):** `retiradaSinBarridos.test.ts`; en la vista previa, `scripts/celdas/sonda-mudanza.mjs` durante `encender`.
- **Qué NO tocar:** ninguna mudanza se da por ensayada sin la sonda mirando a otro estado.
