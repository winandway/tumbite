## C-METODOS-PAGO-POR-ZONA · Una ciudad puede apagar una forma de pago de su país en los viajes (26 dic 2026, Richard por Gerencia) — todos los países

- **Qué pasaba:** las formas de pago de un viaje salían solo del perfil del país (`perfilPasajeros`). En Estados Unidos, efectivo y tarjeta, siempre las dos. No había cómo abrir una ciudad solo con efectivo mientras la tarjeta no estuviera probada de punta a punta allí (caso: Carro en Novi).
- **Qué se hizo:**
  - Tabla `metodos_pago_zona` (ciudad, forma de pago, encendida o no, quién y cuándo). Solo guarda cambios: una ciudad sin filas cobra como su país, igual que antes.
  - Servidor: `apps/servidor/src/metodosPagoZona.ts`. `metodosPagoDeZona(db, zona)` devuelve las del país menos las apagadas en la ciudad. Se usa en los tres puntos donde antes se leía el perfil: la cotización (lista y disponibilidad), el pedido del viaje y los viajes fijos (`rutas/viajesPasajero.ts`, `rutas/viajesFijos.ts`).
  - Rutas del equipo: `GET` y `PUT /datos/admin/zonas/:id/metodos-pago` (permisos `config.ver` y `config.editar`). Cada cambio queda en `auditoria_admin` con la acción `zona.metodo_pago`.
  - Panel: `apps/panel/src/panel/MetodosPagoZona.tsx`, dentro de la ficha de cada zona en «Zonas» (configuración, no menú del día).
  - Ayuda interna: guía `zone-payment-methods` (`apps/servidor/src/ayudaInterna/metodosPagoZona.ts`), con captura por idioma (`scripts/docs/capturas-metodos-pago-zona.mjs`).
- **Reglas que cuida:** una ciudad nunca suma una forma de pago que su país no tiene (422); nunca queda sin ninguna (409, y si los datos quedaran así, vale lo del país); otra ciudad no cambia; el Saldo Divoox sigue su propia regla de país.
- **Cómo se comprueba:** `npx vitest run apps/servidor/src/metodosPagoZona.test.ts apps/panel/src/panel/MetodosPagoZona.test.tsx`. Comprobado en rojo: si el pedido vuelve a leer solo el perfil del país, «con la tarjeta apagada… no se acepta al pedir» falla.
- **Qué NO tocar:** no volver a leer `perfilPasajeros(...).metodosPago` para decidir qué se ofrece o se acepta en un viaje; se pasa siempre por `metodosPagoDeZona`. No usar este interruptor para abrir una ciudad: abrir un servicio sigue en «Países y servicios» con sus compuertas.
- **Qué no cubre:** la página pública de ciudades (`apps/panel/src/sitio/ciudadesPublicas.ts`, módulo congelado de la web) sigue diciendo las formas de pago del país. Si una ciudad pública abre con una apagada, ese texto necesita la firma de Richard para la web.
