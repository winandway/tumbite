## C-ALARMA-SIEMPRE: la alarma de pedidos del panel del restaurante suena sola (8 nov 2026, Richard) — todos los países

- **Qué se rompió:** el primer pedido de la prueba de las tres apps (E140, staging) entró pagado con el panel abierto y no sonó. A los 6 minutos el encargado automático lo canceló (regla `REGLAS.cancelar`).
- **Causa real:** `Pedidos.tsx` arrancaba con la alarma apagada (`sonido = false`) y solo sonaba si alguien tocaba «Activar sonido de alarma».
- **Qué se hizo:** la alarma nace encendida; con un pedido nuevo intenta sonar sola (entrar al panel ya cuenta como toque para el navegador). Si el navegador la bloquea, sale el aviso grande «El navegador silenció la alarma. Toca aquí…» y cualquier toque en la página la destraba.
- **Candado:** `apps/panel/src/panel/PedidosAlarma.test.tsx` (comprobada en rojo con el código viejo).
- **Cómo se comprueba:** en staging, panel del restaurante abierto, pedido nuevo → suena sin tocar nada.
