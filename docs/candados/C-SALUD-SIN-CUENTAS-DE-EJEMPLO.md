## C-SALUD-SIN-CUENTAS-DE-EJEMPLO · la salud no cuenta como reales los correos de ejemplo ni de guiones (2 dic 2026, Gerencia) — todos los países

- **Qué pasó.** En el sitio de pruebas, cuentas de ejemplo (@ejemplo.com) y de recorridos sin marca de prueba ponían en rojo «pánico sin responsable» y «aprobados que el reparto no toma».
- **Qué se hizo.** Las dos piezas de operación ignoran los dominios de `correosDePrueba.ts` (@ejemplo.com, @recorrido.test, @aceptacion.test, @divoox.test, @prueba.invalid) sin tocar la cuenta, que en el sitio de pruebas sigue comportándose como real. Marcarlas solas al registrarse se probó y rompe más de diez pruebas: se descartó.
- **Candados.** `aprobadosNoElegibles.test.ts` y `panicoZona.test.ts` (rojo comprobado sin el cambio).
- **Qué NO tocar.** Una lista de dominios en un solo lugar (`correosDePrueba.ts`).
