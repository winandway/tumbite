/**
 * C-PROMO-CONDUCTOR-FUNDADOR (11 dic 2026, Richard por Gerencia) — «Tu primera carrera va por Divoox»
 * en Divoox Driver. Se llama «Conductor Fundador», NUNCA «socio». Las condiciones se dicen claras
 * ANTES de apuntarse: invita la primera carrera de cada cliente nuevo hasta el tope, no puede salirse
 * y no sabrá cuál carrera es la invitada.
 */
export const TEXTOS_FUNDADOR = {
  es: {
    titulo: 'Conductor Fundador',
    invitacion: 'Invita la primera carrera de los clientes nuevos de tu ciudad y gana tu título.',
    quiero: 'Quiero ser Conductor Fundador',
    condicionesTitulo: 'Antes de apuntarte, lee esto',
    condiciones: (monto: string, puntos: number, bronce: number, dias: number) => [
      `Invitas la primera carrera de cada cliente nuevo, hasta ${monto}. Si cuesta más, el cliente te paga la diferencia en mano.`,
      'No sabrás cuál carrera es la invitada: llega como cualquier otra.',
      'Una vez apuntado, no podrás salirte del programa.',
      `Por cada carrera invitada ganas ${puntos} puntos. Desde la primera, tu perfil muestra «Conductor Fundador · Inicio».`,
      `Con ${bronce.toLocaleString('es-VE')} puntos subes a Conductor Fundador Bronce: perfil nuevo y ${dias} días sin que Divoox te cobre nada (una sola vez).`,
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
    puntos: (n: number, meta: number) =>
      `${n.toLocaleString('es-VE')} de ${meta.toLocaleString('es-VE')} puntos para Bronce`,
    puntosBronce: (n: number) => `${n.toLocaleString('es-VE')} puntos`,
    carreras: (n: number) => (n === 1 ? '1 carrera invitada' : `${n} carreras invitadas`),
    sinCobro: (f: string) => `Divoox no te cobra nada hasta el ${f}.`,
    // En el viaje activo.
    invitasLinea: (monto: string) => `Tú invitas ${monto} de esta carrera`,
    invitasAyuda:
      'Es la primera carrera de un cliente nuevo. Sumas tus puntos de Conductor Fundador al terminar.',
    sinCobroInvitada: 'No cobras nada en mano: esta primera carrera la invitas tú.',
  },
  en: {
    titulo: 'Founding Driver',
    invitacion: 'Treat new customers in your city to their first ride and earn your title.',
    quiero: 'I want to be a Founding Driver',
    condicionesTitulo: 'Before you join, read this',
    condiciones: (monto: string, puntos: number, bronce: number, dias: number) => [
      `You treat each new customer to their first ride, up to ${monto}. If it costs more, the customer pays you the difference in hand.`,
      'You won’t know which ride is the treated one: it comes in like any other.',
      'Once you join, you can’t leave the program.',
      `Each treated ride earns you ${puntos} points. From the first one, your profile shows “Founding Driver · Starter”.`,
      `At ${bronce.toLocaleString('en-US')} points you move up to Founding Driver Bronze: a new profile and ${dias} days with no Divoox fees (once).`,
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
    puntos: (n: number, meta: number) =>
      `${n.toLocaleString('en-US')} of ${meta.toLocaleString('en-US')} points to Bronze`,
    puntosBronce: (n: number) => `${n.toLocaleString('en-US')} points`,
    carreras: (n: number) => (n === 1 ? '1 treated ride' : `${n} treated rides`),
    sinCobro: (f: string) => `Divoox charges you nothing until ${f}.`,
    invitasLinea: (monto: string) => `You’re treating ${monto} of this ride`,
    invitasAyuda:
      'It’s a new customer’s first ride. You add your Founding Driver points when you finish.',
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
  nivel: 'ninguno' | 'inicio' | 'bronce';
  puntosBronce: number;
  puntosCarrera: number;
  montoMax: number;
  topeDiario: number;
  diasSinCobro: number;
  sinCobroHasta: string | null;
};

/** Cuánto le falta para Bronce, de 0 a 1 (Bronce = 1). */
export const avanceBronce = (e: Pick<EstadoFundador, 'puntos' | 'puntosBronce' | 'nivel'>) =>
  e.nivel === 'bronce' ? 1 : Math.max(0, Math.min(1, e.puntos / Math.max(1, e.puntosBronce)));

/** La fecha «AAAA-MM-DD HH:MM:SS» (UTC) como la lee la persona, en su día. */
export function fechaCorta(utc: string, idioma: 'es' | 'en') {
  const d = new Date(`${utc.replace(' ', 'T')}Z`);
  if (Number.isNaN(d.getTime())) return utc;
  return d.toLocaleDateString(idioma === 'en' ? 'en-US' : 'es-VE', {
    day: 'numeric',
    month: 'long',
  });
}
