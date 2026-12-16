## C-OPERACION-MAPA-PEDIDOS — el mapa de la ciudad enseña dónde piden (6 dic 2026, Richard) — todos los países

- **Pedido:** Richard quería en «Operación de ciudad» ver dónde están los conductores y dónde están pidiendo carreras.
- **Qué se hizo:** la misma lectura de los pedidos de hoy (una sola consulta, por la llave primaria del viaje) trae el punto de recogida. `puntosDePedidos` (servidor) lo redondea a tres decimales (unos cien metros: se ve la parte de la ciudad, no la puerta del cliente) y junta los del mismo sitio y tipo en una marca con su número; máximo 300. Solo llega con el permiso de ubicación en vivo. En el panel, `marcasDelMapa` pinta al conductor con el isotipo y cada pedido con su color: verde atendido, ámbar buscando, rojo oscuro sin conductor, gris cancelado. La leyenda nombra solo lo que aparece.
- **Cómo comprobar:** `npx vitest run apps/servidor/src/rutas/operacionCiudad.test.ts apps/panel/src/panel/OperacionCiudad.test.tsx`.
- **No tocar:** el redondeo (privacidad del cliente) ni la lectura única (presupuesto de lecturas).
