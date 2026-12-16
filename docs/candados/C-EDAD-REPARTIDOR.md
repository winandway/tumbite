## C-EDAD-REPARTIDOR (2 nov 2026, bloque G, punto G3) — EE. UU.

- **Qué faltaba:** la edad del repartidor era 18 fija en todos lados; DoorDash pide 19 en Florida y Texas y 21 en California, y Uber 19 en moto o carro (estudios de Richard, E2 p.3).
- **Qué se hizo:** `packages/compartido/src/edadRepartidor.ts` (`edadMinimaRepartidor`, `estadoEeuuDeZona`, `edadEnAnios`; manda la mayor regla; fuera de EE. UU., 18). En `apps/servidor/src/rutas/kyc.ts`, al aprobar la verificación de un repartidor (`PATCH /datos/admin/kyc/:id`), si tiene fecha de nacimiento y no alcanza la edad de su zona y su vehículo, responde 409 con el motivo («Esta persona tiene 18 años; para repartir en FL hacen falta 19.»). El motor de verificación recibe `edadMinima` en vez de 18. Interruptor: `config.edad_repartidor_por_estado = '0'` vuelve a la regla de 18.
- **Pruebas:** `edadRepartidor.test.ts` (5) y «G3» en `kyc.test.ts` (3), en rojo sin la comprobación.
- **Qué NO tocar:** la zona manda el estado (`US-FL-…`); sin fecha de nacimiento la revisa el equipo con el documento.
