## C-AGENTE-CODIGO-WHATSAPP y C-AGENTE-INSTALABLE · El agente entra con código por WhatsApp e instala su panel en el celular (30 nov 2026, Gerencia, entrega de la venta de saldo) — todos los países · servidor y panel

- Qué faltaba: el código de entrada del agente salía solo por correo, y el panel del agente no se podía agregar a la pantalla de inicio (no tenía manifiesto).
- Qué se hizo: si el agente nació de una cuenta (`usuario_id`) y tiene celular, y WhatsApp sale hoy a ese número (`canalesPara`), el código va por WhatsApp con la plantilla de códigos. Si no sale, va por correo. La respuesta dice el canal y la pantalla lo nombra. El panel enlaza `/agent/manifest.json` y las marcas de iPhone al abrir `/agent` (`apps/panel/src/agente/instalable.ts`).
- Pruebas: `apps/servidor/src/rutas/agentesCodigoWhatsapp.test.ts` (roja sin el envío) y `apps/panel/src/agente/instalable.test.ts` (roja sin el manifiesto).
- Qué NO tocar: el envío por WhatsApp se anota a la cuenta del agente (sms_enviados exige una cuenta). Un agente sin cuenta detrás sigue con el correo.
