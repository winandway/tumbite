## C-INGLES-NOMBRES-PROPIOS · un nombre propio con «Las» o «La» no deja la web sin compilar (9 dic 2026) — todos los países · web

- **Qué se rompió:** en producción hay una zona de Maracay llamada «Las Mercedes (La Victoria)». La compilación de la web lee las tarifas de producción, y la página de precios en inglés traía ese nombre. El candado C-INGLES-PRINCIPAL contó «Las» y «La» como español y paró la compilación: la siguiente publicación de main iba a fallar. Lo avisó la sesión del mapa en vivo y se confirmó compilando.
- **Causa real:** la regla contaba los artículos sin distinguir mayúsculas, así que un nombre propio contaba como frase en español.
- **Qué se hizo:** la regla vive aparte, en `apps/panel/scripts/espanolEnIngles.mjs`. Los artículos solo cuentan en minúscula; las demás palabras cuentan igual que antes.
- **Cómo se comprueba (vista en ROJO antes):** `npx vitest run apps/panel/src/sitio/inglesNombresPropios.test.ts`, y `npm run build` dentro de `apps/panel` (718 páginas).
- **Qué NO tocar:** no volver a contar los artículos en mayúscula. La regla no reconoce palabras que terminan en acento («aquí», «está»): es un límite que ya existía y queda anotado.
