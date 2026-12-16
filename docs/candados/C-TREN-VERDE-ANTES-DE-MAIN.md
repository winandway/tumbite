## C-TREN-VERDE-ANTES-DE-MAIN — el tren de publicación solo sube a main con su verify de la nube en verde (7 dic 2026, Gerencia) — todos los países

**Qué se rompió.** El 7 dic el tren juntó 25 ramas y subió directo a main con la compuerta local en verde. La compuerta local no fotografía pantallas ni corre los recorridos: el verify de la nube salió rojo dos veces seguidas (pantallas nuevas sin sus fotos de referencia y la tabla de Rewards que se salía a 375 px) y producción se quedó en 6394d0c.

**Qué se hizo.** El tren ahora es una rama `fase-tren-*` (así la nube le corre el candado visual) y se maneja con `scripts/verify/tren.mjs`:

1. `referencias <rama> "<motivo>"` regenera las fotos de referencia DENTRO de la rama del tren (flujo `candado-visual`, a mano con su motivo).
2. `verificar <rama>` abre (o reusa) el PR borrador a main: corre el verify completo de la nube, el mismo de main.
3. `subir <rama>` empuja a main exactamente ese commit, y SOLO si su verify de la nube terminó en verde (`veredictoTren`). Si salió rojo, se arregla en la rama y se repite; nunca en main.

**Candado.** `scripts/verify/tren.test.mjs`: sin verify, en rojo, corriendo o verde de otro commit no sube (rojo comprobado quitando la regla: 3 de 6 fallan).

**Qué NO tocar.** No subir un tren a main con `git push … HEAD:main` a mano. No cambiar el nombre de la rama del tren fuera de `fase-tren-*`. Ningún tren nuevo mientras main esté rojo o sin publicar.
