## C-TIENDAS-COMPRA · Comprar en una tienda con el circuito de siempre (28 oct 2026)

- **País:** todos. `POST /datos/pedidos` mira `tipo_comercio`: en una tienda las líneas salen de `lineasDeTienda` (`apps/servidor/src/rutas/tiendas.ts`), nunca de la app. Precio de la oferta o el rebajado; agotados fuera (409); lo pesable al peso estimado (`precioEstimado`) y marcado `pesable`; alcohol y tabaco con `requiereEdad`; cada línea con `sustitucion` (reembolsar por defecto, similar o contactar). Todo lo demás (pago, repartidor, «falta un producto» con reembolso) es el de comida.
- **Regla de dinero:** «uno parecido» se entrega SIN cobrar de más; el cobro nunca sube después de pagar. Lo que falta o pesa menos se devuelve con «falta un producto».
- **La tienda lo ve:** `notaSustitucion` en el panel (`Pedidos.tsx`) y en la app del restaurante (`Inicio.tsx`).
- **Prueba:** `tiendasVitrina.test.ts` (rojo comprobado quitando la sustitución de las líneas) y `packages/compartido/src/tiendas.test.ts`.
