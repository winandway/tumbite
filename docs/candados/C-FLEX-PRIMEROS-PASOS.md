## C-FLEX-PRIMEROS-PASOS — el inicio del panel guía a la empresa nueva (1 nov 2026, todos los países)

- **Qué hay:** `apps/panel/src/panel/flex/primerosPasos.ts` (siete pasos: empresa, centro, conductor, primer envío, etiquetas, ruta asignada, primera entrega) que se marcan solos con el resumen del servidor (`GET /empresas/:id` trae `rutas` y `rutasAsignadas`). Las etiquetas se marcan al imprimir (guardado en el navegador). Barra de avance en verde y un botón «Hacer este paso» en lo que falta.
- **Pruebas:** `apps/servidor/src/flex/primerosPasos.test.ts` y `PanelEmpresa.test.tsx` → «C-FLEX-PRIMEROS-PASOS», comprobadas en rojo.
