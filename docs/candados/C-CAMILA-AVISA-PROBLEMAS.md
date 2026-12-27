## C-CAMILA-AVISA-PROBLEMAS · Un problema anotado avisa y se repite hasta que alguien lo cierra (27 dic 2026, autorizado por Richard) — todos los países · servidor y panel

- **Qué se rompió:** Camila anotaba los problemas que cuentan los usuarios y casi nadie se enteraba. Solo salían en el resumen del día en que se reportaron; si ese día nadie los miraba, no volvían a aparecer. El menú no los contaba.
- **Causa real:** el resumen miraba solo las últimas 24 horas, no había aviso al anotar y el número de Camila en el menú contaba solo los casos.
- **Qué se hizo:** `camila/avisoFallos.ts`. (1) Al cerrarse un reporte, correo al equipo en ese momento, una vez por problema (`camila_fallos.avisado_en`); si no sale, lo intenta la vuelta de cada hora. (2) A las 12:00 UTC, un recordatorio con TODOS los que siguen abiertos y los días que llevan. (3) El número de Camila en el menú suma los abiertos, en rojo si alguno pasó un día, y la pestaña «Fallos reportados» lleva el suyo. (4) «Cerrar sin arreglo», con su motivo: para lo que no era un fallo. No le escribe a nadie, y Camila no dice que está arreglado.
- **Tope:** pasados veinte avisos al momento en un día, los nuevos esperan a la vuelta de la hora, que los junta en un correo. Nadie reportando en cadena se gasta el cupo de correos de los usuarios.
- **Se reabre:** si alguien reporta otra vez uno cerrado, vuelve a abrirse y a avisar.
- **Cómo comprobar (vistas en ROJO):** las cinco pruebas con este nombre en `camila/fallos.test.ts`, y la de `apps/panel/src/panel/SuperCamilaFallos.test.tsx`.
- **Límites:** avisa por correo, a quien recibe los avisos de «sistema»; no por SMS ni por la campana. El número del menú es uno solo: casos más problemas. Quien no tiene alcance total no ve los problemas ni los cuenta. La ayuda interna «?» todavía no explica «Cerrar sin arreglo».
- **Qué NO tocar:** marcar ANTES de enviar y soltar solo si no salió a nadie. No volver a mirar solo las últimas 24 horas en el recordatorio. No usar «Marcar arreglado y avisar» para lo que no se arregló.
- **En un sitio desplegado:** `scripts/staging/probar-camila-avisa-problemas.mjs`; en la vista previa se pide con «[camila-avisa-problemas]» en el commit.
