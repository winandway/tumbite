## C-PRIVACIDAD-EMERGENCIA-POSTULACION · la política dice quién recibe la emergencia y qué se guarda del formulario de Gerente de Zona; la postulación se borra con la cuenta (16 dic 2026, auditor de tiendas) — todos los países · web y servidor

- **Qué se rompió:** la política hablaba de emergencias solo para conductores y repartidores, decía que «nadie más» la recibe, no nombraba el formulario de Gerente de Zona, y una postulación hecha desde la cuenta con otro celular o correo no se borraba al borrar la cuenta. El auditor dio NO APTO a Divoox 0.1.99.
- **Causa real:** el pánico del pasajero, las alertas por ciudad (C-PANICO-ALERTAS-ZONA) y el registro de candidatos (C-CANDIDATO-GERENTE) salieron sin tocar `legales.ts`; `borrarCuenta.ts` no miraba `postulaciones_gerente.cuenta_id`.
- **Qué se hizo:** secciones 2, 4 y 5 en español e inglés (el texto de Emergencias es el de C-PANICO-PRIVACIDAD, con APTO del auditor); `OR cuenta_id = ?4` en el borrado.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `npx vitest run apps/servidor/src/candidatoGerente.test.ts apps/panel/src/sitio/legales.test.tsx`; en vivo, divoox.com/es/privacy y divoox.com/privacy.
- **Qué NO tocar:** quien sume un destinatario o un dato a la emergencia o a la postulación lo escribe en la política en el mismo cambio; toda tabla hija de una postulación se borra también por `cuenta_id`.
