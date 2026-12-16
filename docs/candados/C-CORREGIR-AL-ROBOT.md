## C-CORREGIR-AL-ROBOT y C-REVISION-AUTOMATICA-A-LA-VISTA (11 dic 2026, pedido de Richard) — todos los países · superadmin

- **Qué faltaba.** Una identidad que aprobaba sola la revisión automática no se podía deshacer: la ficha no ofrecía nada. Y no había forma de ver juntas sus decisiones.
- **Qué se hizo.** En la ficha, «Quitar la aprobación» con motivo (`POST /datos/admin/kyc/:id/corregir`): pasa a rechazada, queda en el tablero de acierto y a esa persona ya no la aprueba el robot. En Verificaciones, filtro «Revisión automática»: «Aprobó sola» y «Marcó dudas».
- **Cómo comprobar.** `npx vitest run apps/servidor/src/robotIdentidad.test.ts apps/panel/src/panel/SuperKyc.test.tsx`.
- **Qué NO tocar.** La corrección solo vale para lo que aprobó el robot. Un regalo ya entregado no se descuenta solo.
