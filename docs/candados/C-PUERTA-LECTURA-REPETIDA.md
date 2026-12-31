## C-PUERTA-LECTURA-REPETIDA · Con el celular quieto en la puerta, la misma lectura repetida la abre (30 dic 2026, hallado por una prueba) — todos los países · servidor, entregas de comida

- **Qué se rompió:** al llegar a la puerta del cliente, Driver podía quedarse en «Confirmando tu ubicación con el GPS», aunque pide dejar el celular quieto. Se vio en una prueba del recorrido en inglés que fallaba a ratos. Sin conductores reales afectados: no hubo entregas de comida en producción en diciembre.
- **Causa real:** la puerta pide dos lecturas. Con el celular quieto, Android repite la misma lectura con más edad. El servidor compara segundos redondeados: a veces la repetida parecía anterior a la guardada y se descartaba sin contarla (desde 9fc2a30295e, 18 dic).
- **Qué se hizo:** en `recibirUbicacion` (`apps/servidor/src/rutas/operacion.ts`), la repetición del MISMO punto cuenta para los hitos de llegada y no renueva la señal. Un punto distinto y más viejo se sigue descartando.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `C-PUERTA-LECTURA-REPETIDA` en `apps/servidor/src/rutas/operacion.test.ts`.
- **Qué NO tocar:** no renovar `ubicacion_en` con una repetición (el reparto creería fresca una posición vieja). No aceptar aquí un punto distinto más viejo que la señal.
