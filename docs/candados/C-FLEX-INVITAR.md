## C-FLEX-INVITAR y llamada «ya llega» (31 oct 2026, LG5) — todos los países

- **Invitación:** al crear un envío (uno o en lote), si quien recibe no tiene cuenta, se le manda UNA vez un SMS (Twilio) y un correo (si lo dieron) con el número de seguimiento y el enlace `/track/<código>` (en inglés si la empresa es de EE. UU., en español si no). `invitarDestinatarios` en `flex/avisosFlex.ts`; clave `d:invitacion:<envío>` en `flex_avisos`.
- **Llamada:** el aviso «ya llega» también llama con voz al teléfono de quien recibe, una vez por envío (`llamarConVoz` en `sms.ts`).
- **Se encienden solos** cuando el sitio tenga `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` y `TWILIO_FROM`. Sin ellas no hace nada ni falla.
- **Costo:** un SMS a Venezuela cuesta unos 0,23 USD; se manda uno solo por envío y solo a quien no tiene la app.
- **Prueba:** `apps/servidor/src/flex/invitar.test.ts` (comprobada en rojo).
