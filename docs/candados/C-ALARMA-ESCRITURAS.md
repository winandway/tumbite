## C-ALARMA-ESCRITURAS · Alarma diaria de escrituras de la base de producción (3 dic 2026, Gerencia)

- **Qué hace.** `scripts/vigilancia/escrituras-base.mjs` lee, cada mañana a las 06:30 (LaunchAgent `com.windoce.divoox.escrituras-base`, copia del guion en `~/.config/tumbite/escrituras-base/`), las estadísticas de Cloudflare de la base de producción del día anterior (UTC). Deja el reparto por tabla en `~/.config/tumbite/escrituras-base/AAAA-MM-DD.txt` y, si pasó del 80 % del tope de 10 mil filas, escribe el aviso en `~/Gerencia/ALERTAS-MAC.md` con las tres tablas culpables (🟡 desde el 80 %, 🔴 desde el 100 %). Si no puede medir, también avisa. Solo lee: no toca la base.
- **Candado.** `scripts/vigilancia/escriturasBase.test.mjs` (rojo comprobado subiendo el umbral).
- **Qué NO tocar.** Al cambiar el guion en el repositorio, copiarlo otra vez a `~/.config/tumbite/escrituras-base/`.
