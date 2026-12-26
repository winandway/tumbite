import type { NovedadConductores } from './tipo';

// Las reglas del texto están en ./tipo.ts. La clave es el nombre del archivo y no cambia nunca.
// C-CREDITO-SOLO-GRAVES: borrador para los conductores; Gerencia decide si se manda. No pide
// actualizar la app: el cambio es del servidor.
export default {
  clave: 'novedad-2026-12-26-credito-avisos',
  desde: 'Los avisos normales de un viaje ya no apagan el crédito para comisiones (26 dic 2026)',
  tituloEs: 'Tu crédito ya no se apaga por un aviso',
  cuerpoEs:
    'Si marcaste «Llegué» lejos del punto, tu pasajero se bajó antes del destino o te quedaste sin señal en un viaje, tu crédito para comisiones sigue encendido. Si lo tenías apagado por eso, ya volvió: puedes tomar carreras aunque tu saldo no alcance para la comisión.',
  tituloEn: 'Your credit no longer turns off over a notice',
  cuerpoEn:
    'If you marked “Arrived” far from the pickup, your rider got off before the drop-off or you lost signal during a ride, your credit for fees stays on. If it was off because of that, it is back: you can take rides even when your balance does not cover the fee.',
} satisfies NovedadConductores;
