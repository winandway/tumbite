# Cómo se restaura un respaldo de la base (29 oct 2026) — todos los países

Este documento explica, paso a paso, cómo se recupera la base de Divoox desde una copia de
seguridad. Está escrito para que otra persona del equipo, u otra IA sin memoria, lo pueda hacer.

## 1. Qué se respalda y dónde queda

- **Cuándo (C-COPIA-A-SU-HORA, 16 dic 2026):** una vez al día, a las 08:00 UTC en punto. La empieza
  el reloj de cada minuto (la tarea de fondo `copia_base`) y avanza por partes, unos segundos cada
  minuto, hasta terminar. El reloj de GitHub (`.github/workflows/reloj.yml`) sigue llamando a
  `POST /datos/respaldo?siHaceFalta=1` en cada vuelta, de respaldo: sigue la copia que va en curso o
  la hace si desde las 08:00 UTC todavía no hay una completa. El interruptor está en Configuración →
  «Copia de la base»: apagado, queda solo GitHub, como antes.
- **Qué:** todas las tablas, cada una en un archivo JSON. Las sesiones no se copian, a propósito:
  al restaurar, todo el mundo tiene que volver a entrar.
- **Dónde:** en el almacén de archivos del mismo sitio, en `respaldos/AAAA-MM-DD/<tabla>.json`. Una
  tabla grande va en partes: `<tabla>.json`, `<tabla>.p2.json`, `<tabla>.p3.json`… Cada carpeta lleva
  su marca `_copia.json`: `en_curso` mientras se copia y `completa` (con su hora de inicio y de fin
  y cuántos archivos dejó) al terminar. **Solo se restaura una carpeta con la marca `completa` y
  todos sus archivos**; una carpeta vieja sin marca es de antes de este cambio. Se guardan los
  últimos 30 días.
- **Una copia buena nunca se borra antes de tener otra.** Si el día ya tiene su copia completa, una
  copia nueva (a pedido, o la del reloj cuando la de la madrugada la hizo GitHub) va a su propia
  carpeta con la hora UTC en que empezó: `respaldos/AAAA-MM-DD-HHMMSS/`. Para restaurar se usa ese
  nombre entero en lugar del día.
- **No es una foto de un solo instante.** «Completa» quiere decir que están todas las tablas; entre
  la primera y la última pasan unos minutos, así que puede traer un hijo sin su padre. La vuelta lo
  cuenta en `llavesRotas` (sección 3).
- **Cómo se vigila:** la pieza `respaldo` de `/datos/salud` dice `ok` si la última copia completa
  terminó hace menos de 25 horas y `error` si es más vieja (rojo y aviso al equipo, sin tumbar el
  sitio). `atrasado` es solo un almacén que nunca tuvo una copia. Mira el almacén de verdad, no una
  variable (candado C-RESPALDO-REAL).
- **Cuánto tarda:** copiar de una vez, entre 30 y 34 segundos, y restaurar, entre 36 y 44, con unas
  150.000 filas (medido en una vista previa, sección 3).
- **Bases por estado (C-BASE-POR-PAIS, C-COPIA-A-SU-HORA):** cada estado encendido tiene su propia
  copia diaria, con las mismas reglas de arriba, en `respaldos-celdas/<celda>/respaldos/<carpeta>/`
  (la central sigue en `respaldos/`); la carpeta la decide solo `almacenDeCopias`. `/datos/salud` →
  `celdas` dice la última copia completa de cada uno. Antes de mudar un estado, el guion de la
  mudanza vuelca las dos bases en `respaldos-mudanza/<celda>-<hora>/central/` y `…/celda/`. Para
  devolver un estado a la central no se restaura una copia: se usa la vuelta atrás del guion
  (`node scripts/celdas/mudar-estado.mjs <sitio> <celda> vuelta`), que trae también lo que pasó en
  el estado después de mudarlo.

## 2. La prueba automática (en cada corrida, sin tocar nada real)

`apps/servidor/src/restauracionAislada.test.ts` hace esto en cada `npm run verify` y en la nube:

