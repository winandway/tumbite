## C-PRUEBAS-SIN-CARRERA y C-PRUEBAS-TIEMPO-NUBE (panel) · Dos falsos fallos de la nube (12 dic 2026, plan CI/CD) — todos los países · pruebas

- **Qué pasaba.** `apps/panel/src/panel/CabeceraFicha.test.tsx` («cerrar la ficha después de copiar no deja el reloj corriendo») falló en 4 corridas en 3 días y pasó al repetir: miraba el reloj de «Copiado» antes de que corriera el efecto que lo pone. Y varias pruebas de pantallas del panel pasaban de los 5 s por defecto en máquinas lentas (`TabuladorSectores.test.tsx`, 3 ramas distintas; verde al repetir).
- **Qué se hizo.** La prueba espera al efecto (`waitFor`) antes de mirar; lo que comprueba es lo mismo (al cerrar la ficha, ese reloj se apaga). El proyecto `panel` de `vitest.config.mts` tiene el mismo tope de 20 s que ya tenía el servidor.
- **Qué NO tocar.** No volver a leer `puestos.mock.calls` sin esperar. El tope de tiempo no es una exigencia de calidad: no se cambia ninguna comprobación.
