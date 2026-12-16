## C-MONEDA-LOCAL: formato de montos por moneda (19 oct 2026)

- `formatearMonto(monto, moneda, idioma)` en `@tumbite/compartido`: USD con dos decimales, COP sin decimales, VES con dos; moneda desconocida = dólares. Prueba en `dinero.test.ts`.
- **Conectado el 19 oct junto con C-TARIFAS-PAIS** en las pantallas del cobro en mano: pago en el local y «Cobré» del repartidor, aviso de cobro del restaurante. `textoAMonto` y `montoATexto` convierten lo que se escribe a la unidad menor de cada moneda (con pesos, «12000» son 12000 pesos). El resto de las pantallas sigue en dólares porque solo Estados Unidos recibe pedidos; antes de un piloto fuera de EE. UU. se pasan todas (menú, carrito, historial, ganancias).