1. Toma la base del recorrido completo de la app, con pedidos, libro de dinero y cobro en mano.
2. La respalda con la misma función de producción (`respaldarBase`).
3. La restaura con `restaurarDesdeRespaldo` en una base nueva y vacía.
4. Comprueba que las filas son las mismas, tabla por tabla (menos `sesiones`), que no hay llaves
   rotas (`PRAGMA foreign_key_check` vacío), que los saldos del libro coinciden por cuenta, bolsillo
   y moneda, que la salud está en verde, que la lista de restaurantes responde y que una cuenta real
   entra y ve sus pedidos.

Si esa prueba se pone en rojo, nada se publica (compuerta del pre-push y de la nube).

`apps/servidor/src/respaldoRestaurar.test.ts` prueba además el camino corto: respaldar, dañar y
restaurar.

## 3. Restaurar en el sitio de pruebas

Solo existe en el sitio de pruebas. Tiene doble cerrojo: el host tiene que ser el de pruebas, y
la llamada tiene que traer el secreto del reloj.

**Antes:** esto borra todo lo creado en pruebas después de esa copia y cierra todas las sesiones
de pruebas. Necesita el visto bueno de Richard (fila 4.1 de
`docs/SOLICITUD-AUTORIZACIONES-2026-10-20.md`).

1. Mirar qué días hay: el canario `https://staging.tumbite.com/datos/salud` dice el último.
2. Lanzar la restauración desde GitHub o la terminal, con el secreto `RELOJ_SECRETO`, que está en
   los secretos del repositorio:
   `POST https://staging.tumbite.com/datos/respaldo/restaurar?dia=AAAA-MM-DD&desdeCero=1` con la
   cabecera `x-reloj-secreto`.
   (o `dia=AAAA-MM-DD-HHMMSS`, si la copia elegida está en una carpeta con hora).
   **Va por pasos (C-VUELTA-POR-PARTES):** cada llamada carga un trozo acotado y responde
   `{ ok: true, enCurso: true, hechos, de }` mientras falte. Se vuelve a llamar (sin `desdeCero`)
   hasta que responda `terminada`, de a una llamada por vez (si van dos a la vez, una responde 409 y
   no carga nada). El guion `scripts/estable/ensayo-recuperacion.mjs` ya lo hace solo.
   Antes de vaciar, revisa que la copia tenga todos sus archivos (si falta uno, 409 y no toca nada) y
   que no haya un copiador en su turno (409: se espera unos minutos). Vacía TODAS las tablas, también
   las sesiones (todos vuelven a entrar) y las que nacieron después de la copia. Mientras dura, la
   base está a medio cargar y sin disparadores, y ninguna copia corre (la marca
   `config.respaldo_vuelta` lo impide hasta el final; no vence sola). Si una llamada falla a mitad,
   se arregla la causa y se vuelve a pedir con `desdeCero=1`: vacía otra vez y no pierde los
   disparadores. Un día sin copia responde 404.
3. La última respuesta dice cuántas tablas y filas volvieron y cuántas llaves quedaron rotas:
   `{ ok: true, terminada: true, tablas, filas, llavesRotas }`. `llavesRotas` mayor que cero quiere
   decir que la copia (hecha por partes) trajo filas de un hijo sin su padre: se revisan con
   `PRAGMA foreign_key_check` antes de dar la base por buena.
4. Comprobar: `/datos/salud` en verde, `/datos/version` responde, entrar con una cuenta demo
   (`docs/CUENTAS-DE-PRUEBA.md`) y ver sus pedidos. Correr `npm run recorrido` contra pruebas.

**Cuánto tarda (medido el 16 dic 2026, fase cero F0-9, C-VUELTA-POR-PARTES).** Con
`scripts/estable/ensayo-recuperacion.mjs <rama> --relleno 150000` en una vista previa propia (498
tablas y unas 150.000 filas, casi todas inventadas por el ensayo; ningún dato real), dos ensayos
seguidos, los dos en verde:

- Copiar de una vez (`POST /datos/respaldo`): entre 32 y 34 segundos.
- Restaurar (la vuelta por pasos): entre 38 y 44 segundos, en 5 llamadas, cero llaves rotas.
- Del daño a la conciliación comprobada número por número: entre 73 y 80 segundos, cero
  diferencias.
