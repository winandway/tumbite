## C-RESTAURANTE-ESTADO: «Recibiendo pedidos» de verdad, ítem de cobro real y correo al dueño (F13 y F14, 18 oct 2026)

- **Qué se rompía:** la app del restaurante y el panel decían «Recibiendo pedidos» según el botón, aunque estuviera fuera de horario o sin señal; el ítem «cobro» de la activación se marcaba con solo crear la cuenta de Stripe (sin pagos activos); al aprobar, pausar o rechazar un restaurante el dueño no recibía nada.
- **Qué se hizo:** la etiqueta usa `abiertoAhora` (verde solo si recibe de verdad; «Abierto, fuera de horario» en gris si no) en `apps/restaurante/src/Inicio.tsx` y `apps/panel/src/panel/MiRestaurante.tsx`; `PATCH /datos/mi-restaurante/abierto` devuelve `abiertoAhora`; la activación cuenta `cuentas_stripe.pagos_activos = 1`; `PATCH /datos/admin/restaurantes/:id` acepta `motivo` y manda `correoEstadoRestaurante` (es/en) al dueño en cada cambio de estado.
- **Pruebas:** `apps/servidor/src/restauranteEstado.test.ts` (3), `apps/panel/src/panel/Admin.test.tsx` («fuera de horario»).
- **Qué NO tocar:** el verde es solo para «recibiendo de verdad» (regla «lo que salió bien va en verde»); un cambio solo de plan no manda correo.
