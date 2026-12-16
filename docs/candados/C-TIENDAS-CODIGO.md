## C-TIENDAS-CODIGO · Rellenar la ficha con el código de barras (28 oct 2026)

- **Cómo funciona:** `GET /datos/mi-restaurante/productos/codigo/:codigo` consulta Open Food Facts por el servidor (base abierta ODbL, fotos CC BY-SA, se nombra la fuente en el panel), con agente propio y tope de 30 por minuto. Solo rellena lo vacío; la tienda revisa y guarda. Si Open Food Facts no responde, se dice y se escribe a mano.
- **Prueba:** `tiendasVitrina.test.ts` («rellenar con el código de barras»), con Open Food Facts simulado: las pruebas nunca le pegan al servicio real.
