# Buscador de Docs que cubre todo el sitio público: investigación y decisión

**Fecha:** 12 dic 2026 · **Rama:** `claude/fase-buscador-docs-0ba512` · **Quién pidió:** Gerencia (a partir de búsquedas reales sin resultado útil)
**Países:** todos (el buscador es el mismo; el diccionario de equivalencias lleva su idioma).
**Ficha anterior (no se repite):** `2026-11-15-docs-buscador-y-lupa.md` (eligió MiniSearch, diccionario de equivalencias, pesos por campo). Esta ficha estudia por qué fallan «logo», «bran», «brand», «marca» y «kit de marca», y cómo ampliar el índice a todas las páginas públicas.

## 1. Referencia estudiada

- Algolia (motor) y Algolia DocSearch (el buscador de Docusaurus, React, Vite y miles más): ranking, errores de escritura, prefijo, sinónimos, jerarquía de títulos, búsquedas sin resultado.
- Pagefind (índice generado al publicar), Material para MkDocs (índice estático y búsqueda en un worker del navegador), Docusaurus (Algolia o complementos locales) y MiniSearch (nuestro motor).
- Por qué: son los buscadores de documentación más copiados, y tres de ellos corren sin servicio de pago, como exige la casa.

## 2. Evidencia y sus limitaciones

### 2.1 Ranking y tolerancia a errores (Algolia)

- [DOC] Los criterios de ranking de Algolia, en este orden: errores de escritura (menos es mejor), geografía, palabras (cuántas de la consulta coinciden), filtros, proximidad (palabras juntas), atributo (coincidir en el campo más importante), exactitud (palabra entera sin error) y personalizado (desempate). El orden importa: el primero que distingue a dos resultados decide. Fuente: https://www.algolia.com/doc/guides/managing-results/relevance-overview/in-depth/ranking-criteria/
- [DOC] Errores: una palabra de 4 letras o más admite un error; de 8 o más, dos (`minWordSizefor1Typo` = 4, `minWordSizefor2Typos` = 8). Un error en la primera letra cuenta como dos errores para ordenar, aunque para el umbral de tamaño cuente como uno: se asume que la gente casi nunca se equivoca en la primera letra. Fuente: https://www.algolia.com/doc/guides/managing-results/optimize-search-results/typo-tolerance/in-depth/configuring-typo-tolerance/
- [DOC] Prefijo: por defecto (`queryType: prefixLast`) solo la última palabra de la consulta se trata como comienzo de palabra; las anteriores deben coincidir completas. Existen `prefixAll` y `prefixNone`. Fuente: https://www.algolia.com/doc/guides/managing-results/optimize-search-results/override-search-engine-defaults/in-depth/prefix-searching/
- [DOC] Sinónimos: regulares (todos se encuentran entre sí), de un solo sentido, «corrección alternativa» (el sinónimo cuenta como si fuera un error de escritura, así lo exacto gana siempre) y marcadores. Consejos oficiales: no encadenan solos (A=B y B=C no da A=C: se ponen todos en una sola lista), las frases solo coinciden en el mismo orden, no se usan palabras ambiguas o muy comunes, y las búsquedas con pocos o cero resultados son la fuente de los sinónimos nuevos. Fuente: https://www.algolia.com/doc/guides/managing-results/optimize-search-results/adding-synonyms/

### 2.2 Jerarquía y fragmentos (DocSearch)

- [DOC] DocSearch parte cada página en registros con jerarquía `lvl0` (obligatorio, el nombre de la sección), `lvl1` (título de la página) y `lvl2` a `lvl6` (subtítulos), más `content` (el párrafo). Se ordena por «peso», que suma el nivel donde coincidió y la posición; un `pageRank` opcional sube páginas importantes. Se pueden agregar campos propios (idioma, versión) para filtrar. Fuente: https://docsearch.algolia.com/docs/record-extractor
- [NV] La documentación que alcancé a leer no describe el recorte de fragmentos ni la pantalla sin resultados de DocSearch; no se afirma nada de eso. (Lo que sí se observó en vivo de otro buscador está en 2.4.)

### 2.3 Motores locales, sin servicio

