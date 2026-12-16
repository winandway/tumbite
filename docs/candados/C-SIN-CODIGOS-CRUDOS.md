## C-SIN-CODIGOS-CRUDOS en la bandeja de Camila · Cada motivo de caso dicho en palabras (Gerencia en vivo, 26 nov 2026) — todos los países · panel

- **Qué se rompió y cómo se veía:** en la bandeja de Camila del superadmin, el motivo de algunos casos salía como código: «sin_permiso_ia», «respuesta_reportada», «no_supo».
- **Causa real:** la tabla de motivos del panel solo conocía «ayuda» y «pide_persona», y lo desconocido se pintaba tal cual (`t.motivo[c.motivo] ?? c.motivo`).
- **Qué se hizo:** `apps/panel/src/panel/SuperCamila.tsx` tiene la frase de cada motivo con el que el servidor abre un caso (ayuda, pide_persona, molesta, no_supo, sin_permiso_ia, respuesta_reportada, fallo_sigue), en español y en inglés, y pinta con la pieza `palabra` de `diseno/palabras.ts`: un código nuevo nunca sale con guiones bajos.
- **Cómo se comprueba:** `apps/panel/src/panel/SuperCamilaMotivos.test.tsx` lee del código del servidor los motivos que escribe en `camila_casos` (no de una lista a mano), pinta la bandeja con todos en los dos idiomas y falla si uno sale como código o sin frase propia. Comprobado en rojo con la tabla vieja.
- **Qué NO tocar:** un motivo nuevo en el servidor obliga a darle su frase aquí: el candado se pone en rojo solo.
