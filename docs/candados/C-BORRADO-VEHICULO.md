## C-BORRADO-VEHICULO: borrar la cuenta borra también los documentos del vehículo (20 oct 2026)

- **Qué estaba mal:** al borrar la cuenta se vaciaba la carpeta de identidad (`kyc/<persona>/`) pero no la de los documentos del vehículo (`vehiculos/<persona>/`: registro, seguro, fotos de la placa). Además la lista del almacén se leía una sola vez (máximo 1000 claves).
- **Qué se hizo:** `cuentas.ts` recorre las dos carpetas con paginación y deja `vehiculo_documentos.clave` vacía. Encontrado al inventariar el almacén (`docs/RECUPERACION-COMPLETA-2026-10-20.md`).
- **Promesa rota:** la política de privacidad (es y en) y la página de borrar la cuenta ya decían que se borran «tu vehículo, licencia y seguro».
- **Prueba:** `borradoVehiculo.test.ts`, comprobada en rojo quitando la carpeta del vehículo; un archivo de otra persona no se toca.
