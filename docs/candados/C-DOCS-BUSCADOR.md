## C-DOCS-BUSCADOR · El buscador de Docs encuentra con palabras normales (14 nov 2026) — todos los países

- **Qué es:** «pago movil» encuentra «Pago móvil», «taxi» encuentra Carro: el buscador de Docs compara sin acentos ni mayúsculas, por palabras sueltas y sin palabras de relleno («cómo», «de», «the»…), en título, resumen, preguntas y texto de cada guía.
- **Dónde:** `apps/panel/src/sitio/docs/buscar.ts` (`normalizar`, `palabrasDeBusqueda`, `coincide`), usado por `Docs.tsx` en cada tecla (filtrar es barato, sin memoria).
- **Candado:** `guiasSemana.test.ts`, bloque «C-DOCS-BUSCADOR» (taxi, carro, pago movil, mobile payment, recarga en los dos idiomas).
