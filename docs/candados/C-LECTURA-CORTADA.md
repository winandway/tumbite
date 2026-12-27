## C-LECTURA-CORTADA · una lectura que llega cortada se repite; nunca se entrega vacía (27 dic 2026) — todos los países

- **Qué se rompió:** la app de clientes 0.1.106 anotó «Cannot read property 'viajes' of null» (27 dic, 12:03 p. m. de Michigan). Una sola vez.
- **Causa:** `packages/compartido/src/api.ts` convertía en `null` cualquier respuesta que no se pudiera leer, y con estado 200 la entregaba como buena. «Mis viajes» la usa mientras dibuja, así que la pantalla se cae. Es el único sitio de la app que lee «viajes» sin red de seguridad. El aviso no trae la pantalla: que ese caso fue una respuesta cortada es lo que dice el código, no algo que se vio en el teléfono.
- **Arreglo:** una lectura (GET) con estado bueno y contenido ilegible cuenta como falla de red: se repite una vez y, si sigue igual, dice «Sin conexión». Vale para las tres apps y la web. Un envío sigue igual: el servidor ya lo hizo, y decir que falló invita a repetirlo.
- **Candado:** `packages/compartido/src/api.test.ts` (tres pruebas «cortada»).
- **NO tocar:** no volver a entregar `null` en una lectura buena; no repetir envíos.
