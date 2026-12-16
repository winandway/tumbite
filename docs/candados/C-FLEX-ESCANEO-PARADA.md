## C-FLEX-ESCANEO-PARADA y C-FLEX-PARADA-ACTUAL (31 oct 2026, como Amazon Flex) — todos los países

- **Escaneo en la parada:** «X de Y paquetes escaneados»; no se puede deslizar para entregar sin escanear (o escribir) cada paquete de la parada; uno de otra parada se rechaza con «Ese paquete no es de esta parada». Lógica en `paqueteDeEscaneo` / `faltanPorEscanear` (`packages/compartido/src/flex.ts`). El escaneo vive en el celular (no se manda al servidor): el servidor sigue validando paquetes y parada al entregar.
- **Parada actual:** botón fijo abajo en la ruta en curso, fuera de lo que se desplaza (`ponerPie` → `pieFlex` en `Inicio.tsx`).
- **Prueba:** `flexEscaneoParada.test.ts` y `flexMiRutaRepaso.test.ts` (comprobadas en rojo). Captura: `docs/capturas/flex-escaneo-parada-es.png`.
