## C-TOPE-POR-RED · Los topes por red cuentan una red IPv6 como una sola (24 dic 2026, auditoría de seguridad) — todos los países · servidor

- **Qué se rompió.** Los topes de intentos (entrar, códigos, registro y el límite general) contaban por dirección completa. En IPv6 cada cliente recibe un bloque entero de direcciones: cambiando de dirección en cada petición, el tope no llegaba nunca.
- **Qué se hizo.** `redDeIp` (`apps/servidor/src/seguridad.ts`) agrupa una dirección IPv6 por sus primeros cuatro grupos (el bloque /64), como hace el límite de solicitudes de Cloudflare [DOC]. IPv4 queda igual, y una IPv4 envuelta en IPv6 cuenta como la IPv4. Lo usan el tope en memoria y el persistente.
- **Cómo comprobar.** `npx vitest run apps/servidor/src/intentoReservado.test.ts -t "C-TOPE-POR-RED"`.
- **Qué NO tocar.** Un tope nuevo por red arma su llave con `redDeLaPeticion`, nunca con la cabecera de la dirección tal cual.
