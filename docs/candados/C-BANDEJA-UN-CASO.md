## C-BANDEJA-UN-CASO — abrir un caso de dinero filtra dentro de la consulta (1 nov 2026, todos los países)

- **Qué se rompía:** el detalle de un caso de la bandeja de dinero calculaba TODOS los casos de su tipo y después filtraba por uno (`SELECT * FROM (todo) WHERE clave = ?`). Con muchos casos acumulados (el sitio de pruebas suma casos en cada corrida) tardaba más de 20 segundos y el recorrido automático fallaba a ratos en «caso-dinero». Con el tiempo le pasaría igual a producción.
- **Arreglo:** cada fuente de `apps/servidor/src/internacional/bandeja.ts` lleva `idCol` y la marca `{{id}}` en su WHERE; el detalle la cambia por `idCol = ?` y la bandeja por `1 = 1`.
- **Prueba:** `bandejaUnCaso.test.ts` (comprobada en rojo quitando la marca de una fuente) y las pruebas de la bandeja de siempre.
