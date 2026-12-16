## C-REVISORES-CONFIRMADOS · Las cuentas de revisión viejas se confirman con el botón del superadmin

- Qué: `POST /datos/admin/revisores` confirma el correo de las cuentas YA marcadas como revisor con su mismo rol (las creadas antes de C-FRANQUICIA-CORREO-CONFIRMADO), sin cambiar sus claves y sin tocar ninguna otra cuenta.
- Candado: `rutas/revisores.test.ts` («volver a tocar el botón confirma…»), comprobado en rojo.
