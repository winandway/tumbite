## C-REGALO-ANUNCIO-VIVO · se anuncia el regalo que está encendido, no uno escrito a mano (10 dic 2026, Richard) — todos los países

- **Qué pidió:** 2 US$ a las primeras 500 cuentas nuevas de clientes en Valencia y en Maracay, y nada en las demás ciudades. Ya quedó encendido en producción con las reglas por zona y sin corte general.
- **Qué se habría roto:** sin corte general, la portada, los videos y las condiciones volvían a anunciar los 5 US$ en todas partes.
- **Cómo funciona:** `bienvenidasAbiertas` (reglas de bienvenida encendidas, con lugar en el cupo y sin corte) es la única fuente de `/datos/publico.bienvenidaCiudades` (portada y condiciones) y de lo que dice Camila. La campaña de 5 US$ solo sale si alguna ciudad regala de verdad 5 US$. La app ya muestra el monto de la regla.
- **Para cambiar ciudades o montos:** solo las reglas en Dinero → Regalos. Ningún texto se toca.
- **Prueba:** `apps/servidor/src/regaloAnuncio.test.ts`, `apps/panel/src/sitio/regaloCiudad.test.tsx` y `scripts/staging/probar-bienvenida-ciudad.mjs` (vista previa).
- **Qué NO tocar:** no escribir montos ni ciudades del regalo en los textos. Un corte general vacío NO significa «hay regalo de 5 US$».
