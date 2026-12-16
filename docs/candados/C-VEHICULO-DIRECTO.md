## C-VEHICULO-DIRECTO · «Registrar mi vehículo» lleva al alta del vehículo (30 nov 2026) — todos los países · Driver

- **Qué se rompió.** En «Mis datos y vehículo», el botón «Registrar mi vehículo» de «Te falta» solo desplegaba la sección «Mi vehículo», al fondo de la pantalla: no se veía nada nuevo y el botón parecía muerto.
- **Qué se hizo.** El botón pide al perfil (`PerfilAcordeon`, prop `abrirAgregar`) abrir el alta del vehículo, y la pantalla se desplaza hasta ella.
- **Candado.** `apps/repartidor/src/servicios/vehiculoDirecto.test.ts`. Rojo: sin el pedido → falla.
