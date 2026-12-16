## C-ANTECEDENTES-POR-PAIS · Driver no ofrece el proveedor de antecedentes donde no se usa (13 nov 2026) — Venezuela

- **Qué se vio:** al tomar las capturas, la sección «Documentos» de un conductor de Caracas ofrecía «Iniciar la verificación de antecedentes» con el proveedor de EE. UU.
- **Arreglo:** `GET /datos/kyc` trae `antecedentesPorProveedor` según el perfil del país; Driver (`Verificacion.tsx`) esconde el bloque si es `false` (una app vieja sin el campo lo sigue mostrando).
- **Prueba:** `motoVenezuelaRevision.test.ts` (C-ANTECEDENTES-POR-PAIS), vista en rojo.
