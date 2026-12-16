## C-MIEMBRO-UNICO: una persona en un solo equipo, garantizado por la base (19 oct 2026)

- **Evidencia:** la carrera (dos dueños agregan a la misma persona a la vez) se probó 25 veces contra el motor real de la base en el servidor local de Cloudflare (`e2e/recorrido/carreras.spec.ts`): gana uno y el otro recibe 409. **Con el código anterior (comprobar y después insertar) tampoco se reprodujo en local**: en ese motor las dos altas no se intercalan. Por eso la protección no se apoya solo en la sentencia única: se agregó `miembros_restaurante_una_persona`, un índice ÚNICO sobre `usuario_id` en `schema.sql`, que la base hace cumplir aunque las escrituras se intercalen.
- **Antes de agregarlo** se consultó (solo lectura) que en producción y en pruebas nadie estuviera en dos equipos: 0 miembros en ambas. Si algún día hubiera duplicados, `schema.sql` fallaría al publicar y lo diría.
- **Ser dueño y miembro a la vez** lo impide la sentencia (`NOT EXISTS` en restaurantes), no el índice.
- **Pruebas:** `restauranteMas.test.ts` (la base rechaza un segundo equipo; rojo comprobado quitando el índice) y la carrera local.
