import { NOMBRE_PROMO_FUNDADOR } from '@tumbite/compartido';

/**
 * C-PROMO-CONDUCTOR-FUNDADOR (11 dic 2026, Richard por Gerencia; 12 dic: todos participan por defecto)
 * — «El Aguinaldo Divoox» en Divoox Driver (el nombre vive en `NOMBRE_PROMO_FUNDADOR`). Se llama
 * «Conductor Fundador», NUNCA «socio». Nadie se apunta: todo conductor aprobado en Moto o Carro de la
 * ciudad ya participa, y la app se lo dice así. No hay botón para salirse: quien no quiera se lo dice
 * a su Gerente de Zona. Las condiciones están siempre a la vista («Ver las condiciones»).
 */
type Condiciones = {
  monto: string;
  carrerasMax: number;
  topeDiario: number;
  puntos: number;
  dias: number;
  premios: number;
  fechaTope: string | null;
};

export const TEXTOS_FUNDADOR = {
  es: {
    titulo: 'Conductor Fundador',
    promo: NOMBRE_PROMO_FUNDADOR.es as string,
    participas: `Ya participas en ${NOMBRE_PROMO_FUNDADOR.es as string}`,
    verCondiciones: 'Ver las condiciones',
    ocultarCondiciones: 'Ocultar las condiciones',
    condiciones: (c: Condiciones) => [
      'Participas automáticamente por ser conductor aprobado en Moto o Carro de tu ciudad: no tienes que hacer nada.',
      `Invitas la primera carrera de clientes nuevos, hasta ${c.monto} cada una. Si cuesta más, el cliente te paga la diferencia en mano.`,
      `Recibes como máximo ${c.carrerasMax} carreras invitadas en total y ${c.topeDiario} por día.`,
      'No sabrás cuál carrera es la invitada: llega como cualquier otra.',
      `Por cada carrera invitada ganas ${c.puntos} puntos. Desde la primera, tu perfil muestra «Conductor Fundador · Inicio».`,
      `Los primeros ${c.premios} conductores de tu ciudad que completen sus ${c.carrerasMax} suben a Conductor Fundador Bronce y reciben su aguinaldo: ${c.dias} días sin que Divoox les cobre nada (una sola vez).`,
      c.fechaTope
        ? `La promoción termina el ${c.fechaTope}, o antes si se entregan los ${c.premios} premios Bronce. Si para entonces no completaste tus ${c.carrerasMax}, conservas tu título de Conductor Fundador y tus puntos, pero los ${c.dias} días sin cobro son solo para quien gana su premio Bronce.`
        : `Si la promoción termina antes de que completes tus ${c.carrerasMax}, conservas tu título y tus puntos, pero los ${c.dias} días sin cobro son solo para quien gana su premio Bronce.`,
      'En la parte invitada de la carrera, Divoox no te cobra comisión.',
      'Si prefieres no participar, avísale a tu Gerente de Zona y te sacamos del programa.',
    ],
    nivel: {
      ninguno: 'Conductor Fundador',
      inicio: 'Conductor Fundador · Inicio',
      bronce: 'Conductor Fundador Bronce',
    },
    avance: (n: number, meta: number) => `${n} de ${meta} carreras invitadas para Bronce`,
    puntos: (n: number) => `${n.toLocaleString('es-VE')} puntos`,
    sinCobro: (f: string) => `Tu aguinaldo: Divoox no te cobra nada hasta el ${f}.`,
    // En el viaje activo.
    invitasLinea: (monto: string) => `Tú invitas ${monto} de esta carrera`,
    invitasAyuda:
      'Es la primera carrera de un cliente nuevo. Suma a tus carreras de Conductor Fundador al terminar.',
    sinCobroInvitada: 'No cobras nada en mano: esta primera carrera la invitas tú.',
  },
  en: {
    titulo: 'Founding Driver',
    promo: NOMBRE_PROMO_FUNDADOR.en as string,
    participas: `You’re already part of ${NOMBRE_PROMO_FUNDADOR.en as string}`,
    verCondiciones: 'See the conditions',
    ocultarCondiciones: 'Hide the conditions',
    condiciones: (c: Condiciones) => [
      'You take part automatically as an approved Moto or Car driver in your city: there’s nothing you need to do.',
      `You treat new customers to their first ride, up to ${c.monto} each. If it costs more, the customer pays you the difference in hand.`,
      `You get at most ${c.carrerasMax} treated rides in total and ${c.topeDiario} per day.`,
      'You won’t know which ride is the treated one: it comes in like any other.',
      `Each treated ride earns you ${c.puntos} points. From the first one, your profile shows “Founding Driver · Starter”.`,
      `The first ${c.premios} drivers in your city to complete their ${c.carrerasMax} move up to Founding Driver Bronze and get their aguinaldo: ${c.dias} days with no Divoox fees (once).`,
      c.fechaTope
        ? `The promotion ends on ${c.fechaTope}, or earlier once all ${c.premios} Bronze awards are given. If you haven’t completed your ${c.carrerasMax} by then, you keep your Founding Driver title and your points, but the ${c.dias} fee-free days are only for those who win a Bronze award.`
        : `If the promotion ends before you complete your ${c.carrerasMax}, you keep your title and your points, but the ${c.dias} fee-free days are only for those who win a Bronze award.`,
      'Divoox charges you no commission on the treated part of the ride.',
      'If you’d rather not take part, tell your Zone Manager and we’ll take you out of the program.',
    ],
    nivel: {
      ninguno: 'Founding Driver',
      inicio: 'Founding Driver · Starter',
      bronce: 'Founding Driver Bronze',
    },
    avance: (n: number, meta: number) => `${n} of ${meta} treated rides to Bronze`,
    puntos: (n: number) => `${n.toLocaleString('en-US')} points`,
    sinCobro: (f: string) => `Your aguinaldo: Divoox charges you nothing until ${f}.`,
    invitasLinea: (monto: string) => `You’re treating ${monto} of this ride`,
    invitasAyuda:
      'It’s a new customer’s first ride. It counts toward your Founding Driver rides when you finish.',
    sinCobroInvitada: 'Nothing to collect in hand: you’re treating this first ride.',
  },
};

export type EstadoFundador = {
  zonaId: string;
  activa: boolean;
  /** Participa ahora (todos por defecto; el nombre viene de cuando había que apuntarse). */
  apuntado: boolean;
  sacado?: boolean;
  apuntadoEn: string | null;
  puntos: number;
  carreras: number;
  hechas: number;
  nivel: 'ninguno' | 'inicio' | 'bronce';
  carrerasMax: number;
  puntosCarrera: number;
  montoMax: number;
  topeDiario: number;
  diasSinCobro: number;
  venceEn: string | null;
  premiosTope: number;
  premiosLibres: number;
  sinCobroHasta: string | null;
};

/** Cuánto le falta para Bronce, de 0 a 1 (Bronce = 1). */
export const avanceBronce = (e: Pick<EstadoFundador, 'carreras' | 'carrerasMax' | 'nivel'>) =>
  e.nivel === 'bronce' ? 1 : Math.max(0, Math.min(1, e.carreras / Math.max(1, e.carrerasMax)));

/** La fecha «AAAA-MM-DD HH:MM:SS» (UTC) como la lee la persona, en su día. */
export function fechaCorta(utc: string, idioma: 'es' | 'en') {
  const d = new Date(`${utc.replace(' ', 'T')}Z`);
  if (Number.isNaN(d.getTime())) return utc;
  return d.toLocaleDateString(idioma === 'en' ? 'en-US' : 'es-VE', {
    day: 'numeric',
    month: 'long',
  });
}
