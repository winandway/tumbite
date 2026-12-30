## C-SEMAFORO-VENCE-REGALOS · Un regalo de prueba vencido no frena las publicaciones (30 dic 2026, tren de la tarde) — todos los países · solo el sitio de pruebas

- **Qué se rompió:** el tren de la tarde pasó la verificación, pero el semáforo del sitio de pruebas dio 503 durante cinco minutos con `saldo_clientes` en error («descuadre») y nada llegó a producción.
- **Causa real:** el reloj del sitio de pruebas está en pausa (C-RELOJ-PRUEBAS-PAUSA) y contesta «pausado» al toque del semáforo. Un regalo de una cuenta de prueba, dado treinta días antes, venció y nadie lo barrió. A las dos horas la salud lo cuenta como descuadre, como debe. Venían más regalos por vencer, uno casi cada día: habría frenado cada publicación.
- **Qué se hizo:** la ruta interna `vencer-regalos` (solo sitio de pruebas y con el secreto del reloj, como todo el diagnóstico) corre la misma pasada del reloj, `vencerLotes`. `scripts/semaforo.sh` la llama antes de exigir la salud. La revisión de saldos no se tocó.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `npx vitest run --coverage=false apps/servidor/src/rutas/diagnostico.test.ts apps/servidor/src/semaforoPublicacion.test.ts`.
- **Qué NO tocar:** no quitar `sin_vencer` de `saludSaldoClientes` ni exceptuar cuentas para pasar el semáforo; no abrir la ruta fuera del sitio de pruebas.
