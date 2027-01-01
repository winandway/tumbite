## C-DINERO-CON-DUENO · toda tabla con dinero o con un id dice a quién sigue (1 ene 2027, antes de mudar Carabobo) — todos los países · servidor

- **Qué se rompió:** Los puntos del conductor y el regalo de campaña seguían a la ciudad y no a la cuenta: saldo partido o regalo doble. No llegó a producción: los estados siguen apagados.
- **Causa real:** No había nada que avisara de una tabla nueva con dinero.
- **Qué se hizo:** Los puntos, los puntos de fundador y el regalo de campaña van en `DINERO_DE_LA_CUENTA`; la disputa de una recarga viaja con ella.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `dineroConDueno.test.ts` recorre todo el esquema.
- **Qué NO tocar:** Lo que se suma por persona va en `DINERO_DE_LA_CUENTA`, nunca en la lista de exentas.
