import type { DiaSemanaRacha, LogroRacha } from '@tumbite/compartido';

/**
 * C-RACHA-DIVOOX y C-BARRA-RANGOS (14 dic 2026): los textos de Driver, en español neutro con «tú» y en
 * inglés. La racha NUNCA dice «puntos» (esos son los del rango): habla de centavos de descuento.
 * Todas las cifras llegan del servidor (la configuración de la ciudad); aquí no hay números fijos.
 */

export type RachaDriver = {
  activa: boolean;
  dias: number;
  mejor: number;
  protectores: number;
  multiplicador: number;
  semana: DiaSemanaRacha[];
  hoy: {
    minutosValidos: number;
    milicentavos: number;
    horasMeta: number;
    asegurado: boolean;
    perdidoHoy: boolean;
  };
  saldo: { centavos: number; proximoVence: string | null };
  enJuegoHasta: string | null;
  logro: { clave: LogroRacha; en: string } | null;
  reglas: {
    centavosHora: number;
    horasDia: number;
    minutosGracia: number;
    rechazoMaxPct: number;
    canjePct: number;
    venceDias: number;
    multiplicadores: { desde: number; milesimas: number }[];
    bonos: { dias: number; centavos: number }[];
  };
};

export type HistorialRachaDriver = {
  dias: {
    dia: string;
    cerrado: number;
    resultado: 'cumplido' | 'protegido' | 'roto' | null;
    minutos_validos: number;
    multiplicador: number;
    centavos: number;
    bono_centavos: number;
    perdido_en: string | null;
  }[];
  lotes: { origen: string; dia: string; centavos: number; restante: number; vence_en: string }[];
  canjes: {
    operacion_id: string;
    comision_centavos: number;
    centavos: number;
    creado_en: string;
  }[];
};

/** «4,5» / «4.5»: los centavos con un decimal (de milésimas de centavo). */
export function centavosConDecimal(milicentavos: number, idioma: 'es' | 'en') {
  const v = Math.floor(Math.max(0, milicentavos) / 100) / 10;
  return v.toLocaleString(idioma === 'en' ? 'en-US' : 'es-VE', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  });
}

/** «2 h 15 min» / «2 h 15 min». */
export function horasYMinutos(minutos: number) {
  const m = Math.max(0, Math.floor(minutos));
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (!h) return `${r} min`;
  return r ? `${h} h ${r} min` : `${h} h`;
}

const centavos = (n: number, idioma: 'es' | 'en') =>
  idioma === 'en' ? `${n}¢` : n === 1 ? '1 centavo' : `${n} centavos`;

