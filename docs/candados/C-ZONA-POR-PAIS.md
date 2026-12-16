## C-ZONA-POR-PAIS — una ciudad nueva nace con la moneda y la hora de su país (19 nov 2026) — todos los países

- **Qué pasaba:** el formulario «Zonas» creaba cualquier ciudad en dólares y con hora de Nueva York: una ciudad de Perú habría cobrado en dólares.
- **Arreglo:** `apps/servidor/src/zonaPorPais.ts`: la moneda y la zona horaria salen del país; editar una ciudad no le cambia la moneda. `AdminZonas.tsx` manda el país.
- **Cómo se comprueba:** `motoPeru.test.ts` («una ciudad nueva de Perú nace en soles con hora de Lima»).
