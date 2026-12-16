## C-PAPELES-SOLO-PASAJEROS · El papel venezolano cumple solo lo de pasajeros (13 nov 2026) — Venezuela y todos los países

- **Regla:** `requisitosQueCumple` (`packages/compartido/src/perfilPasajeros.ts`) solo deja pasar `REQUISITOS_PASAJEROS` de `requisitosDeDocumento`; otros servicios solo si el perfil los pone en `requisitosOtrosServicios` (vacío en Venezuela). El certificado ya no cumple `antecedentes` de Envíos, Mercado y Farmacia.
- **Prueba:** `motoVenezuelaRevision.test.ts` (2), vista en rojo.
