## C-ZONA-IDIOMA · el idioma de la ciudad se cambia desde su tarjeta (26 dic 2026, Gerencia) — todos los países · servidor y panel

- **Fecha:** 26 dic 2026 · **País:** todos · **Pidió:** Gerencia, al abrir la zona real de Novi.
- **Qué pasaba:** la zona real de Novi quedó con idioma español y no había dónde cambiarlo. El servidor
  guardaba el idioma solo al escribir la ciudad entera; la tarjeta de Zonas no tenía casilla. Además, la
  lista de zonas del superadmin no devolvía el idioma, así que ni siquiera se veía.
- **Causa real:** el campo existía en la tabla y en la ruta que crea la ciudad, pero nunca llegó a la
  ruta que edita una zona ni a la pantalla.
- **Qué se hizo:** la lista de zonas del equipo trae `idioma`; la ruta que edita una zona acepta
  `idioma` (`es` o `en`) sin tocar nada más; la tarjeta de cada zona tiene la casilla «Idioma de la
  ciudad» y guarda al elegir. Si el servidor no guarda, se dice y la casilla vuelve a lo que hay.
- **Cómo comprobar:** `apps/servidor/src/zonaIdioma.test.ts` y `apps/panel/src/panel/ZonaIdioma.test.tsx`.
  Comprobadas en rojo: sin guardar el idioma en la ruta fallan dos pruebas del servidor; sin mandarlo
  desde la tarjeta falla la del panel.
- **Qué NO tocar:** cambiar el idioma no cambia nombre, moneda, hora ni si la ciudad está activa. Otro
  cambio de la tarjeta (activar, foto de la puerta) no cambia el idioma.
- **Ayuda interna «?» (26 dic 2026):** guía `city-language` (`apps/servidor/src/ayudaInterna/idiomaZona.ts`),
  con su «?» al lado de la casilla. Va fuera del `<label>`: dentro, el rótulo apuntaría al botón.
- **Segunda parte (26 dic 2026, Gerencia): el idioma nace del país y sirve de respaldo.**
  - **Qué se rompía:** la ciudad que creaba el equipo nacía en inglés, también en Venezuela, y la que se
    abría sola nacía en español, también en Estados Unidos. Y la pantalla prometía «En este idioma le
    escribimos a la gente de esta ciudad», pero casi nada lo leía: a quien no tenía idioma propio se le
    escribía en español fijo o en el idioma del panel de quien lo registraba.
  - **Causa real:** cada puerta ponía su propio valor fijo (`default('en')` en la ruta de zonas y en la
    tabla, `'es'` en `zonasAutomaticas.ts`) y cada mensaje su propio respaldo. No había una pieza.
  - **Qué se hizo:** `idiomaDeFabrica(pais)` decide con qué idioma nace una ciudad en las cuatro puertas
    (Zonas, Países y servicios, Comida y la que se abre sola); lo escrito a mano se respeta y volver a
    guardarla no se lo cambia. `idiomaDeCiudad(zona)` es el único respaldo para quien no tiene idioma
    propio. Las dos viven en `packages/compartido/src/zonaPorPais.ts`; la puerta del servidor es
    `apps/servidor/src/idiomaCiudad.ts`.
  - **Quién lo usa:** la invitación a llevar un equipo, la de un restaurante a su repartidor, el conductor
    que registra el equipo o el Gerente (su cuenta y su primer mensaje), la cuenta que se crea al activar
    una ciudad, la del Gerente de Operaciones y el código de soporte de un Fleet Partner sin cuenta.
  - **En un país de habla hispana la respuesta es siempre español**, aunque la fila diga inglés: las
    ciudades de Venezuela creadas antes quedaron en inglés y sus datos no se tocaron. No quitar esa regla
    sin corregir antes esas filas.
  - **Cómo comprobar:** `zonaIdioma.test.ts`, `idiomaCiudadRespaldo.test.ts`,
    `rutas/carroEstadosUnidos.test.ts`, `ayudaInterna/carroEeuu.test.ts` (lista de quién lo usa),
    `ZonaIdioma.test.tsx` y `zonaPorPais.test.ts`. Vistas en rojo antes del arreglo: nacimiento (cuatro
    pruebas) y respaldo (seis).
  - **No cubierto:** las ciudades de Estados Unidos que ya existían y dicen español siguen así hasta que
    alguien las cambie en su tarjeta. El mensaje a quien recibe un viaje o un envío pedido por otra persona
    usa el idioma de quien lo pide (regla propia), no el de la ciudad.
