## C-ARRANQUE-SESION · cada sesión de Claude repara los ganchos y mide la Mac al empezar (16 dic 2026, sesión DevEx por orden de Gerencia: contrapropuesta CI/CD, fase 1 punto f) — todos los países · repositorio

- **Qué se hizo:** `.claude/settings.json` corre `scripts/devex/arranque.mjs` en «SessionStart»: pone al día los ganchos centrales, avisa si la copia no tiene instalación propia y da la línea del semáforo de la Mac. Vive en el repositorio, así que vale igual en las dos cuentas de Claude de Richard. Tarda una décima de segundo y nunca falla.
- **Cómo comprobar:** `node scripts/devex/arranque.mjs`; la prueba de reglas exige el gancho en `.claude/settings.json`.
- **Qué NO tocar:** no quitar el gancho «SessionStart»; no meter en el arranque nada que tarde o que cierre procesos.
