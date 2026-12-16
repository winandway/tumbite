## C-CONSENTIMIENTO-CON-LA-CARA y C-LUZ-LISTA-COMPLETA (30 nov 2026, Gerencia por Richard) — todos los países

- **Qué se rompió.** A casi todos los «Sin enviar» les salía «Falta aceptar el consentimiento» (VE-PUE-000001 y VE-PUE-000005 no habían subido nada). Y la luz de las listas cortaba en dos cosas y ponía «+5».
- **Causa real.** El consentimiento se acepta en Driver en el MISMO paso de la foto de la cara («Acepto y continúo»); `faltaSinEnviar` (`rutas/kycBandeja.ts`) lo listaba aparte aunque la persona no hubiera llegado a ese paso. La luz chica (`LuzTrabajo` en `KycSimple.tsx`) recortaba a propósito.
- **Qué se hizo.** El consentimiento solo se nombra si ya tomó la cara y no lo aceptó. La luz de las listas nombra todo lo que falta, sin «+N».
- **Candados.** `consentimientoConLaCara.test.ts` y el bloque C-LUZ-LISTA-COMPLETA de `KycSimple.test.tsx` (rojo comprobado en los dos).
- **Qué NO tocar.** No volver a recortar la lista de la luz. Si el consentimiento se separa de la cara en Driver, se cambia esta regla en el mismo trabajo.
