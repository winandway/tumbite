## C-MI-EQUIPO-A-LA-VISTA · el Gerente encuentra «Mi equipo» de un toque (2 dic 2026, URGENTE por Gerencia: Rubén y Elensi, Gerentes de El Vigía, no lo encontraban) — todos los países · servidor y Driver (celular y web)

- **Causa real (producción, solo lectura):**
  - Elensi (oficial, 4 miembros) entraba con Driver 0.1.88, que ya trae la vista de Gerente, pero «Mi equipo e invitaciones» era la fila diez de «Cuenta», debajo de todo lo de conductor.
  - Rubén entraba con la app de CLIENTES, donde no existe «Mi equipo», y su equipo tiene 0 miembros.
- **Qué se hizo:**
  - `/datos/repartidor/estado` dice `lideraEquipo`. Es un solo `SELECT` de lectura y no escribe nada.
  - Para el Gerente, «Cuenta» abre con su propia lista «Mi equipo» arriba de todo y no la repite abajo; Inicio muestra la tarjeta «Mi equipo».
  - Docs explica dónde está.
- **Pruebas en rojo:**
  - `clientesGerente.test.ts`: `lideraEquipo` es verdadero para el Gerente y falso para un conductor cualquiera.
  - `equipoDelLider.test.ts`: el orden en «Cuenta» y la tarjeta de Inicio.
- **Candado visual:** `driver-cuenta-gerente`.
- **Qué NO tocar:** «Mi equipo» del Gerente no vuelve al fondo de la lista ni debajo de «Más opciones».
