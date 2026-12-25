## C-ANUNCIOS-TOPE-NACIONAL · el interruptor y la meta de los anuncios emergentes son del país, no de cada estado (24 dic 2026, Richard: arquitectura internacional) — Venezuela · servidor

- **Qué se rompió:** nada en producción (ningún estado atiende todavía desde su base). Con un estado en su propia base, el anuncio seguía vivo allí aunque el equipo lo apagara en Configuración, y la meta de alcance se contaba por estado: rompía C-ANUNCIOS-CON-TOPE.
- **Causa real:** `rutas/anunciosInternos.ts` leía y escribía `anuncios_estado` y `anuncios_alcance` en la base de la petición.
- **Qué se hizo:** esas rutas usan siempre la central (`baseCentral`).
- **Cómo comprobar (vista en ROJO antes del arreglo):** `apps/servidor/src/celdasFase2.test.ts`, bloque C-ANUNCIOS-TOPE-NACIONAL. Sin el arreglo: «expected 0 to be 1» (lo visto en Carabobo no contaba en la central).
- **Qué NO tocar:** estas dos tablas están en `QUEDAN_EN_LA_CENTRAL` (C-TODA-TABLA-CON-DESTINO): ninguna ruta las vuelve a leer de la base del estado.
