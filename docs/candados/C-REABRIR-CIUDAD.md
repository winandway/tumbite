## C-REABRIR-CIUDAD · una ciudad apagada se vuelve a abrir sin error (7 dic 2026) — todos los países

- **Qué se rompió:** volver a abrir una ciudad que estaba apagada (abrir Moto o Carro, abrir Comida, o encenderla en «Zonas») respondía error del servidor.
- **Causa real:** las tres rutas escribían la ciudad con un «insertar o actualizar» en una sola orden. En SQLite esa orden anula el «ignorar duplicados» del disparador `zonas_catalogo_activa`, que al pasar de apagada a encendida vuelve a insertar el catálogo en `servicios_zona`: chocaba con las filas que ya estaban.
- **Qué se hizo:** en `viajesPasajero.ts`, `comidaCiudad.ts` y `zonas.ts`, primero se crea la ciudad si no existe y después se actualiza aparte (dos órdenes en un lote); si la actualización no tocó ninguna fila, error claro («No pudimos guardar la ciudad»).
- **Cómo comprobar:** `apps/servidor/src/reabrirCiudad.test.ts` (tres pruebas, en rojo con el código anterior).
- **Qué NO tocar:** no volver a escribir ciudades con `INSERT … ON CONFLICT DO UPDATE` mientras exista ese disparador.
