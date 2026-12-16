## C-PAQUETE-MARGEN · el peso se avisa antes de que frene una publicación (12 dic 2026) — todos los países · revisor de paquetes

- **Qué pasaba:** el paquete publicado pesa 111,6 MB de 112 y las páginas 29,2 MB de 30. Nadie lo ve hasta que una tanda de guías lo pasa y frena la publicación (octavo tren).
- **Qué se hizo:** `scripts/verificar-paquete.mjs` dice el peso siempre y, con menos de 5 % de margen, deja un aviso amarillo en la verificación de la rama. No sube ni baja ningún tope y no frena nada.
- **Prueba (vista en rojo):** `apps/servidor/src/publicacion.test.ts`, describe C-PAQUETE-MARGEN.
- **La salida de raíz** (propuesta, sin construir): `docs/CICD-SIN-FILA.md`, sección «El peso del paquete».