- [DOC] Material para MkDocs: el índice (`search_index.json`) se genera al publicar y se baja entero; la búsqueda corre en el navegador sobre la biblioteca Lunr; hay `search.boost` por página (se recomiendan valores bajos como 0,5 o 2), exclusión de páginas o bloques (`search.exclude`, `data-search-exclude`), resaltado de las palabras en la página de destino (`search.highlight`) y completado de la última palabra (`search.suggest`). Fuente: https://squidfunk.github.io/mkdocs-material/setup/setting-up-site-search/
- [DOC] Pagefind: el índice sale del HTML ya generado; el ranking tiene `termFrequency` (1,0), `pageLength` (0,75, baja las páginas muy cortas que rankean de más), `termSimilarity`, `termSaturation`, `diacriticSimilarity` y `metaWeights` con el título en 5,0 por defecto. Fuente: https://pagefind.app/docs/ranking/. [NV] Los pesos por encabezado y los extractos no se confirmaron en la página leída.
- [DOC] Docusaurus: la búsqueda oficial es Algolia DocSearch (gratis para documentación técnica elegible, rastrea cada semana); la local es de la comunidad y solo para índices pequeños. Fuente: https://docusaurus.io/docs/search
- [DOC] MiniSearch: opciones `prefix`, `fuzzy` (fracción de la longitud de la palabra, con tope `maxFuzzy`, 6 por defecto), `boost` por campo, `weights` (peso relativo de lo difuso y del prefijo frente a lo exacto, que vale 1), `combineWith` (`OR` por defecto, también `AND`), `filter`, `boostDocument` y puntaje BM25+. Fuentes: https://lucaong.github.io/minisearch/ y https://lucaong.github.io/minisearch/types/MiniSearch.SearchOptions.html

### 2.4 Observación en vivo con REA (como visitante)

- [REA] `capture_browser_scenario` (Chrome sin pantalla, sin cuenta, sin saltar nada) sobre la documentación pública de Material para MkDocs, página «Setting up site search». Escribí letra por letra «brandin» (comienzo de «branding»). Evidencia `ev_b808ba4d9f6d7a814b4e7c75aa291eaabe449b938a17c3e034be177d9697f36c`, escenario `bdf2bf50d362151a9da2eb5602626bb81f54fb7dfe7214e44c4b5ac186d8ea94`. Hallazgos:
  - La lista dice «3 matching documents» y muestra cada resultado con su título, un **fragmento de texto** con la palabra encontrada resaltada (4 marcas en la lista) y el nombre de la sección.
  - Una palabra a medio escribir («brandin») ya trae «branding»: prefijo en la última palabra.
- [REA] Misma página, escribí «zzqxk» (no existe). Evidencia `ev_44dc57bfa37fac0588f39abf72c8bee0c50e129fe0a5a527859c75448f30e147`, escenario `9c59941a3068a16080a0659ae3ed1291ae3ad44891dba909b0d944b80a874b05`. Estado sin resultados: el contador dice «No matching documents», sin marcas y sin lista; no ofrece sugerencias ni enlaces alternativos.
- [REA] Cómo llega el índice: la página pide `search/search_index.json` (tipo xhr) apenas carga y el código de búsqueda corre en un worker (`workers/search.*.min.js`); no hay llamada a ningún servicio por cada tecla. Evidencia de carga: `ev_cf9df67afbccccec01b7c57e4b7c68b0cd0611f782918e8d282750e832c219bd` (misma página, con la red capturada) y `ev_fc4fb3cbf003f90fe6ff38b1af5c37efdd168ba20cb600a6ba292acb2ff8df2e` (portada).
- [REA] Paquete de evidencia: `docs/investigaciones-rea/evidencia-rea-2026-12-12-docs-buscador.json.gz` (comprimido; 6 registros; sha256 `b06a7f4b12402632ee1a20d517893de945af44192be388050732e1f5b16bfaec`). Incluye también tres intentos fallidos al principio (el escenario hacía clic en un botón que solo existe en celular, y escribir con `fill` no dispara el buscador de Material): se conservan por honestidad, no sirven de evidencia.
- Límites de esta evidencia: Pagefind, Docusaurus y Algolia solo se estudiaron por documentación pública; no se probó su pantalla en vivo. REA no corrió sobre Algolia. No se capturó tráfico de terceros ni se usaron cuentas.

### 2.5 Por qué falla el nuestro (lectura de `apps/panel/src/sitio/docs/buscar.ts`)

