## C-PANICO-ALERTAS-ZONA · cada pánico de la ciudad le llega a quien lo atiende, solo con su consentimiento (16 dic 2026, Richard por Gerencia) — todos los países · servidor, panel del Gerente, WhatsApp

- **Qué se rompió:** el pánico de un viaje le llegaba al equipo central y a «la persona responsable de la zona» con su teléfono guardado, pero el Gerente de Zona y su equipo no se enteraban por su cuenta. En Valencia el Gerente de Zona funciona como socio y quienes operan son sus dos Gerentes de Operaciones: ellos tienen que tener todos los datos. No había plantilla de WhatsApp de pánico ni forma de saber a quién se avisó.
- **Causa real:** el aviso de zona iba por la persona responsable, no por quién atiende los pánicos (el permiso panico.zona), y sin el consentimiento de cada persona no se puede usar su número (C-PANICO-ZONA).
- **Qué se hizo:**
  - Dos tablas nuevas (CREATE IF NOT EXISTS): panico_alertas_zona (el interruptor de cada persona: gerente u operaciones, activo, correo, aceptado_en) y panico_avisos (a quién, por qué canal, estado y motivo de cada aviso).
  - Servidor (apps/servidor/src/panicoAlertasZona.ts): en un pánico NUEVO (los toques repetidos no avisan, C-PANICO-PREGUNTA) se avisa a cada persona de la ciudad con panico.zona Y su interruptor encendido: su panel, WhatsApp (plantilla de utilidad divoox_panico_zona, es y en_US, enviada a Meta el 16 dic, PENDING), SMS (con el tope por persona C-PANICO-SMS-POR-PERSONA y el tope diario) y correo (indispensable). Corre en segundo plano (waitUntil): la app marca a emergencias sin esperarlo. Mientras Meta no apruebe la plantilla, el WhatsApp queda «omitido: plantilla_no_aprobada» y salen SMS y correo. El aviso de entrega de Meta sube el WhatsApp a entregado y leído.
  - El mensaje lleva solo: ciudad, nombre de pila, pasajero o conductor, la hora local y el enlace al caso (?vista=panico abre la pestaña). Nada de celular, ubicación ni montos.
  - Panel del Gerente: interruptor «Recibir alertas de pánico de mi zona» con confirmación expresa (el servidor exige confirmo: true y el permiso). Aviso al entrar a quien tiene el permiso y no las activó; al Gerente de Zona, si nadie de su ciudad las recibe, se le dice y se le explica que elige a quién pasándole el permiso en «Operaciones». El Gerente ve quién las recibe. La pestaña «Pánico» lleva la insignia con los pánicos abiertos.
  - La tarjeta del caso (superadmin y Gerente) muestra «A quién se avisó»: persona, canal y estado (enviado, le llegó, lo leyó, no salió, no se mandó y por qué), en la misma lectura de la lista.
  - El equipo central sigue recibiendo SIEMPRE el pánico (C-PANICO-CENTRAL): esto se suma.
- **Cómo comprobar (vista en ROJO antes del arreglo):**
  - `npx vitest run --project servidor apps/servidor/src/rutas/panicoAlertasZona.test.ts`. Rojo visto el 16 dic: quitando el requisito del interruptor (consentimiento) fallan «nunca sin su consentimiento» y «con su consentimiento le llega…».
  - `npx vitest run --project panel apps/panel/src/agente/AlertasPanico.test.tsx`: encender pide confirmar; sin permiso no hay interruptor; el aviso de la entrada.
  - Estado de la plantilla en Meta: `node scripts/whatsapp/enviar-avisos-a-meta.mjs --solo divoox_panico_zona --estado`.
- **Qué NO tocar:**
  - Nunca se avisa a nadie sin su interruptor encendido por ÉL MISMO (ni el superadmin ni el Gerente de Zona lo encienden por otro). Al Gerente de Zona tampoco: solo si él lo activa.
  - Los avisos van por el permiso panico.zona de la ciudad, no por fuerza al Gerente de Zona.
  - Un caso = un aviso por persona: la unión de toques va antes de avisar.
  - El nombre de la plantilla (divoox_panico_zona) y sus cuatro variables más el botón: si cambia el texto, se crea `_v2`.

- **La política de privacidad lo dice (C-PANICO-PRIVACIDAD, auditor de tiendas, 16 dic 2026):** quien da datos de una persona a los Gerentes exige que «Emergencias» de la política (es y en, apps/panel/src/sitio/legales.ts) diga quiénes los ven y cuáles, y que cada «nunca ve» del Gerente lleve su excepción. Prueba en legales.test.tsx, vista en rojo. Qué NO tocar: si la pestaña «Pánico» entrega un dato nuevo, se agrega a ese párrafo en el mismo cambio; panico.zona no se enciende a nadie mientras la política en vivo no lo diga.
