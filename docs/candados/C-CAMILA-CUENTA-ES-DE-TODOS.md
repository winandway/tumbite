## C-CAMILA-CUENTA-ES-DE-TODOS · «¿cómo borro mi cuenta?» lleva a la guía de borrar la cuenta (11 dic 2026, tren 5) — todos los países · servidor (Camila)

- **Qué se rompió:** al juntar el quinto tren (cinco guías nuevas de Docs), Camila contestaba «¿cómo borro mi cuenta?» con la guía de las fotos de la puerta. Las pruebas C-CAMILA-CONOCIMIENTO (`tono.test.ts`) y C-CAMILA-CORREO-HILO (`correoEntrante.test.ts`) se pusieron en rojo en la compuerta del empuje.
- **Causa real:** el buscador (`buscarGuias`, `camila/buscadorDocs.ts`) multiplica por 1,25 las guías de la sección de quien pregunta (`ordering/` o `drivers/`). Las de `account/` no recibían ese empuje, aunque son de clientes y de conductores. La guía de las fotos tiene la pregunta «¿Qué pasa con mis fotos si borro mi cuenta?» y quedaba a una milésima de la de borrar la cuenta: cualquier guía nueva que cambiara la rareza de las palabras la ponía delante.
- **Qué se hizo:** las guías `account/` reciben el mismo empuje que la sección de quien pregunta.
- **Cómo comprobar:** `npx vitest run apps/servidor/src/camila` (489 en verde). En rojo comprobado: sin el cambio, «¿cómo borro mi cuenta?» → `ordering/door-photos`.
- **Qué NO tocar:** no quitar `account/` del empuje; no «arreglarlo» cambiando el texto de la guía de las fotos.
