## C-FLEX-YA-LLEGA (31 oct 2026, LG4, pedido de Richard) — todos los países

- **Qué es:** con la ruta en curso, cada vez que Driver manda su ubicación (cada 30 s), si está a menos de 800 m de la próxima parada (1,5 km si es un punto de encuentro de la vía), quien recibe (y quien sigue el número) recibe UNA vez el aviso «Tu paquete ya llega»: el nombre del conductor, la marca, el modelo, el color y la placa del vehículo, y el punto de encuentro si lo hay. `avisarYaLlega` en `flex/avisosFlex.ts`; clave única en `flex_avisos`.
- **Falta:** la llamada automática por teléfono, que necesita las claves de Twilio de Richard (LG5).
- **Prueba:** `apps/servidor/src/flex/yaLlega.test.ts` (comprobada en rojo).
