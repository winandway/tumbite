## C-TABULADOR-NO-BORRA-LO-ESCRITO · un precio escrito mientras la ciudad termina de cargar no se pierde (11 dic 2026) — todos los países · panel del superadmin (Tarifas por país o ciudad)

- **Qué se rompió:** la prueba «cambiar un precio manda SOLO ese sector» fallaba de vez en cuando en la nube (`expected false to be true`: nunca salió el guardado), frenando las ramas de Camila y del agua. No era la prueba: era la pantalla.
- **Causa real:** `TabuladorSectores.tsx` carga dos veces al abrir (la lista de ciudades y después la ciudad elegida). Cada carga hacía `setEdiciones({})`. Si la segunda llegaba después de que la persona escribía un precio, lo borraba sin avisar y «Guardar cambios» no mandaba nada. Con una conexión lenta le pasaba igual al equipo de verdad.
- **Qué se hizo:** lo escrito se borra solo al CAMBIAR de ciudad (`zonaMostrada`), no cuando vuelve a llegar la misma.
- **Cómo comprobar:** `npx vitest run apps/panel/src/panel/TabuladorSectores.test.tsx`: la prueba «un precio escrito antes de que termine de cargar la ciudad no se pierde» retrasa a propósito la segunda carga. Probada en rojo sin el arreglo, con el mismo error de la nube.
- **Qué NO tocar:** no volver a vaciar `ediciones` en cada carga.
