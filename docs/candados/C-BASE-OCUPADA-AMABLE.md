## C-BASE-OCUPADA-AMABLE · la base con mucho movimiento se dice con amabilidad y en gris (17 dic 2026; Gerencia: un conductor de Valencia vio en rojo «La base está ocupada, reintentando.» durante una ráfaga de 213 errores «overloaded») — todos los países · servidor, Divoox Driver y paquete compartido

- **Qué se rompió:** durante una ráfaga de saturación, Driver mostró en rojo, bajo «Moto con pasajero», el texto técnico del 503 `base_ocupada` («La base está ocupada, reintentando.»). Nos hacía ver mal ante el conductor.
- **Causa real:** el texto sale del servidor (`MENSAJE_BASE_OCUPADA`, `apps/servidor/src/baseOcupada.ts`, respondido en `app.ts`) y Driver lo pintaba en rojo como cualquier error (`PerfilAcordeon.tsx`). Una lectura que se repite bien nunca llega a la pantalla (`api.ts` la repite una vez).
- **Qué se hizo:**
  - Texto nuevo: «Estamos con mucho movimiento. Reintentando…» y en inglés «We’re very busy right now. Retrying…» (`mensajesEn.ts`). Sin la palabra «base» ni nada técnico.
  - `ErrorApi.baseOcupada` y `esErrorBaseOcupada(e)` (`packages/compartido/src/api.ts`): reconocen el 503 `base_ocupada`.
  - `PerfilAcordeon.tsx` (Driver): ese aviso se pinta en gris (`textoSuave`) y sin rol de alerta; los demás errores siguen en rojo.
- **Cómo comprobar:** servidor `npx vitest run src/baseOcupada.test.ts` (el texto y su inglés) y compartido `npx vitest run src/baseOcupadaAmable.test.ts`. Sin el cambio, fallan dos pruebas del servidor y las dos del compartido.
- **Qué NO tocar:** no volver a un texto con «base», «servidor» o «error»; no pintar este aviso en rojo; no mostrarlo si el reintento salió bien (ya no llega a la pantalla). No toca el reintento ni los candados de C-BASE-OCUPADA.
- **Pendiente (otras pantallas):** otras pantallas de las apps y del panel pintan `error.message` en rojo con su propio estado; al tocarlas se usa `esErrorBaseOcupada(e)` para pintarlo en gris. Las apps reciben el cambio de Driver en su próxima compilación; el texto nuevo lo reciben todas al publicar el servidor.