const RACHA_ES = {
  titulo: 'Racha Divoox',
  dias: (n: number): string => (n === 1 ? 'día de racha' : 'días de racha'),
  hoyLlevas: 'Hoy llevas',
  deDescuento: 'de descuento',
  centavosPalabra: (n: string): string => (n === '1' ? 'centavo' : 'centavos'),
  horasHoy: (hecho: string, meta: number) => `Hoy: ${hecho} de ${meta} h conectado`,
  asegurado: 'Día cumplido: lo de hoy ya está guardado.',
  perdido: 'Perdiste lo de hoy al desconectarte. Lo que ganes desde ahora sí cuenta.',
  multiplicador: 'Multiplicador de hoy',
  vuelve: (reloj: string) => `Vuelve en ${reloj} o pierdes lo de hoy`,
  vuelveDetalle: 'Conéctate antes de que termine la cuenta y no pierdes nada.',
  saldo: (n: number) => `Para tus próximos viajes: ${centavos(n, 'es')} de descuento`,
  protector: 'Tienes 1 día de descanso protegido',
  verHistorial: 'Ver historial y cómo funciona',
  letras: ['D', 'L', 'M', 'M', 'J', 'V', 'S'],
  estadoDia: {
    cumplido: 'cumplido',
    protegido: 'protegido con tu día de descanso',
    roto: 'sin cumplir',
    hoy: 'hoy',
    vacio: 'sin conectarte',
  } as Record<DiaSemanaRacha['estado'], string>,
  logro: {
    multiplicador: (m: string) => ({
      titulo: `¡Subiste a ${m}!`,
      cuerpo: 'Desde hoy cada hora conectado te da más descuento. Sigue conectándote cada día.',
    }),
    bono: () => ({
      titulo: '¡Ganaste un bono de racha!',
      cuerpo: 'Ya está en tu descuento para los próximos viajes. ¡Sigue así!',
    }),
    protector: () => ({
      titulo: '¡Ganaste un día de descanso protegido!',
      cuerpo: 'Si un día no llegas a tus horas, tu racha no se pierde. Tienes uno por semana.',
    }),
  } as Record<LogroRacha, (m: string) => { titulo: string; cuerpo: string }>,
  sigue: '¡Sigue así!',
  // Historial y reglas.
  historial: 'Tu Racha Divoox',
  tuDescuento: 'Tu descuento para los próximos viajes',
  vence: (fecha: string) => `Lo más antiguo vence el ${fecha}.`,
  mejor: (n: number) => `Tu mejor racha: ${n} ${n === 1 ? 'día' : 'días'}`,
  comoFunciona: 'Cómo funciona',
  reglas: (r: RachaDriver['reglas'], mult: (m: number) => string) => [
    `Cada hora conectado en tu ciudad te da ${centavos(r.centavosHora, 'es')} de descuento, contado por minutos.`,
    `Una hora no cuenta si rechazas o dejas vencer más del ${r.rechazoMaxPct} % de las ofertas de esa hora.`,
    `Un día cuenta para tu racha con ${r.horasDia} horas conectado. Con eso, lo de hoy queda guardado.`,
    `Si te desconectas tú y no vuelves en ${r.minutosGracia} minutos, pierdes lo de ese día. Si se cae la señal, no pierdes nada.`,
    `Tu multiplicador sube con la racha: ${r.multiplicadores.map((m) => `${mult(m.milesimas)} desde el día ${m.desde}`).join(', ')}.`,
    `Bonos: ${r.bonos.map((b) => `${centavos(b.centavos, 'es')} a los ${b.dias} días`).join(', ')}.`,
    'Al completar 7 días ganas un día de descanso protegido: si un día no llegas, tu racha sigue.',
    `Tu descuento paga hasta el ${r.canjePct} % de la comisión de Divoox en cada viaje. No es efectivo ni se retira, y vence a los ${r.venceDias} días.`,
  ],
  dias30: 'Tus días',
  sinDias: 'Todavía no hay días. Conéctate y empieza tu racha hoy.',
  resultado: {
    cumplido: 'Cumplido',
    protegido: 'Protegido',
    roto: 'Sin cumplir',
    abierto: 'En curso',
  },
  diaDetalle: (horas: string, c: number, bono: number) =>
    `${horas} · ${centavos(c, 'es')}${bono ? ` + bono de ${centavos(bono, 'es')}` : ''}`,
  perdidoDia: 'Perdido al desconectarte',
  usados: 'Usado en tus viajes',
  sinUsados: 'Todavía no lo usaste. Se descuenta solo de la comisión de tu próximo viaje.',
  usadoDetalle: (c: number, comision: string) =>
    `${centavos(c, 'es')} menos en una comisión de ${comision}`,
};

