## C-KYC-ATOMICO · Aprobar la identidad no deja medio estado (13 nov 2026) — todos los países

- **Qué se rompía:** `PATCH /admin/kyc/:id` aprobaba el KYC y después, fuera de transacción, escribía el requisito `identidad`; si el disparador `cumplimientos_identidad_exige_kyc` lo rechazaba, el KYC quedaba aprobado y la ruta daba 500.
- **Arreglo:** la revisión y el requisito van en un solo `batch` (el requisito con `WHERE changes() > 0`). Si el disparador aborta, se deshace todo: el KYC sigue pendiente y la respuesta es 409 con el motivo.
- **Prueba:** `motoVenezuelaRevision.test.ts` (C-KYC-ATOMICO), vista en rojo (500) antes del arreglo.
