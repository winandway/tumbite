## C-GERENTE-DOS-ZONAS · un Gerente de Zona puede dirigir varias zonas, y nunca ve una que no es suya (8 dic 2026, Richard por Gerencia: José Martínez dirige Valencia y Maracay) — todos los países

- **Qué faltaba:** la base solo dejaba un cargo activo por persona (índice único `gerentes_zona_persona_activa`); agregarle Maracay a José respondía «ya es Gerente de Zona».
- **Qué se hizo:**
  - Un cargo por persona Y por zona: índice `gerentes_zona_persona_zona_activa (usuario_id, zona_id)`; el viejo se retira en el arranque (`indicesRetirados.ts`). Cada cargo tiene su equipo y su código en su zona (en cada zona sigue habiendo UN código de ese Gerente).
  - `agregarZonaGerente` (`gerentesZona.ts`) y la ruta `POST /datos/admin/gerentes-zona/:id/zonas` (botón «Agregar otra zona» en la tarjeta del Gerente del superadmin). La activación de una zona por guion (`zonaActivacion.ts`) la usa si la persona ya es Gerente de otra zona.
  - Un solo panel (`agentes`) por persona. El panel manda la zona que mira en la cabecera `x-divoox-zona`; `exigirAgente` solo acepta la zona del panel o la de un cargo activo de esa persona (`zonasDelAgente`), cualquier otra responde 403 «Esa zona no es tuya.».
  - `/agent/me` devuelve `zonas`; el panel muestra el selector («Valencia ▾ / Maracay / Todas mis zonas») solo con dos o más. «Todas mis zonas» lee cada zona con SU cabecera y suma en el navegador; la caja (dinero de Divoox en la mano) es de la persona y se muestra una vez.
  - Ganancias: el 15 % del equipo ya iba por equipo de cada cargo; el saldo vendido, con varias zonas, cuenta solo en la zona donde se vendió (`calcularVentana`).
  - Quitar el cargo de una zona deja las otras; si el panel estaba en esa zona, pasa a la que le queda.
- **Cómo comprobar (vista en ROJO antes):** `npx vitest run apps/servidor/src/gerenteDosZonas.test.ts apps/servidor/src/zonaValencia.test.ts apps/panel/src/agente/Zonas.test.tsx` (rojo: sin el cambio, la segunda zona daba 409 y la activación de Maracay «ya es Gerente de Zona»; la tercera zona ajena da 403 en equipo, retiros, caja e historial).
- **Qué NO tocar:** no volver a crear el índice único por persona (rompería la publicación con un Gerente de dos zonas); no aceptar en `x-divoox-zona` una zona que no salga de `zonasDelAgente`; no sumar la caja por zona (es una sola).
