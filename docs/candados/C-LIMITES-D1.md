## C-LIMITES-D1 · la base de pruebas tiene los topes de D1 medidos en producción, y ninguna búsqueda arma un patrón LIKE de más de 50 bytes (16 dic 2026, Gerencia, fase cero F0-6) — todos los países · servidor

- **Qué se rompió:** al buscar dónde más vivía el fallo de C-LIMITE-PROFUNDIDAD salieron los demás topes de Cloudflare D1 que SQLite no tiene. El del LIKE rompía cosas de verdad:
  - Unas veinte búsquedas armaban su patrón LIKE con lo que escribió la persona («`%${q}%`»). Con un texto de más de 48 letras (menos con acentos: la «ñ» pesa dos bytes) respondían 500 en cuanto había una fila que revisar.
  - Del cliente: buscar entre tiendas y los productos de una tienda. De la tienda: su catálogo. De las empresas de Flex: envíos, paquetes y exportar.
  - Del equipo: la bandeja de verificaciones, los productos de un negocio, el buscador de arriba con «tel:», mediciones, accesos, vehículos, auditoría, restaurantes, repartidores, clientes y cuentas para un Gerente.
  - La alerta de saldo promocional repetido del Gerente armaba siempre un patrón de 75 bytes. Con la alerta ya escrita, la quinta entrega a la misma persona en siete días respondía 500 con el saldo ya entregado, y cada reintento del Gerente volvía a entregar. En producción todavía no había ninguna entrega.
- **Causa real:** la base de pruebas (`node:sqlite`) traía los topes de fábrica de SQLite, mucho más altos que los de D1: patrones de 50 000 bytes, 500 partes por unión, 2000 columnas, 1000 argumentos y sentencias de mil millones de bytes. La documentación de D1 dice 32 argumentos por función, pero lo medido es 127. Además, el tope del patrón se revisa recién al comparar la primera fila: con listas vacías no hay error, y por eso tampoco salía en las pruebas.
- **Qué se hizo:**
  - `apps/servidor/src/limitesD1.ts`: `LIMITES_D1` con los topes medidos en producción el 16 dic 2026, solo con lecturas de constantes, sin tocar tablas. Justo en el tope pasa y uno más falla:
    - 100 niveles por expresión;
    - 5 partes por unión;
    - 100 columnas por resultado;
    - 127 argumentos por función;
    - patrones LIKE de 50 bytes;
    - sentencias de 100 000 bytes.
  - En el mismo archivo están `patronLike` y `textoParaLike`. Arman el patrón con lo que escribió alguien y nunca pasan de 50 bytes. Recortan por letras enteras, sin separar un escape, y para «termina» se quedan con el final. Un texto recortado encuentra lo mismo o un poco más, nunca un error.
  - `apps/servidor/src/pruebas/d1.ts`: la base de TODAS las pruebas del servidor tiene esos topes (antes solo tenía el de la profundidad).
  - Cada búsqueda arma su patrón con esas piezas y conserva su escape de antes. La alerta del saldo promocional (`promoGerente.ts`) ya no usa un patrón: busca el Gerente al comienzo y a la persona dentro del detalle, con `instr`.
  - `apps/servidor/src/pruebas/lecturas.ts`: la semilla de horarios unía siete días en una unión de siete partes. Ahora los saca de una lista.
  - `apps/servidor/src/limitesD1Codigo.test.ts`: este candado lee el servidor. Todo patrón armado con texto («`%${…}`», «`…${…}%`», «'%' || ?», «? || '%'») tiene que salir de `patronLike` o `textoParaLike`, o estar en `REVISADOS` con su medida (los últimos siete dígitos, un código fijo…).
- **Cómo comprobar (vista en ROJO antes del arreglo):**
  - `npx vitest run src/limitesD1.test.ts src/busquedasLargas.test.ts src/limitesD1Codigo.test.ts src/promoGerente.test.ts src/lecturasCatalogo.test.ts`, desde `apps/servidor`.
  - Sin los topes en `pruebas/d1.ts`, fallan las seis pruebas de topes de `limitesD1.test.ts`: la base acepta lo que D1 rechaza.
  - Con los topes y el código de antes, `busquedasLargas.test.ts` da 17 búsquedas con 500 por «LIKE or GLOB pattern too complex».
  - En `promoGerente.test.ts`, en «más de 3 entregas…», la quinta entrega respondía 500.
  - Sobre el código de antes, `limitesD1Codigo.test.ts` encuentra 26 líneas sin medida.
  - La semilla vieja de `lecturasCatalogo.test.ts` falla con «too many terms in compound SELECT».
- **Qué NO tocar:**
  - No subir ni quitar los topes de `pruebas/d1.ts`: son los de producción. Si D1 los cambia, se vuelven a medir con lecturas de constantes y se cambian en `LIMITES_D1`.
  - Todo patrón LIKE armado con texto sale de `patronLike` o `textoParaLike`. Una unión de más de cinco partes va en bloques de cinco (como `esquema.ts`) o con `json_each`.
  - Si una prueba se pone en rojo con «LIKE or GLOB pattern too complex», «too many terms in compound SELECT», «too many columns in result set», «too many arguments» o «statement too long», se arregla la consulta, no la prueba.

### Etiqueta de aumento en las sugerencias · 22 dic 2026

La prueba limitesD1Codigo.test.ts detectó como patrón de búsqueda la etiqueta de porcentaje de lugaresPropios.ts. El valor se muestra en el texto secundario y nunca llega a una consulta. En REVISADOS se admite únicamente esa línea exacta en ese archivo. Conservar la verificación del resto de las líneas, incluidas las adyacentes.
