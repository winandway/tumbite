# Global · ensayo local del 22 de diciembre de 2026

Base de trabajo b6bca7f72b. Sin tráfico externo, acceso a cuentas, secretos reales ni cambios publicados.

## C-GLOBAL-SALUD-ENSAYO

El Worker de ensayo devolvía 204 aun con la base ausente o sin versión identificada. Solo comprobaba la configuración del canal. Dos pruebas fallaron antes del cambio. En global.worker.ts la consulta de salud ahora comprueba la versión 1 del destino divoox-global-pruebas, las cuatro filas de servicio, las diez tablas requeridas y los tres disparadores. Un fallo da 503 sin texto ni datos internos. Se conserva el rechazo a otros entornos y la comprobación no habilita servicios. La primera revisión que contiene el arreglo se encuentra con git log --diff-filter=A -- apps/servidor/src/piloto/global.worker.test.ts.

## Evidencia reproducible

Ejecutar con Vitest los archivos global.worker, servidores, canal, estado, pasaporte, internacional, transporte y recorrido, todos terminados en .test.ts en apps/servidor/src/piloto. Pasaron 42 pruebas en ocho archivos. ESLint sin avisos en los dos archivos del Worker. La prueba elimina y restaura el disparador de revisión en memoria y comprueba que desactivar una identidad incrementa su revisión. Mantener el control de revocación, la vigencia, la separación de destinos y la comprobación de un solo uso.

En una comprobación independiente con SQLite en memoria se cargó global-pruebas.sql, se agregó una identidad sintética con residencia de ensayo, se hizo copia con backup y se modificó el original. La restauración en una tercera base conservó residencia y revisión originales, 10 tablas, siete índices explícitos, tres disparadores y los cuatro servicios desactivados. Integridad correcta y cero conflictos de claves foráneas. No se ensayó recuperación de cuentas reales.

## Pendiente externo

La conexión Global–Colombia se ejecutó con transporte inyectado y doble validación. Falta verificar en Cloudflare la versión desplegada, GET de salud, recorrido autorizado con cuenta sintética, caducidad y recuperación de una copia independiente, latencia y cuota. El 204 solo acredita la comprobación de estructura. Antes de restablecer el acceso tras una recuperación hay que conciliar revocaciones posteriores al respaldo para evitar que una sesión anterior recupere validez.
