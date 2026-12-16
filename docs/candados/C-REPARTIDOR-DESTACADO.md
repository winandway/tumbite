## C-REPARTIDOR-DESTACADO (29 oct 2026) — todos los países

- **Qué faltaba:** las métricas del repartidor no daban ningún beneficio (DoorDash tiene «Top Dasher»).
- **Arreglo:** `requisitosDestacado` (`packages/compartido/src/destacado.ts`: 4,7 estrellas, 70 % de aceptación, 95 % completados, 100 entregas en 30 días, 200 en total). `metricasRepartidor` y `evaluarDestacado` (`apps/servidor/src/rutas/repartidorGrandes.ts`) guardan `repartidores.destacado` (vía COLUMNAS) al abrir Calificaciones y al conectarse. En `repartirOfertas`, a igual distancia: primero quien está en turno, después el destacado. App Driver: tarjeta «Repartidor destacado» con cada requisito en Calificaciones. Nadie se desactiva por no cumplir. Docs: guía «top-driver».
- **Pruebas:** `compartido/destacado.test.ts`; «C-REPARTIDOR-DESTACADO» en `rutas/operacion.test.ts`.
