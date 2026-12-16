## C-SIN-CODIGOS-CRUDOS · Ningún código del servidor sale crudo en la ficha (Richard, 25 nov 2026) — todos los países · panel

- **Qué se veía:** «vehiculo_incompatible» y «proximamente» en la habilitación; el vehículo activo como «moto · registrado».
- **Qué se hizo:** `apps/panel/src/panel/diseno/palabras.ts`: `palabra(tabla, código)` (lo desconocido en palabras, nunca con guiones bajos), `motivoServicioEnPalabras` (todos los `MotivoSinComida` en es/en), estados y tipos de vehículo. Usado en `SuperMoto.tsx` (`enPalabras`), `RevisionConductor.tsx`, `VehiculoSinEnviar.tsx`, `SuperKycFicha.tsx`, `SuperPapeles.tsx` y `SuperFichas.tsx` (KYC, vehículos, faltas, tipo de contrato, quejas).
- **Cómo se comprueba:** `fichaConductor.test.tsx`: cada motivo en los dos idiomas sin código crudo, y un escaneo de esas pantallas que falla si aparece `?? algo.estado|motivo|tipo|clave…}`. **Visto en ROJO** con el motivo crudo.
