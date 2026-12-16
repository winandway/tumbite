## C-FLEX-RETIRO · Retiro en un punto con plazo (28 oct 2026)

- **País:** todos; la cédula se exige donde el perfil la pide (Venezuela). Como la agencia de MRW: 5 días hábiles, cédula y número de seguimiento, tercero autorizado anotado, cobro al retirar, devolución al vencer.
- **Cómo funciona:** el envío guarda `entrega_tipo = 'punto'`, `punto_centro_id`, `retiro_disponible_en` y `retiro_vence`. Sin estados nuevos (la base no deja tocar el CHECK de `paquetes.estado`): el paquete está «registrado_centro» y se agregaron las transiciones registrado_centro → entregado y → devuelto. Rutas en `apps/servidor/src/flex/retiro.ts`; pantalla `RetiroEnPunto.tsx`. Lo que va a un punto no entra a una ruta a domicilio (409).
- **Prueba:** `apps/servidor/src/flex/retiro.test.ts` (rojo comprobado quitando la comparación de la cédula), `RetiroEnPunto.test.tsx`, `flexPaises.test.ts` (5 días hábiles).
- **No tocar:** nunca entregar en el mostrador sin el número de seguimiento del envío; en Venezuela, nunca con otra cédula sin marcar el tercero.
