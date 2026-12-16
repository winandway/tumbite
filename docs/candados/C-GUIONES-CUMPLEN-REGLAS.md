## C-GUIONES-CUMPLEN-REGLAS — los datos de los recorridos pasan las mismas reglas que una persona (30 nov 2026, Gerencia) — todos los países · guiones

- **Qué se rompió:** desde las reglas de casillas (C-CASILLA-CON-SU-TIPO, 27 nov) las vistas previas fallaban en el Agente Divoox («Ese número no existe en ese país»: el conductor del guion tenía +58 000…) y en A2, control dual, NXT-3b y autorización vencida («Escribe tu nombre como en tu cédula…»: nombres escritos a mano como «Soporte A2 x7k1»).
- **Qué se hizo:** se arreglaron los datos, nunca la regla. `AGENTE_GUION.telefono` es un celular de Venezuela válido y ficticio (+58 412 0000101). Los nombres que un guion pasa a mano se limpian con `nombreLimpio` (`e2e/recorrido/nombreDePrueba.ts`) en las dos piezas que crean cuentas (`ayudaStaging.ts` y `controlDualStaging.spec.ts`).
- **Prueba (rojo comprobado con el número viejo):** `apps/servidor/src/datosGuionesReglas.test.ts`.
- **Qué NO tocar:** no aflojar `zCelular` ni `zNombreCompleto` para que pase un guion; arreglar el dato.
