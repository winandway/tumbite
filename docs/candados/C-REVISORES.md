## C-REVISORES: creación atómica y contraseñas estables (27 oct 2026)

- **Fallo:** cada clic cambiaba las tres claves; un fallo al crear el restaurante dejaba usuarios a medias. Una cuenta registrada con un correo reservado podía ser sobrescrita.
- **Causa:** escrituras secuenciales y cambio de contraseña incluido en crear.
- **Arreglo:** `POST /datos/admin/revisores` prepara las inserciones y las ejecuta en un único `DB.batch`. Las cuentas existentes marcadas conservan su clave (`clave: null` en la respuesta); las no marcadas producen 409 sin cambios. Una colisión concurrente revierte el lote. Las claves nunca se guardan en claro.
- **Rotación:** `POST /datos/admin/revisores/:rol/clave` exige admin y `{ confirmar: true }`, cambia solo esa clave y revoca sus sesiones en el mismo lote. Respuestas con claves: `Cache-Control: no-store`.
- **Panel:** bloqueo mientras hay una solicitud pendiente, claves existentes conservadas en la pantalla, cambio individual dentro de ⋮ con confirmación, accesos apilados en celular. No mandar contraseñas por chat.
- **Pruebas:** `revisores.test.ts`: acceso solo admin, tres logins, repetir sin cambiar claves, reversión por fallo, colisión concurrente, no sobrescribir cuenta ajena, rotación individual y sesiones revocadas. Los fallos de repetición/reversión/sobrescritura se reprodujeron en rojo antes del arreglo; la nueva ruta dio 404 antes de implementarla. `Superadmin.test.tsx`: doble clic, repetir, confirmación/cancelación y cuentas existentes.
- **Verificación visual local:** navegador integrado, panel real contra servidor y SQLite locales; crear y repetir, ancho 375px, consola sin errores. Captura y límites: [Acceso de revisores](docs/ACCESO-REVISORES.md).
- **Commit:** localizar por `git log --all --grep='fix(revisores): conserva claves y crea cuentas de forma atómica'`.
- **No tocar:** no volver a unir crear con cambiar claves; no quitar el lote atómico ni la revocación de sesiones.
- **Límite importante:** esto prepara identidades, NO un entorno aislado de demostración. El restaurante cerrado no garantiza aislamiento; faltan recorrido completo de revisión y comprobación en los Android entregados a Google. No considerar estas pruebas locales una validación de producción.
