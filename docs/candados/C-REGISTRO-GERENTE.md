## C-REGISTRO-GERENTE · el Gerente registra conductores, Divoox aprueba (7 dic 2026) — todos los países

- **Qué es.** «Registrar conductor» en el panel del Gerente (`POST /datos/agent/drivers/register`) con la MISMA alta del equipo interno (`altaConductor` en `rutas/altaEquipo.ts`), solo en SU zona.
- **Por qué queda en revisión.** El disparador `cumplimientos_identidad_exige_kyc` solo deja aprobar una identidad a una persona admin. Con `aprobar = false` todo queda enviado: kyc «pendiente», vehículo «en_revision», documentos «pendiente», y el mensaje nunca dice «activa».
- **Cómo comprobar.** `panelGerente.test.ts` (también en rojo: sin el límite de zona registra en otra ciudad).
- **Qué NO tocar.** No darle al Gerente la aprobación directa ni bajar el disparador.
