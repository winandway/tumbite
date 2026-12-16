## C-DEPLOY-DICE-SU-VERSION y la columna de más de la lista de espera (3 dic 2026) — todos los países

- **Qué pasó.**
  - Al limpiar las columnas de la lista de espera quedó `lista_espera.avisado_en` en el CREATE de `schema.sql`, sin estar en COLUMNAS.
  - Las bases que ya tenían la tabla nunca la recibieron. La salud de pruebas dio «esquema: error» (503) y el semáforo de pruebas frenó toda publicación: producción quedó protegida en 856ff60.
  - Además, la rama yapanel-build decía «deploy: 227d853» y llevaba 856ff60 adentro. El mensaje del despliegue usaba la punta de main al arrancar, no la versión compilada, y eso hizo creer que un despliegue viejo había pisado al nuevo. No pasó: cada despliegue llevaba lo que verificó.
- **Arreglo.**
  - La columna llega con su migración en COLUMNAS (lo subió divoox-regalo-5usd en dfc6b93abc).
  - Los dos despliegues (pruebas y producción) dicen `deploy: <versión compilada>`.
- **Candado.** `apps/servidor/src/despliegueDiceSuVersion.test.ts`: los dos mensajes del despliegue, y cada columna de lista_espera agregada después de crearla está en COLUMNAS. Comprobado en ROJO.
- **Qué NO tocar.** Una columna nueva en una tabla que ya existe va SIEMPRE en COLUMNAS, nunca solo en el CREATE.