- El segundo ensayo copió enseguida después de la vuelta del primero: la vuelta suelta el turno de
  copia que viaja dentro de la copia.

**Otra vez, después de los arreglos de la revisión (16 dic 2026, tarde).** En una vista previa nueva,
con la vuelta que lleva su marca en la base y su aserto en cada lote, tres ensayos seguidos con unas
150.000 filas inventadas:

- Copiar: entre 30 y 33 segundos.
- Restaurar: entre 36 y 38 segundos, en 5 llamadas, cero llaves rotas.
- Del daño a la conciliación: entre 71 y 74 segundos.
- El segundo y el tercero, en verde y con cero diferencias, copiaron en su propia carpeta con la hora
  (la del día ya tenía su copia completa) y el ensayo restauró esa carpeta. El primero marcó una sola
  diferencia, la fila de `config` con el estado de la propia copia, que nace durante el ensayo: la
  huella ya no la cuenta (C-ENSAYO-RECUPERACION).

El tiempo crece con las filas: si la base crece mucho, se vuelve a medir con `--relleno <filas>`. En
producción la vuelta es a mano (sección 4) y a esto se suma bajar los archivos y subirlos por la API
de YaDominios: ese tramo no está medido.

## 4. Producción: a mano, con el equipo delante

En producción **no hay botón ni ruta de restaurar, por diseño**: una restauración equivocada
borraría pedidos y dinero reales. Si alguna vez hiciera falta:

1. Parar las publicaciones: avisar al equipo y no hacer `git push` a `main`.
2. Hacer una copia nueva de cómo está la base ahora, aunque esté dañada. Se lanza desde GitHub
   Actions → «reloj» → «Run workflow» con «respaldo» marcado. Así se puede volver atrás. Si el día
   ya tenía su copia, la nueva va a su propia carpeta con la hora: la buena del día no se toca.
   Después, **apagar la copia del reloj** (Configuración → «Copia de la base») hasta terminar: la
   restauración a mano no deja la marca de la vuelta, y una copia en medio copiaría la base a medio
   cargar. Se vuelve a encender en el paso 6.
3. Bajar del almacén los JSON del día elegido, con la API de YaDominios Cloud y el token del sitio.
   Solo un día cuya marca `_copia.json` diga `completa`; una tabla en partes se junta en orden
   (`<tabla>.json`, `.p2`, `.p3`…), como hace `restaurarDesdeRespaldo`.
4. Ensayar primero en el sitio de pruebas, con el paso 3 de arriba y esos mismos archivos.
5. Con el ensayo en verde, cargar las tablas en producción por la API de consultas de YaDominios
   (`POST https://yapanel.yadominios.com/api/hosting/db/query`), con el mismo método de
   `apps/servidor/src/vueltaCopia.ts` (C-VUELTA-POR-PARTES): primero contar los archivos contra la
   marca, quitar los disparadores (guardando su SQL) y vaciar todas las tablas, también `sesiones`;
   después, lote por lote, cada llamada con
   `PRAGMA defer_foreign_keys = ON`, los INSERT de varias filas y `PRAGMA defer_foreign_keys = OFF`
   (la API corre varias sentencias en una sola transacción); al final, volver a crear los
   disparadores y contar las llaves rotas con `SELECT COUNT(*) FROM pragma_foreign_key_check`.
   Nunca todo en una sola llamada: con volumen no cabe.
6. Comprobar: `/datos/salud`, la conciliación del día, `scripts/produccion/verificar-publicacion.mjs`
   y una compra de prueba en pruebas, nunca en producción. Con todo en verde, volver a encender la
   copia del reloj.
7. Anotar qué pasó, qué día se restauró y por qué en un candado nuevo
   (`node scripts/devex/candados.mjs nuevo C-NOMBRE`): `CANDADOS.md` es un índice generado.

## 5. Qué no tocar

- El cerrojo de host de pruebas de `POST /datos/respaldo/restaurar` (`apps/servidor/src/respaldo.ts`).
- `NO_SE_RESPALDAN` (hoy solo `sesiones`): copiar sesiones dejaría entrar con pases viejos.
- La prueba `restauracionAislada.test.ts`: es la garantía de que las copias sirven.
