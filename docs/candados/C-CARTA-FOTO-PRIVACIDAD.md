## C-CARTA-FOTO-PRIVACIDAD (14 dic 2026) — todos los países · web y Merchant

- **Qué faltaba:** el auditor de tiendas dio NO APTO a Merchant Android con el asistente porque la política de privacidad solo nombraba «Leer la foto» y «Foto de una lista de precios». No decía que «Tomar foto de la carta» manda la foto al mismo servicio de IA externo (y lee la descripción de cada plato), ni que los nombres del menú se traducen solos al inglés con un servicio externo. Google Play pide declarar también las integraciones de IA de terceros.
- **Qué se hizo:** un párrafo nuevo en español y en inglés justo después de «Fotos del catálogo», (la fecha de la política ya es el 14 de diciembre por el tren de privacidad del refrigerado). La casilla del teléfono del asistente deja el ejemplo fijo de Venezuela: ahora usa el ejemplo del país del comercio (C-CAPTURAS-POR-IDIOMA).
- **Prueba:** `apps/panel/src/sitio/legales.test.tsx` exige los dos textos y la fecha; con la política sin el párrafo falla (rojo comprobado).
- **No tocar:** la política se publica en la web ANTES de subir a Google Play cualquier versión de Merchant con la foto de la carta.
