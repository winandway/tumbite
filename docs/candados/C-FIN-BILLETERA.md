## C-FIN-BILLETERA · El saldo vive solo en el libro, y el libro es inmutable

- Qué: cuenta `empresa:<id>`; bolsillos `prepago`, `reservado`, `deuda_cliente`. `libro_inmutable_update/delete` (disparadores nuevos: nunca se edita ni se borra una fila del libro), `finanzas_auditoria` y `comprobantes` inmutables. Ajustes manuales solo con rol admin, su contraseña y motivo.
- Candado: `finanzas.test.ts` («ajuste manual…», «una empresa no ve la billetera de otra…»).
