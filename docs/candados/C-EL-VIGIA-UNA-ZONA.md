## C-EL-VIGIA-UNA-ZONA · Una sola zona de pruebas en El Vigía para todos los servicios (14 nov 2026) — Venezuela

- **Qué se rompió:** la integración dejó dos ciudades de pruebas en El Vigía: Comida en `VE-MER-ELVIGIA` y Carro/Moto en `VE-VIG-CENTRO` (otro centro, 8.6194, -71.6573). El botón «Usar El Vigía» del panel sembraba una segunda zona en el mismo lugar.
- **Cómo funciona:** `CIUDAD_EL_VIGIA` (compartido, `perfilPasajeros.ts`) es la MISMA constante que `CIUDAD_PRUEBAS_EL_VIGIA` (`comidaVenezuela.ts`): `VE-MER-ELVIGIA`, centro 8.6219, -71.6506, radio 15 km, dólares. El panel tiene un solo botón «Usar El Vigía» para cualquier servicio. Guiones, simulador y capturas ya usaban esa zona. Si en algún sitio quedó sembrada `VE-VIG-CENTRO`, no se borra (es un dato), solo deja de crearse.
- **Prueba:** `packages/compartido/src/zonaElVigiaUnica.test.ts` (en rojo antes del cambio) y `SuperMoto.test.tsx` («C-CARRO-TARIFA-VE» espera `VE-MER-ELVIGIA`).
- **No tocar:** no volver a definir otra zona de El Vigía; cualquier servicio nuevo usa `CIUDAD_EL_VIGIA`.
