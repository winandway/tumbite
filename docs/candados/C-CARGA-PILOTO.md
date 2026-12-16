## C-CARGA-PILOTO · un camión se puede habilitar y solo un camión hace aparecer Carga (11 dic 2026, orden de Richard por Gerencia) — todos los países · servidor, panel y Driver

- **Qué se rompió:** (1) Carga se ofrecía al cliente en Guayana y El Vigía sin ningún camión: contaban los autos. (2) La ficha del conductor en Verificaciones solo traía Moto y Carro: no había botón para habilitar Carga, y pasados los 30 días de plazo de papeles el camionero se quedaba sin ofertas. (3) Driver decía «estás llevando un envío» durante un flete.
- **Causa real:** «quién puede tomar Carga» miraba el tipo de vehículo (`carro`) y no la carrocería; `GET /admin/conductores/:id/pasajeros` no devolvía `carga`.
- **Qué se hizo:** `hayQuienLoTome` exige carrocería de carga; la ficha devuelve `carga` y trae el botón «Habilitar para Carga»; el carro de pasajeros solo cuenta carrocerías de pasajeros; Driver dice «carga».
- **Cómo comprobar:** `carga.test.ts`, `RevisionConductor.test.tsx` y `logica.test.ts` (C-CARGA-PILOTO), comprobadas en rojo. Punta a punta: `scripts/staging/probar-carga-venezuela.mjs`.
- **Qué NO tocar:** no volver a decidir quién carga solo por el tipo de vehículo. Un camión nunca lleva pasajeros.
- **Precios:** Valencia con lista propia desde el 11 dic (`docs/investigaciones-rea/2026-12-11-precios-flete-valencia.md`). Se cambian en «Viajes · Emergencias y tarifas».
- **Apps:** Driver 0.1.96 registra el camión pero no sabe cerrar un flete (sin foto de carga ni PIN): hasta la próxima versión, el flete se trabaja en `divoox.com/driver`.
