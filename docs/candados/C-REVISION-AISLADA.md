## C-REVISION-AISLADA · El restaurante de revisión de las tiendas no se vende a clientes reales (30 nov 2026, expediente de Apple, Gerencia) — todos los países · servidor

> **REEMPLAZADO el 11 dic 2026 por C-REVISOR-SIN-TRATO-ESPECIAL.** Ya no rige; queda como historia.

- **Qué se rompió:** «Divoox Review Kitchen» (marca `revision_sin_senal = 1`) sale abierto las 24 horas, sin pausa por falta de señal, para cualquier cliente cerca de Novi. Si la app de clientes se aprueba y se publica sola, un cliente real podía pagar un pedido que ninguna cocina prepara.
- **Causa real:** el catálogo y la creación de pedidos no miraban quién pedía; la marca solo quitaba la pausa.
- **Qué se hizo:** `apps/servidor/src/revisionAislada.ts`. Sin cuenta (explorar) y con cuenta de revisión se ve igual que antes; con una cuenta normal no sale en `GET /datos/restaurantes` y `POST /datos/pedidos` responde 409 antes de llamar a Stripe.
- **Cómo se comprueba:** `revisionAislada.test.ts` (rojo comprobado quitando el cambio de `catalogo.ts` y `pedidos.ts`).
- **Qué NO tocar:** no esconder la cocina a quien entra SIN cuenta: el revisor de la app de clientes explora así. Es un trato distinto por cuenta: va declarado en las notas para Apple y Google.
