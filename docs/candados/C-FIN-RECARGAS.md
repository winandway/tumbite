## C-FIN-RECARGAS · Se acredita solo con el aviso firmado de Stripe, una vez

- Qué: `crearRecargaEmpresa` (Idempotency-Key → misma recarga y mismo intento de Stripe), `acreditarRecargaEmpresa` (monto, moneda, empresa e intento tienen que cuadrar; referencia `recarga_empresa:<id>`), comprobante en el mismo lote. El navegador nunca acredita: la pantalla pregunta al servidor.
- Candado: `finanzas.test.ts` («queda pendiente hasta el aviso FIRMADO…», «no acredita si…»), comprobado en rojo con una referencia al azar y sin el control de empresa.
