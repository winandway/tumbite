## C-PAQUETE-LIVIANO · lo público del sitio deja siempre 5 MB libres y las capturas del recorrido viven en el almacén (22 dic 2026, orden de Gerencia) — todos los países · web, Docs, guiones de capturas

- **Qué se rompió:** al juntar Flex China, lo público del sitio (`apps/panel/public`) llegó a 50,02 MB, con un tope de 50 (C-PAQUETE-DIETA). Se salvó a la carrera comprimiendo una letra, y quedó en 49,96. Main ya estaba en 49,90: cualquier rama con capturas nuevas lo iba a romper.
- **Causa real:** el almacén existía desde el 14 dic (C-CAPTURAS-ALMACEN), pero solo para 125 capturas sueltas. Cada guía nueva seguía dejando sus capturas en el paquete. Las del recorrido eran el bulto mayor: 821 capturas y 25 MB, porque `scripts/recorrido/a-docs.mjs` las escribía en `apps/panel/public/docs/`.
- **Qué se hizo:**
  - **Se movieron 815 capturas del recorrido (22,9 MB) a `docs/capturas-almacen/`.** Lo público bajó de 49,90 a unos 27 MB: quedan 23 MB libres. Las guías no cambian, porque el servidor sirve cada captura en su dirección de siempre, `/docs/<nombre>.webp`.
  - **Se quedan en el paquete solo las seis que usa la web fuera de Docs:** la portada, «Cómo funciona» y Flex. El candado visual corre con un almacén vacío y tiene que verlas.
  - **Una sola pieza decide qué va dónde:** `scripts/docs/capturasPaquete.mjs` (`vaAlAlmacen`, `capturasDeLaWeb`). La usan `a-docs.mjs` y el candado. Al rehacer el recorrido, `a-docs.mjs` ya escribe en el almacén, quita la copia vieja del paquete y avisa que hay que subirlas.
  - **La lupa también cubre el almacén:** `scripts/docs/capturas-grandes.mjs` mide y arma la versión grande de las capturas de las dos carpetas.
  - **Las pruebas de Docs miran el paquete y el almacén:** usan `capturaExiste(src)` de `apps/panel/src/sitio/docs/capturasAlmacenPruebas.ts`. Antes había 28 copias de `existsSync(join(PUBLICO, …))`.
  - **Se subieron al almacén de los dos sitios** antes del tren, con `node scripts/docs/subir-capturas-almacen.mjs`. Mientras una captura siga en el paquete, la plataforma sirve esa primero, así que subir antes no cambia nada de lo que se ve.
- **Cómo comprobar (vista en ROJO antes del arreglo):** el bloque «C-PAQUETE-LIVIANO» de `apps/panel/src/paqueteDieta.test.ts`.
  - Con las capturas devueltas al paquete fallan tres: menos de 5 MB libres, recorrido dentro del paquete y la misma captura dos veces.
  - Con la letra Poppins 900 en `.woff` de 68 KB falla la de las letras.
  - En vivo, `curl -I` a una captura del recorrido en divoox.com y en staging.tumbite.com responde 200 con `image/webp`.
- **Qué NO tocar:**
  - No subir el tope de 50 MB ni el margen de 5: se adelgaza o se manda al almacén.
  - No volver a escribir capturas del recorrido en `apps/panel/public/docs/`.
  - Cada captura nueva de `docs/capturas-almacen/` se sube con `subir-capturas-almacen.mjs` ANTES de publicar el cambio que la usa.
  - Una letra en lo público va en woff2 y reducida a sus caracteres: menos de 48 KB.
