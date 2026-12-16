## C-PANEL-SIN-RECHAZO-SUELTO · El panel no deja errores sin atrapar si falla la red (16 nov 2026, todos los países)

- Qué se rompió: la verificación del principal (corrida 43877940003) cayó con «Unhandled Rejection … Sin conexión» aunque las 3235 pruebas pasaron: `PanelApp` leía `/datos/admin/ruta` sin `.catch`, y cuando la red de la prueba ya estaba cerrada quedaba un error suelto.
- Arreglo: `.catch` con aviso en consola; el superadmin se queda en `/panel` hasta que la ruta llegue.
- Candado: `apps/panel/src/panel/panelSinRechazo.test.tsx`, comprobado en rojo quitando el `.catch`.
