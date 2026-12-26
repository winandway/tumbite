## C-COMERCIOS-DEL-GERENTE · El Gerente ve los comercios de su ciudad y cuáles no han subido su carta (25 dic 2026, Richard) — todos los países

- **Qué pasaba:** un comercio se registraba, se le aprobaba la cuenta y se quedaba sin un solo producto. El recordatorio automático le escribe (C-COMERCIO-SIN-CARTA), pero el Gerente de Zona, que es quien puede ir al local, no tenía cómo saber cuáles eran. El permiso «Ver los comercios de su ciudad» estaba declarado sin pantalla.
- **Qué se hizo:**
  - Servidor: `apps/servidor/src/comerciosCiudad.ts` (`leerComerciosCiudad`, `pasoDelComercio`) y la ruta `GET /datos/agent/city-businesses` (`apps/servidor/src/rutas/permisosGerente.ts`). Lleva la puerta única `exigirPermisoGerente` con `PERMISO_COMERCIOS` (`comercios.ver`). Las ciudades salen del Gerente en la base, nunca de la petición.
  - Cada comercio lleva su paso: `sin_carta` (aprobado y sin productos), `pocos` (menos de `PLATOS_PARA_EMPEZAR`), `revision`, `listo`, `pausado`. Orden: primero los que hay que ayudar y, dentro, el que lleva más días.
  - El teléfono del comercio viaja solo si la persona tiene además `registros.contacto`.
  - Panel: pestaña «Comercios» (`apps/panel/src/agente/Comercios.tsx`), montada en `Agente.tsx` solo con el permiso.
  - El permiso pasó a `construido: true` en `packages/compartido/src/permisosGerente.ts`; nace cerrado y se enciende por Gerente o por ciudad desde «Permisos de gerentes».
- **Cómo se comprueba:** `npx vitest run apps/servidor/src/comerciosCiudad.test.ts apps/panel/src/agente/Comercios.test.tsx`. Comprobado en rojo: sin la puerta del permiso, «nace cerrado» falla.
- **Qué NO tocar:** no quitar la puerta ni leer la ciudad de la petición; no mandar el teléfono sin el permiso de contacto; no mostrar cuentas de prueba, internas ni la zona de revisión de tiendas; no usar la ruta `/agent/businesses`, que ya es de la venta de saldo a comercios.
- **Si pasan de 500:** la consulta trae primero los aprobados con menos productos y más antiguos, para que el corte nunca deje fuera a los que hay que ayudar.
- **Guía pública:** sección «Comercios» del manual del Gerente de Zona (`zone-manager-businesses` en `apps/panel/src/sitio/docs/manualGerente.ts`, español e inglés), con capturas reales de `scripts/docs/capturas-comercios-gerente.mjs`. Docs está fuera del congelamiento de la web.
