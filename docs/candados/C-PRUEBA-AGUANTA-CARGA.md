## C-PRUEBA-AGUANTA-CARGA — las pruebas pasan igual con la Mac cargada (6 dic 2026, Gerencia) — todos los países

**Qué pasaba.** La compuerta local corre mientras otras sesiones compilan y prueban. Con la máquina cargada, algunas pruebas pasaban de los cinco segundos o salían rojas al azar, y frenaban guardados ajenos.

**Causa real.** No era el producto. Tres pruebas del servidor armaban dos o tres mundos completos (base nueva, cuentas, restaurante, pedido) dentro de UNA sola prueba: con la Mac libre cabían en cinco segundos; cargada, no.

- `apps/servidor/src/rutas/tiendasVitrina.test.ts` — «solo con TIENDAS_LOCAL…» (tres mundos).
- `apps/servidor/src/internacional.test.ts` — «cancelación ANTES / DESPUÉS de comprar…» (tres mundos).
- `apps/servidor/src/autorizacionVencida.test.ts` — «B1: … correo en su idioma» (dos mundos en un bucle).

**Qué se hizo.** Un mundo por prueba (`it.each` o pruebas separadas), con los mismos controles. PROHIBIDO subir esperas o tiempos límite.

**Cómo se comprueba.** `node scripts/verify/con-carga.mjs --veces 20 --procesos 8 -- <archivos> --maxWorkers=5`: carga la CPU con prioridad baja (y memoria si se pide, sin dejar menos de cuatro gigas libres) y exige veinte corridas verdes, sin «Unhandled». Su prueba: `scripts/verify/conCarga.test.mjs` (la carga se apaga sola si el guion muere).

**Qué NO tocar.** No volver a juntar varios mundos completos en una sola prueba. No arreglar una prueba lenta subiendo el tiempo límite: se parte o se quita la preparación de más.