- [INF] `fuzzy: 0,2` con `prefix: true` y palabras de 4 letras o más: «bran» tolera un error y además es prefijo, así que se parece a «gran», «bank», «brand»… y trae guías sin relación. Algolia exige que la coincidencia exacta gane siempre y trata el error como castigo de orden, no como equivalente.
- [INF] Con la regla «AND y, si no sale nada, OR» (`buscarGuias`), una consulta de varias palabras («kit de marca») cae a «cualquiera» y el ruido de una sola palabra común llena la lista. Algolia, en cambio, hace que lo parcial valga menos, pero ordena por cuántas palabras coinciden.
- [INF] «logo», «brand» y «marca» no están en el diccionario de equivalencias (revisado con `grep` en `sinonimos.ts`: sin coincidencias). El diccionario es justo lo que Algolia recomienda alimentar con las búsquedas sin resultado.
- [INF] El índice contiene solo las guías (`SeccionDocs[]`). Marca, calculadora y «Cómo funciona» no están, así que «kit de marca» no puede encontrar la página de marca por mucho que se afine el motor.

## 3. Diagrama técnico

```mermaid
flowchart LR
  A[Al publicar: páginas públicas + guías] --> B[Un solo índice por idioma<br/>título, subtítulos, resumen, texto, palabras clave]
  B --> C[(Archivo del índice estático)]
  D[Escribir en la lupa] --> E[Normalizar sin acentos<br/>quitar relleno]
  E --> F[Cada palabra: exacta > equivalente > prefijo > error]
  C --> F
  F --> G{¿Hay resultados?}
  G -- sí --> H[Lista: título, tipo de página,<br/>fragmento con palabra resaltada]
  G -- no --> I[Estado vacío: sugerir<br/>las páginas más usadas + registrar la búsqueda]
```

## 4. Comparación con lo nuestro

| Hallazgo                                                                          | Lo nuestro hoy                                                                              | Veredicto |
| --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | --------- |
| Coincidencia exacta siempre gana a lo difuso [DOC Algolia: error y exactitud]     | Exacto, prefijo y error comparten el mismo impulso por campo; el error no tiene peso propio | ❌        |
| Prefijo solo en la última palabra [DOC Algolia]                                   | `prefix: true` en todas las palabras                                                        | 🟡        |
| Error desde 4 letras (uno) y 8 (dos); la primera letra cuenta doble [DOC Algolia] | 0,2 del largo desde 4 letras, sin regla de primera letra, y mezclado con prefijo            | ❌        |
| Sinónimos regulares, sin cascada, frases en orden [DOC]                           | Diccionario existente (`sinonimos.ts`), buen diseño; falta marca, logo, brand               | 🟡        |
| Búsquedas sin resultado alimentan sinónimos y contenido [DOC]                     | No se registra nada (regla de no escribir en la base por mirar)                             | ❌        |
| Jerarquía página, sección, subtítulo [DOC DocSearch]                              | Una guía = un registro con campos                                                           | 🟡        |
| Fragmento con la palabra resaltada [REA, MkDocs]                                  | Resalta la palabra; el fragmento sale del resumen                                           | 🟡        |
| Índice estático bajado una vez, búsqueda local [REA, MkDocs]                      | Igual (índice armado en el navegador la primera vez)                                        | ✅        |
| Páginas cortas no deben ganar de más [DOC Pagefind `pageLength`]                  | BM25+ de MiniSearch ya normaliza por largo                                                  | ✅        |
| Cubrir todo el sitio, no solo guías                                               | Solo guías                                                                                  | ❌        |

## 5. Decisión de implementación

Se mantiene MiniSearch (MIT, sin servicio, sin nube nueva, sin IA por consulta). Se cambia **cómo se arma la consulta** y **qué entra al índice**. Reglas a aplicar:

