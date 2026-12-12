import { NOMBRE_PROMO_FUNDADOR } from '@tumbite/compartido';

/**
 * C-PROMO-CONDUCTOR-FUNDADOR (11 dic 2026, Richard por Gerencia) — «El Aguinaldo Divoox» en Divoox
 * Driver (el nombre vive en `NOMBRE_PROMO_FUNDADOR`). Se llama «Conductor Fundador», NUNCA «socio».
 * Las condiciones se dicen claras ANTES de apuntarse: cupos limitados, hasta 20 carreras invitadas,
 * no puede salirse, no sabrá cuál es la invitada y qué pasa en la fecha tope si no llegó a 20.
 */
type Condiciones = {
  monto: string;
  carrerasMax: number;
  topeDiario: number;
  puntos: number;
  dias: number;
  fechaTope: string | null;
};

export const TEXTOS_FUNDADOR = {
  es: {
    titulo: 'Conductor Fundador',
    promo: NOMBRE_PROMO_FUNDADOR.es as string,
    invitacion: (cupos: number) =>
      `Invita la primera carrera de los clientes nuevos de tu ciudad, gana tu título y recibe tu aguinaldo. Quedan ${cupos} ${cupos === 1 ? 'cupo' : 'cupos'}.`,
    lleno: 'Los cupos de Conductor Fundador de tu ciudad ya se llenaron.',
    quiero: 'Quiero ser Conductor Fundador',
    condicionesTitulo: 'Antes de apuntarte, lee esto',
    condiciones: (c: Condiciones) => [
      `Invitas la primera carrera de clientes nuevos, hasta ${c.monto} cada una. Si cuesta más, el cliente te paga la diferencia en mano.`,
      `Recibes como máximo ${c.carrerasMax} carreras invitadas en total y ${c.topeDiario} por día.`,
      'No sabrás cuál carrera es la invitada: llega como cualquier otra.',
      'Una vez apuntado, no podrás salirte del programa.',
      `Por cada carrera invitada ganas ${c.puntos} puntos. Desde la primera, tu perfil muestra «Conductor Fundador · Inicio».`,
      `Al completar tus ${c.carrerasMax} subes a Conductor Fundador Bronce y recibes tu aguinaldo: ${c.dias} días sin que Divoox te cobre nada (una sola vez).`,
      c.fechaTope
        ? `La promoción termina el ${c.fechaTope}, o antes si todos los cupos completan sus carreras. Si para entonces no llegaste a ${c.carrerasMax}, conservas tu título de Conductor Fundador y tus puntos, pero los ${c.dias} días sin cobro son solo para quien completa las ${c.carrerasMax}.`
        : `Si la promoción termina antes de que llegues a ${c.carrerasMax}, conservas tu título y tus puntos, pero los ${c.dias} días sin cobro son solo para quien completa las ${c.carrerasMax}.`,
      'En la parte invitada de la carrera, Divoox no te cobra comisión.',
    ],
    acepto: 'Acepto y me apunto',
    ahoraNo: 'Ahora no',
    apuntado: 'Ya eres parte del programa Conductor Fundador',
    nivel: {
      ninguno: 'Apuntado',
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
    invitacion: (cupos: number) =>
      `Treat new customers in your city to their first ride, earn your title and get your aguinaldo (a December gift). ${cupos} ${cupos === 1 ? 'spot' : 'spots'} left.`,
    lleno: 'All Founding Driver spots in your city are taken.',
    quiero: 'I want to be a Founding Driver',
    condicionesTitulo: 'Before you join, read this',
    condiciones: (c: Condiciones) => [
      `You treat new customers to their first ride, up to ${c.monto} each. If it costs more, the customer pays you the difference in hand.`,
      `You get at most ${c.carrerasMax} treated rides in total and ${c.topeDiario} per day.`,
      'You won’t know which ride is the treated one: it comes in like any other.',
      'Once you join, you can’t leave the program.',
      `Each treated ride earns you ${c.puntos} points. From the first one, your profile shows “Founding Driver · Starter”.`,
      `When you complete your ${c.carrerasMax}, you move up to Founding Driver Bronze and get your aguinaldo: ${c.dias} days with no Divoox fees (once).`,
      c.fechaTope
        ? `The promotion ends on ${c.fechaTope}, or earlier if every spot completes its rides. If you haven’t reached ${c.carrerasMax} by then, you keep your Founding Driver title and your points, but the ${c.dias} fee-free days are only for those who complete all ${c.carrerasMax}.`
        : `If the promotion ends before you reach ${c.carrerasMax}, you keep your title and your points, but the ${c.dias} fee-free days are only for those who complete all ${c.carrerasMax}.`,
      'Divoox charges you no commission on the treated part of the ride.',
    ],
    acepto: 'I accept and join',
    ahoraNo: 'Not now',
    apuntado: 'You’re part of the Founding Driver program',
    nivel: {
      ninguno: 'Joined',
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
  apuntado: boolean;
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
  cuposLibres: number;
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
