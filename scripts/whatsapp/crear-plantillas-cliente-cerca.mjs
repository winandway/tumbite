// C-SIN-CONDUCTORES-CERCA (6 dic 2026, orden de Richard por Gerencia): CREA en Meta las plantillas
// de UTILIDAD del llamado «cliente cerca», firmadas por Camila (nunca «asistente virtual»).
// {{1}} = km aproximados. La segunda es para el instalador viejo de Driver (lleva el enlace a Play).
// No manda ningún mensaje. El mismo texto vive en whatsappPlantillasAvisos.ts (rama
// fase-sin-conductores-cerca): si cambia, se crea `_v2`.
// Uso: node scripts/whatsapp/crear-plantillas-cliente-cerca.mjs [--enviar]
import { credenciales, errorEnPalabras, meta } from './meta-comun.mjs';

const PLAY = 'https://play.google.com/store/apps/details?id=com.windoce.tumbite.driver';
export const CLIENTE_CERCA = [
  {
    nombre: 'divoox_driver_cliente_cerca',
    es: 'Camila de Divoox: hay un cliente esperando un viaje cerca de ti, a unos {{1}} km. Abre Divoox Driver y conéctate para recibirlo.',
    en_US:
      'Camila from Divoox: a rider is waiting for a trip near you, about {{1}} km away. Open Divoox Driver and go online to get it.',
  },
  {
    nombre: 'divoox_driver_cliente_cerca_actualiza',
    es: `Camila de Divoox: hay un cliente esperando un viaje cerca de ti, a unos {{1}} km. Abre Divoox Driver y conéctate para recibirlo. Actualiza Divoox Driver desde Play Store para recibir los viajes aunque la app esté cerrada: ${PLAY}`,
    en_US: `Camila from Divoox: a rider is waiting for a trip near you, about {{1}} km away. Open Divoox Driver and go online to get it. Update Divoox Driver from the Play Store to get trips even when the app is closed: ${PLAY}`,
  },
];

if (import.meta.url === `file://${process.argv[1]}`) await crear();

async function crear() {
  const { token, waba } = credenciales();
  const enviar = process.argv.includes('--enviar');
  const r = await meta(
    `${waba}/message_templates?fields=name,language,status,rejected_reason&limit=200`,
    { token },
  );
  if (!r.ok) throw new Error(errorEnPalabras(r));
  for (const p of CLIENTE_CERCA)
    for (const idioma of ['es', 'en_US']) {
      const ya = (r.datos?.data ?? []).find((t) => t.name === p.nombre && t.language === idioma);
      if (ya) {
        console.log(`${p.nombre} (${idioma}): ${ya.status}`);
        continue;
      }
      const cuerpo = {
        name: p.nombre,
        language: idioma,
        category: 'UTILITY',
        parameter_format: 'positional',
        components: [
          { type: 'BODY', text: idioma === 'es' ? p.es : p.en_US, example: { body_text: [['2']] } },
        ],
      };
      if (!enviar) {
        console.log(`${p.nombre} (${idioma}): sin crear`, JSON.stringify(cuerpo));
        continue;
      }
      const c = await meta(`${waba}/message_templates`, { token, metodo: 'POST', cuerpo });
      console.log(
        `${p.nombre} (${idioma}): ${c.ok ? `creada, ${c.datos?.status ?? '?'}` : errorEnPalabras(c)}`,
      );
    }
}