1. **Un solo índice con tipo de página.** Cada registro lleva `tipo` (guía, marca, calculadora, cómo funciona…), `titulo`, `seccion`, `url`, `resumen`, `texto` y `palabras` (términos que la gente usa). Se arma al compilar el sitio a partir de las mismas fuentes que generan las páginas, no a mano, para que una página nueva no quede fuera. El resultado muestra el tipo de página.
2. **Tres capas con peso, de mayor a menor:** palabra exacta (peso 1), equivalente del diccionario (0,6), prefijo (0,4) y, por último, error de escritura (0,2). Lo exacto siempre gana a lo difuso (idea de «exactitud» y «error» de Algolia).
3. **Prefijo solo en la última palabra** de la consulta (como `prefixLast`); las anteriores van completas.
4. **Errores como Algolia:** ninguno por debajo de 4 letras, uno de 4 a 7, dos desde 8, y no se aceptan errores en la primera letra salvo que no haya otro resultado. El error nunca se combina con prefijo en la misma palabra de 4 letras («bran» no debe tolerar un error: solo prefijo).
5. **Varias palabras: ordenar por cuántas coinciden**, no saltar de «todas» a «cualquiera». Si hay resultados con todas las palabras, solo esos; si no, los de la mayoría, siempre con menos puntaje; una palabra de relleno nunca decide.
6. **Peso por tipo de campo:** título 5 (como `metaWeights.title` de Pagefind), subtítulos y `palabras` 3, resumen 2, texto 1. Una página «ancla» (marca, calculadora) puede llevar un empuje fijo bajo (2 como máximo, como `search.boost` de MkDocs).
7. **Diccionario de equivalencias ampliado, en una sola lista por idea y sin cascada:** marca ↔ logo ↔ brand ↔ branding ↔ identidad ↔ kit de marca ↔ brand kit ↔ logotipo ↔ isotipo. Las frases cuentan como una idea, en el mismo orden. No se agregan palabras ambiguas ni muy comunes.
8. **Fragmento con resaltado:** el resultado muestra el pedazo de texto donde coincidió (unas 140 letras alrededor de la primera coincidencia) con la palabra marcada, y el título del resultado lleva su sección.
9. **Sin resultados:** mensaje claro en el idioma de la persona, sin culparla, con enlaces a las páginas más buscadas (marca, calculadora, cómo funciona, primeras guías) y la sugerencia de otra palabra. La página sigue siendo útil aunque no encuentre nada.
10. **Registrar las búsquedas sin resultado sin escribir en la base:** solo dentro de la prueba candado: una lista de consultas reales de entrada («logo», «bran», «brand», «marca», «kit de marca») que debe devolver la página correcta en primer lugar. Así el diccionario crece con casos reales, sin servicio ni escrituras por mirar. Si Gerencia luego autoriza medir, se decide aparte.

Qué NO se toca: la lupa de capturas, los candados C-DOCS-BUSCADOR, C-DOCS-BUSCADOR-BILINGUE y C-SALDO-CONDUCTOR (el error en palabras de 8 letras o más en los equivalentes se queda como está). El diccionario sigue siendo una sola pieza. Nada de lo interno del panel de operaciones entra al índice público (C-DOCS-SIN-INTERNO): solo páginas públicas.
Descartado: Algolia DocSearch (servicio externo), Pagefind (hoy Docs es una aplicación de una página sin HTML por guía; se reevalúa si Docs pasa a páginas estáticas), más IA por consulta.

## 6. Pruebas de aceptación (en rojo primero)

1. «logo», «brand», «branding», «marca», «kit de marca», «brand kit»: la página de marca sale primera, en español y en inglés (rojo: hoy salen guías sin relación).
2. «bran» y «bra»: salen solo palabras que empiezan así; ningún resultado con palabras como «gran», «bank» o «carro» solo por parecerse.
3. «brnad» y «brnading» (error): encuentran marca; «xrand» (error en la primera letra) no devuelve nada si hay otros resultados.
4. «calculadora» y «calculator»: la página de la calculadora primero; «cómo funciona» y «how it works»: la página correspondiente.
5. Cada página pública (marca, calculadora, cómo funciona) y cada guía existente aparece al buscar su título exacto en primer lugar (prueba que recorre todas las páginas del índice).
6. Una prueba recorre las páginas públicas y falla si alguna no está en el índice (una página nueva no puede quedar fuera) y si alguna del panel de operaciones entra (C-DOCS-SIN-INTERNO).
7. «zzqxk»: estado sin resultados con enlaces sugeridos y sin error en consola.
8. Las pruebas existentes de `guiasSemana.test.ts` y `Docs.test.tsx` siguen en verde (billetera/wallet, tracking, pago móvil).
9. Medida: cada búsqueda sigue por debajo de 5 ms con el índice ampliado; el peso del índice no sube de unos 100 KB comprimidos.
10. Recorrido en navegador real: celular de 375 y computadora, español e inglés, con captura del resultado y del estado sin resultados. Guía pública de «Buscar en Docs» al día en español e inglés, con capturas de cada idioma (en inglés, ejemplos de Estados Unidos).
