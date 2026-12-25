## C-PAIS-SIN-PERFIL-NO-ABRE-VIAJES · un país sin perfil propio no abre una ciudad de viajes (24 dic 2026, Richard: arquitectura internacional) — todos los países · servidor

- **Qué se rompió:** nada en producción (solo hay zonas de Venezuela y Estados Unidos). En el ensayo, Santa Marta se pudo abrir sin que Colombia tuviera perfil: el servidor usó las reglas de Estados Unidos sin avisar.
- **Causa real:** `perfilPasajeros(pais)` devuelve el perfil de Estados Unidos como relleno y la ruta que abre ciudades no distinguía un perfil propio de un relleno.
- **Qué se hizo:** `tienePerfilPasajerosPropio` en `packages/compartido/src/perfilPasajeros.ts`; la ruta `POST /datos/admin/viajes/ciudades` responde 422 (campo `zona`) si el país no tiene perfil propio, antes de escribir nada.
- **Cómo comprobar (vista en ROJO antes del arreglo):** `apps/servidor/src/rutas/viajeSantaMarta.test.ts`, «un país sin perfil propio no abre una ciudad de viajes aunque llegue con tarifa». Antes respondía 201 y creaba la zona.
- **Qué NO tocar:** un país nuevo entra primero con su perfil (medios de pago, papeles, placa, moneda), salido de su estudio de mercado. No quitar el freno para abrir «rápido».
