## C-AGENTE-DIVOOX — el Agente Divoox paga ganancias en efectivo y vende saldo (18 nov 2026) — todos los países con prepago, apagado por ciudad

- **Qué es:** un negocio de confianza de la ciudad paga en efectivo las ganancias de los conductores (código de 6 números de un solo uso, 24 horas, monto apartado) y les vende saldo. Estudio: `docs/investigaciones-rea/2026-11-18-agente-divoox-redes-de-agentes.md`. Estado del circuito: `VERIFICAR-PAGOS.md`.
- **Por qué su cuenta NO está en `usuarios`:** el agente es un tercero que maneja dinero. Su cuenta y sus sesiones viven en tablas propias (`agentes`, `agentes_sesiones`) y su cookie (`divoox_agente`, solo en `/datos/agent`) no existe para `cargarSesion`. Así su sesión no puede abrir ninguna otra ruta, por construcción. Entra con correo y contraseña y SIEMPRE confirma con un código por correo; 12 horas como mucho, 30 minutos sin uso, una sola sesión.
- **El dinero se mueve con disparadores** (`apps/servidor/src/esquemaAgentes.ts`, creados al arrancar; NO van en `schema.sql`: el divisor de la plataforma los corta mal, candado de la Fase 3): `cobros_efectivo_aparta`, `cobros_efectivo_transicion`, `cobros_efectivo_devuelve`, `cobros_efectivo_paga`, `ventas_saldo_agente_acredita`.
- **Candados (vistos en rojo el 18 nov, uno por uno, metiendo el fallo a propósito):** `apps/servidor/src/rutas/agentes.test.ts`.
  - Pagar sin exigir fondo → rojo «sin fondo el panel no deja pagar».
  - Sesión sin el segundo paso → rojo «sin el segundo paso la sesión no sirve».
  - Código de otra ciudad → rojo «un agente solo ve los códigos de su ciudad».
  - Sin el disparador que devuelve → rojo «cancelado o vencido, el monto vuelve».
  - Vender sin tope ni búsqueda → rojo «no vende sin haber buscado al conductor».
- **Salud:** pieza `agentes` (disparadores presentes, nada en negativo, lo pagado y lo vendido cuadran con el libro, y cada cobro de los últimos tres días tiene su apartado y, si se cerró sin pagar, su devolución).
- **Revisión de calidad (19 nov):** visto bueno. De ahí salieron: repetir «Pagado» por una respuesta perdida devuelve el mismo recibo durante diez minutos (no cobra dos veces ni asusta al agente); el registro después de mover el dinero no tumba la respuesta; el aviso de fondo bajo se reintenta si no salió ningún correo; diez búsquedas de conductor sin resultado en una hora frenan al agente; el comprobante no distingue mayúsculas ni espacios; los intentos del código de entrada se cuentan en la misma sentencia; la llave de una venta solo vale para el mismo conductor y monto.
- **Presupuesto de escrituras (medido en las pruebas):** mirar no escribe (la sesión del agente toca `vista_en` una vez cada 5 minutos). Pedir el código: 2 filas. Pagar: 2 filas del dinero más 2 del registro. Vender: 3 filas del dinero más 1 del registro. El vencimiento no usa reloj: una sentencia que no escribe nada si no hay vencidos.
- **Qué NO tocar:**
  - No mover dinero del agente fuera de esas sentencias (ni «arreglar» un fondo con SQL: la salud se pone en rojo).
  - No pasar la cuenta del agente a `usuarios` ni aceptar su cookie en otras rutas.
  - No agregar claves foráneas hacia `usuarios` o `zonas` en estas tablas (suben las lecturas de cada borrado de cuenta y de cada cambio de ciudad; ver C-LECTURAS-VUELTA-RUTAS).
  - Los códigos de cobro nunca empiezan por cero: los de las guías (012 345) son de ejemplo y no existen.
  - La comisión del agente: desde el 30 nov 2026 (paquete E) se configura por ciudad y queda SIN VALOR hasta que Richard la decida (C-AGENTE-COMISION). No poner un porcentaje por defecto.
