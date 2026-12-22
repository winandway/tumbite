## C-NOTAS-APPLE-SIN-CLAVES · ninguna clave escrita en las notas para el revisor de Apple (22 dic 2026, auditor de tiendas, por orden de Gerencia) — todos los países · guion de notas de Apple de Divoox, Driver y Merchant

- **Qué se rompió:** el auditor encontró que las notas de la 1.0 de Merchant en App Store Connect tenían escrita en el texto libre la clave de la cuenta de revisión (reglas 2.3.1(a) y 5.6.2: notas veraces y al día, y una clave no va en texto libre).
- **Causa real:** `scripts/tiendas/notas-revision-apple.mjs` armaba cada cuenta como «correo / clave» y la pegaba en el texto de las tres apps. Nunca usaba los campos de acceso que Apple tiene para eso.
- **Qué se hizo:**
  - Piezas puras en `scripts/tiendas/notasApple.mjs`: `leerCuentasRevision` (rol → correo y clave) y `clavesEnTexto`.
  - El texto lleva solo el correo, con «password in Sign-In Information».
  - La clave de la cuenta principal de cada app va en `demoAccountName` y `demoAccountPassword`, con `demoAccountRequired`.
  - La segunda cuenta de Driver dice que su clave va por el hilo de App Review.
  - Antes de medir o escribir, el guion se niega si alguna nota contiene cualquier clave de `revisores-tiendas`.
  - El borrador nuevo de las notas de Merchant está en el dictamen de Gerencia del 22 dic (`~/Gerencia/auditorias-tiendas/2026-12-22-merchant-play-y-apple.md`, sección 5).
- **Cómo comprobar (vista en ROJO antes del arreglo):**
  - `scripts/tiendas/notasAppleSinClaves.test.mjs`: antes fallaba porque no existían las piezas ni el freno.
  - `node scripts/tiendas/notas-revision-apple.mjs <app> --medir`: no tiene que dar ningún error de clave.
- **Qué NO tocar:**
  - Nunca volver a interpolar la clave en el texto.
  - Las notas que ya están en App Store Connect cambian solo al correr de nuevo el guion de esa app, con el APTO del auditor. Hoy las de Merchant siguen con la clave hasta ese envío.
  - Las notas de Driver ya pasaban el tope de 4000 caracteres ANTES de este cambio (4269; ahora 4302). El guion se niega a escribirlas hasta que se acorten. Eso queda para el envío de Driver.
