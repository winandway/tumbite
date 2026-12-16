## C-FILA-PERFIL-CABE · el renglón de «Mis datos y vehículo» nunca saca su flecha de la tarjeta (30 nov 2026, orden de Richard por Gerencia) — todos los países · Driver (celular y web)

- **Qué se rompió.** A 375 px, «Clientes fijos» empujaba su flecha fuera de la tarjeta: la columna del texto del renglón (`fila` en `apps/repartidor/src/Inicio.tsx`) no tenía tope de ancho y un detalle largo no se partía.
- **Qué se hizo.** La columna del texto lleva `flex: 1, minWidth: 0, paddingRight: 8` y la flecha `flexShrink: 0`. Es la única pieza con ese patrón (buscado en todas las apps).
- **Candado.** `apps/repartidor/src/filaPerfilCabe.test.ts`, rojo comprobado antes del arreglo.
- **Cómo comprobar.** `node scripts/staging/capturas-mi-equipo-gerente.mjs` deja la foto de «Mis datos y vehículo» a 375 px.
- **No tocar.** No quitar el tope de la columna ni volver a poner la flecha sin `flexShrink: 0`.
