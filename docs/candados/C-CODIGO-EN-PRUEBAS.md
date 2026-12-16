## C-CODIGO-EN-PRUEBAS · el código de entrada se ve solo en el sitio de pruebas (7 dic 2026) — todos los países

- **Qué es.** El servidor devuelve `codigoPrueba` solo en local y pruebas (por el dominio); el panel del Gerente lo muestra para entrar a cuentas de demostración.
- **Cómo comprobar.** `apps/panel/src/agente/codigoPrueba.test.tsx`.
- **Qué NO tocar.** Nunca devolver el código fuera de `enLocalOPruebas`.
