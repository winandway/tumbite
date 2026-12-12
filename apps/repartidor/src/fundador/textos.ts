import { NOMBRE_PROMO_FUNDADOR } from '@tumbite/compartido';

/**
 * C-PROMO-CONDUCTOR-FUNDADOR (11 dic 2026, Richard por Gerencia; 12 dic: el aviso con chulito) —
 * «El Aguinaldo Divoox» en Divoox Driver (el nombre vive en `NOMBRE_PROMO_FUNDADOR`). Se llama
 * «Conductor Fundador», NUNCA «socio». Richard: «tiene que salir un banner y decir lo que hay y si
 * acepta o no… que acepte con un chulito». El aviso dice lo que gana, cómo funciona (son carreras de
 * clientes, hasta 2 dólares, y Divoox no le paga dinero por ellas) y las condiciones; acepta con la
 * casilla «Quiero ser Conductor Fundador» o dice «Ahora no». Aceptado, no se sale por su cuenta: se lo
 * pide a su Gerente de Zona. Nunca promete dinero.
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
    pregunta: '¿Quieres ser Conductor Fundador de tu ciudad?',
    tituloGanas: 'Lo que ganas',
    ganas: (c: Condiciones) => [
      'El título Conductor Fundador en tu perfil, con su chulito verde que ven tus clientes, desde tu primera carrera de la promoción.',
      `${c.puntos} puntos por cada carrera de la promoción.`,
      `Al completar ${c.carrerasMax} carreras subes a Conductor Fundador Bronce.`,
      `Tu aguinaldo: ${c.dias} días sin que Divoox te cobre nada, una sola vez. Es para los primeros ${c.premios} conductores de tu ciudad que completen sus ${c.carrerasMax}.`,
      'En la parte invitada de la carrera, Divoox no te cobra comisión.',
    ],
    tituloComo: 'Cómo funciona',
    como: (c: Condiciones) =>
      `Son carreras de clientes nuevos: tú les invitas su primera carrera, hasta ${c.monto}. Si cuesta más, el cliente te paga la diferencia en mano. Divoox no te paga dinero por estas carreras.`,
    tituloCondiciones: 'Condiciones',
    condiciones: (c: Condiciones) => [
      `Recibes como máximo ${c.carrerasMax} carreras invitadas en total y ${c.topeDiario} por día.`,
      'No sabrás cuál carrera es la invitada: llega como cualquier otra.',
      c.fechaTope
        ? `La promoción termina el ${c.fechaTope}, o antes si se entregan los ${c.premios} premios Bronce. Si no completaste tus ${c.carrerasMax}, conservas tu título y tus puntos; los ${c.dias} días sin cobro son solo para quien gana su premio Bronce.`
        : `La promoción dura un tiempo limitado. Si termina antes de que completes tus ${c.carrerasMax}, conservas tu título y tus puntos; los ${c.dias} días sin cobro son solo para quien gana su premio Bronce.`,
      'Si aceptas, no puedes salirte por tu cuenta: para salir, habla con tu Gerente de Zona.',
    ],
    casilla: 'Quiero ser Conductor Fundador',
    aceptar: 'Aceptar',
    ahoraNo: 'Ahora no',
    falta: 'Marca la casilla «Quiero ser Conductor Fundador» para aceptar.',
    invitado: 'Te invitamos a ser Conductor Fundador de tu ciudad.',
    verPromo: 'Ver la promoción',
    eres: 'Ya eres Conductor Fundador',
    esperaClientes:
      'Las carreras invitadas empiezan el día que la promoción abra para los clientes de tu ciudad.',
    salir: 'Para salir del programa, habla con tu Gerente de Zona.',
    verCondiciones: 'Ver las condiciones',
    ocultarCondiciones: 'Ocultar las condiciones',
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
    pregunta: 'Do you want to be a Founding Driver in your city?',
    tituloGanas: 'What you get',
    ganas: (c: Condiciones) => [
      'The Founding Driver title on your profile, with the green check your customers see, from your first promotion ride.',
      `${c.puntos} points for each promotion ride.`,
      `When you complete ${c.carrerasMax} rides, you move up to Founding Driver Bronze.`,
      `Your aguinaldo: ${c.dias} days with no Divoox fees, once. It’s for the first ${c.premios} drivers in your city to complete their ${c.carrerasMax}.`,
      'Divoox charges you no commission on the treated part of the ride.',
    ],
    tituloComo: 'How it works',
    como: (c: Condiciones) =>
      `These are rides from new customers: you treat them to their first ride, up to ${c.monto}. If it costs more, the customer pays you the difference in hand. Divoox doesn’t pay you money for these rides.`,
    tituloCondiciones: 'Conditions',
    condiciones: (c: Condiciones) => [
      `You get at most ${c.carrerasMax} treated rides in total and ${c.topeDiario} per day.`,
      'You won’t know which ride is the treated one: it comes in like any other.',
      c.fechaTope
        ? `The promotion ends on ${c.fechaTope}, or earlier once all ${c.premios} Bronze awards are given. If you haven’t completed your ${c.carrerasMax}, you keep your title and your points; the ${c.dias} fee-free days are only for those who win a Bronze award.`
        : `The promotion runs for a limited time. If it ends before you complete your ${c.carrerasMax}, you keep your title and your points; the ${c.dias} fee-free days are only for those who win a Bronze award.`,
      'If you accept, you can’t leave on your own: to leave, talk to your Zone Manager.',
    ],
    casilla: 'I want to be a Founding Driver',
    aceptar: 'Accept',
    ahoraNo: 'Not now',
    falta: 'Check “I want to be a Founding Driver” to accept.',
    invitado: 'You’re invited to be a Founding Driver in your city.',
    verPromo: 'See the promotion',
    eres: 'You’re a Founding Driver',
    esperaClientes: 'Treated rides start the day the promotion opens to customers in your city.',
    salir: 'To leave the program, talk to your Zone Manager.',
    verCondiciones: 'See the conditions',
    ocultarCondiciones: 'Hide the conditions',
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
  /** La promoción ya corre para los clientes (llegan carreras invitadas). */
  activa: boolean;
  /** Los conductores ya la ven y pueden aceptar (invitación abierta o promoción viva). */
  abierta?: boolean;
  /** Aceptó con su chulito (y el equipo no lo sacó). */
  apuntado: boolean;
  /** La puede aceptar ahora. */
  invitacion?: boolean;
  /** El aviso se abre solo: todavía no respondió. */
  mostrarAviso?: boolean;
  respuesta?: 'acepta' | 'ahora_no' | null;
  visto?: boolean;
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