const RACHA_EN: typeof RACHA_ES = {
  titulo: 'Divoox Streak',
  dias: () => 'day streak',
  hoyLlevas: 'Today you have',
  deDescuento: 'off',
  centavosPalabra: () => '¢',
  horasHoy: (hecho: string, meta: number) => `Today: ${hecho} of ${meta} h online`,
  asegurado: 'Day complete: today’s discount is saved.',
  perdido: 'You lost today’s discount when you went offline. What you earn from now on counts.',
  multiplicador: 'Today’s multiplier',
  vuelve: (reloj: string) => `Come back in ${reloj} or lose today’s`,
  vuelveDetalle: 'Go online before the countdown ends and you keep everything.',
  saldo: (n: number) => `For your next rides: ${centavos(n, 'en')} off`,
  protector: 'You have 1 protected rest day',
  verHistorial: 'See history and how it works',
  letras: ['S', 'M', 'T', 'W', 'T', 'F', 'S'],
  estadoDia: {
    cumplido: 'complete',
    protegido: 'protected with your rest day',
    roto: 'not complete',
    hoy: 'today',
    vacio: 'offline',
  } as Record<DiaSemanaRacha['estado'], string>,
  logro: {
    multiplicador: (m: string) => ({
      titulo: `You moved up to ${m}!`,
      cuerpo: 'From today every hour online earns you more off. Keep going online every day.',
    }),
    bono: () => ({
      titulo: 'You earned a streak bonus!',
      cuerpo: 'It’s already in your discount for your next rides. Keep it up!',
    }),
    protector: () => ({
      titulo: 'You earned a protected rest day!',
      cuerpo: 'If one day you don’t reach your hours, your streak isn’t lost. You get one a week.',
    }),
  } as Record<LogroRacha, (m: string) => { titulo: string; cuerpo: string }>,
  sigue: 'Keep it up!',
  historial: 'Your Divoox Streak',
  tuDescuento: 'Your discount for your next rides',
  vence: (fecha: string) => `The oldest part expires on ${fecha}.`,
  mejor: (n: number) => `Your best streak: ${n} ${n === 1 ? 'day' : 'days'}`,
  comoFunciona: 'How it works',
  reglas: (r: RachaDriver['reglas'], mult: (m: number) => string) => [
    `Every hour online in your city gives you ${centavos(r.centavosHora, 'en')} off, counted by the minute.`,
    `An hour doesn’t count if you decline or let expire more than ${r.rechazoMaxPct}% of that hour’s requests.`,
    `A day counts for your streak with ${r.horasDia} hours online. Then today’s discount is saved.`,
    `If you go offline yourself and don’t come back within ${r.minutosGracia} minutes, you lose that day’s discount. If your signal drops, you lose nothing.`,
    `Your multiplier grows with your streak: ${r.multiplicadores.map((m) => `${mult(m.milesimas)} from day ${m.desde}`).join(', ')}.`,
    `Bonuses: ${r.bonos.map((b) => `${centavos(b.centavos, 'en')} at ${b.dias} days`).join(', ')}.`,
    'Complete 7 days and you earn a protected rest day: if one day you fall short, your streak keeps going.',
    `Your discount pays up to ${r.canjePct}% of the Divoox fee on each ride. It isn’t cash, it can’t be withdrawn, and it expires after ${r.venceDias} days.`,
  ],
  dias30: 'Your days',
  sinDias: 'No days yet. Go online and start your streak today.',
  resultado: {
    cumplido: 'Complete',
    protegido: 'Protected',
    roto: 'Not complete',
    abierto: 'In progress',
  },
  diaDetalle: (horas: string, c: number, bono: number) =>
    `${horas} · ${centavos(c, 'en')}${bono ? ` + ${centavos(bono, 'en')} bonus` : ''}`,
  perdidoDia: 'Lost when you went offline',
  usados: 'Used on your rides',
  sinUsados: 'You haven’t used it yet. It comes off the fee of your next ride automatically.',
  usadoDetalle: (c: number, comision: string) => `${centavos(c, 'en')} off a ${comision} fee`,
};

export const TEXTOS_RACHA = { es: RACHA_ES, en: RACHA_EN };

/** C-BARRA-RANGOS: los textos de la escalera de premios de rango. */
export const TEXTOS_RANGOS = {
  es: {
    titulo: 'Premios de rango',
    tuRango: 'Tu rango',
    puntos: (n: string) => `${n} puntos de rango`,
    comoSeGana:
      'Ganas puntos de rango con tus viajes: cada viaje suma según la comisión de Divoox que pagas.',
    premio: (m: string) => `Premio: ${m}`,
    faltan: (n: string) => `Te faltan ${n} puntos`,
    ganado: 'Ganado',
    inicial: 'Inicial',
    verTodos: 'Ver todos los premios',
    todoGanado: 'Ganaste todos los premios de rango. ¡Felicitaciones!',
  },
  en: {
    titulo: 'Rank rewards',
    tuRango: 'Your rank',
    puntos: (n: string) => `${n} rank points`,
    comoSeGana:
      'You earn rank points with your rides: each ride adds points based on the Divoox fee you pay.',
    premio: (m: string) => `Reward: ${m}`,
    faltan: (n: string) => `${n} points to go`,
    ganado: 'Earned',
    inicial: 'Starter',
    verTodos: 'See all rewards',
    todoGanado: 'You earned every rank reward. Congratulations!',
  },
};
