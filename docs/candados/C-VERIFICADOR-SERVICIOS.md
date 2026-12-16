## C-VERIFICADOR-SERVICIOS (10 dic 2026) — todos los países

- **Qué se rompió:** el verificador de publicación («despues») salió en rojo tras publicar el PIN: producción tenía «carga» entre los servicios implementados y su lista escrita a mano solo conocía carro, comida, envios y moto.
- **Causa real:** la lista de servicios del verificador estaba copiada a mano y no seguía al código; Carga entró sin tocarla.
- **Qué se hizo:** `scripts/produccion/serviciosConocidos.mjs` lee SERVICIOS_IMPLEMENTADOS y SERVICIOS_EN_PRUEBA de `apps/servidor/src/esquema.ts`, y el verificador usa esa lista.
- **Cómo comprobar:** `apps/servidor/src/verificadorServicios.test.ts` exige que la lista del verificador sea igual a la del código; con la lista vieja a mano da rojo.
- **Qué NO tocar:** no volver a escribir la lista de servicios a mano en el verificador. Un servicio nuevo se declara solo en esquema.ts.
