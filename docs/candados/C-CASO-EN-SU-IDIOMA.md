## C-CASO-EN-SU-IDIOMA — el caso de ayuda toma el idioma en que se usa la app (1 nov 2026, todos los países)

- **Qué se rompía:** el título del caso («Pedido de ayuda», «Reporte de un problema») salía en el idioma guardado en la cuenta, no en el de la app: una persona que usaba la app en español veía «Help request». Lo destapó la captura de Docs.
- **Arreglo:** `POST /datos/quejas` usa la cabecera `x-idioma` de la app y, si no viene, el idioma de la cuenta. El gerente de correo responde en ese idioma.
- **Prueba:** `tickets.test.ts` → «C-CASO-EN-SU-IDIOMA» (comprobada en rojo).
