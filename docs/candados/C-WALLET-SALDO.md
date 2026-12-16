## C-WALLET-SALDO · El cliente ve sus 5 $ de bienvenida en Wallet (30 nov 2026, prueba real de los 5 $ por la app) — todos los países · app del cliente

- **Qué se rompió.** En la prueba real en Puerto Ordaz el cliente recibió los 5 $ (base y aviso «Bienvenido a Divoox: tienes un regalo»), pero la pestaña Wallet abría «Tarjetas de regalo», que fuera de EE. UU. decía «Las tarjetas de regalo llegan muy pronto». El saldo no se veía en ninguna pantalla: la app nunca pedía `GET /datos/cliente/saldo-divoox`.
- **Qué se hizo.** Pantalla nueva `apps/cliente/src/app/wallet.tsx` (textos en `wallet/resumenWallet.ts`): Saldo Divoox, cuánto es regalo, cuándo vence (fecha en la hora del teléfono, igual que el aviso) y los movimientos; las tarjetas de regalo solo donde están encendidas. Las seis pestañas «wallet» y el banner «billetera» van a `/wallet`. «Tarjetas de regalo» apagada pasa al Wallet: nunca «muy pronto».
- **Candado.** `apps/cliente/src/wallet/resumenWallet.test.ts`. Rojo: volver a mandar la pestaña a `/gift-cards` o el texto «muy pronto» → fallan dos.
- **Qué NO tocar.** No volver a llevar Wallet a «Tarjetas de regalo»; no mostrar fechas del saldo en UTC.
