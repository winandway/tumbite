## C-SIN-MARCA-COMPETENCIA · Nada nuestro nombra la marca de motos de la competencia (22 nov 2026, Richard vía Gerencia) — todos los países

- **Qué:** la marca de motos de los dueños de la competencia y sus modelos no salen en ejemplos, datos de prueba, textos de relleno, guiones de capturas, banners, Docs ni guías. Los ejemplos usan «Motos Divoox» modelo «M150».
- **Lo que NO se toca:** el dato real de un conductor. El formulario de vehículo no tiene lista cerrada de marcas; quien tenga una moto de esa marca la registra con su marca verdadera, y los datos reales de producción no se cambian.
- **Candado:** `apps/panel/src/sitio/docs/sinMarcaCompetencia.test.ts` revisa todo el texto del repositorio público y las guías de Docs (visto en ROJO volviendo a poner la marca en `pruebas/motoVe.ts`). Los nombres internos de bloques de trabajo con número (como «BRF-1» o «BRF-4b») no cuentan.
- **Las imágenes no las ve la prueba:** se revisaron leyendo el texto de las 2902 imágenes del repositorio con el lector de la Mac. Las capturas que la mostraban se rehacen con los guiones ya corregidos.
- **Sitio de pruebas:** el 22 nov se cambiaron 49 motos de cuentas de prueba (`@prueba.invalid` y las demo `@ejemplo.com`) por la API de la base del sitio de pruebas. Producción no se tocó.
