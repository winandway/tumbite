## C-REGALO-AL-MIRAR · El conductor que termina lo suyo recibe el regalo de arranque al abrir Driver (30 nov 2026) — todos los países · servidor

- **Qué se rompió.** En la prueba real, el conductor activó él mismo su moto y quedó con «Te falta: Recarga saldo para la comisión». El regalo solo se daba en una decisión del equipo o en la vuelta del reloj de cada hora (y esa vuelta no mira cuentas de prueba): el conductor real esperaba hasta una hora viendo que le pedían recargar.
- **Qué se hizo.** `GET /datos/conductor/que-te-falta` (lo pide Driver al entrar y al volver al inicio): si en la lista está `sin_saldo`, llama a `regaloAlAprobar` (las mismas reglas: una vez en la vida, presupuesto, tope del día, solo cuentas nuevas) y, si lo entregó, devuelve la lista ya sin el saldo. Sin `sin_saldo`, solo lee.
- **Candado.** `kycSimple.test.ts`, «C-REGALO-AL-MIRAR». Rojo: sin la llamada en la ruta → falla.
