/**
 * C-PROGRAMADA-ANTICIPADA (17 dic 2026, Richard; idea de Yuswaldo Silva) — todos los países, Moto y
 * Carro. La lógica pura de «Carreras programadas» de Driver (sin React Native: se prueba en node):
 * qué día y a qué hora es (en la hora de SU ciudad), la agenda por día (sus programadas y sus viajes
 * fijos, la misma agenda de confianza sin duplicarla) y los textos de la oferta grande.
 */
import { type SalidaAgenda } from './agendaFijos';
import { type SectorDelPunto, zonaDelPunto } from './sectorPunto';

/** Una carrera de GET /datos/conductor/programadas. */
export type ProgramadaDriver = {
  id: string;
  servicio: string;
  categoria: string;
  programadoPara: string;
  zonaHoraria: string;
  origen: string;
  destino: string;
  origenSector?: SectorDelPunto;
  destinoSector?: SectorDelPunto;
  precio: number;
  comisionDivoox: number;
  ganancia: number;
  moneda: string | null;
  metodoPago: string;
  distanciaM: number | null;
  duracionS: number | null;
  menor: boolean;
  /** Solo en las suyas: soltarla desde ahora cuenta como falta. */
  soltarEsFalta?: boolean;
};

export type DatosProgramadas = {
  encendido: boolean;
  acceso: { ok: boolean; faltas: number; limite: number; vuelveEn: string | null };
  topeDia: number;
  horasSoltarSinFalta: number;
  minutosSinConexion: number;
  mias: ProgramadaDriver[];
  disponibles: ProgramadaDriver[];
};

/** Lo que el servidor agrega a la oferta de una programada (la Driver vieja lo ignora). */
export type OfertaProgramadaInfo = {
  id: string;
  programadoPara: string;
  zonaHoraria: string;
  precio: number;
};

const LOCAL = (idioma: string) => (idioma === 'en' ? 'en-US' : 'es');

/** «jueves, 18 de diciembre» y «3:30 p. m.», en la hora de la ciudad de la carrera. */
export function cuandoProgramada(iso: string, zonaHoraria: string, idioma: string) {
  const fecha = new Date(iso);
  const zona = (() => {
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: zonaHoraria });
      return zonaHoraria;
    } catch {
      return 'UTC';
    }
  })();
  const dia = new Intl.DateTimeFormat(LOCAL(idioma), {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: zona,
  }).format(fecha);
  const hora = new Intl.DateTimeFormat(LOCAL(idioma), {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: zona,
  }).format(fecha);
  const clave = new Intl.DateTimeFormat('en-CA', { timeZone: zona }).format(fecha);
  return { dia: dia.charAt(0).toUpperCase() + dia.slice(1), hora, fecha: clave };
}

/** «San Félix · El Roble» (la misma pieza de la oferta); sin sector del servidor, la dirección. */
export function lugarDe(sector: SectorDelPunto, direccion: string) {
  return zonaDelPunto(sector) ?? direccion;
}

/** Un renglón de la agenda: una programada suya o un viaje fijo de su agenda de confianza. */
export type RenglonAgenda =
  | { tipo: 'programada'; fecha: string; hora: string; programada: ProgramadaDriver }
  | { tipo: 'fijo'; fecha: string; hora: string; salida: SalidaAgenda };

/**
 * La agenda por día: sus programadas tomadas y los viajes fijos de «Clientes fijos» juntos, por
 * hora. El viaje fijo viene de la misma agenda del servidor (no se calcula dos veces).
 */
export function agendaPorDia(mias: ProgramadaDriver[], fijos: SalidaAgenda[] = []) {
  const renglones: RenglonAgenda[] = [
    ...mias.map((p) => ({
      tipo: 'programada' as const,
      fecha: cuandoProgramada(p.programadoPara, p.zonaHoraria, 'es').fecha,
      hora: p.programadoPara,
      programada: p,
    })),
    ...fijos.map((s) => ({ tipo: 'fijo' as const, fecha: s.fecha, hora: s.hora, salida: s })),
  ];
  const dias = new Map<string, RenglonAgenda[]>();
  for (const r of renglones.sort((a, b) => a.hora.localeCompare(b.hora)))
    dias.set(r.fecha, [...(dias.get(r.fecha) ?? []), r]);
  return [...dias.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([fecha, lista]) => ({ fecha, renglones: lista }));
}

export const TEXTOS_PROGRAMADAS = {
  es: {
    titulo: 'Carreras programadas',
    ayuda:
      'Carreras que los pasajeros reservaron con tiempo. Toma la que te sirva: el precio es fijo y queda en tu agenda. Te la recordamos un día, una hora y 30 minutos antes.',
    entrada: 'Carreras programadas',
    entradaDetalle: 'Reserva con tiempo las carreras de tu ciudad',
    disponibles: 'Disponibles en tu ciudad',
    sinDisponibles:
      'Ahora no hay carreras programadas libres en tu ciudad. Cuando un pasajero reserve una, te llega la oferta y aparece aquí.',
    mias: 'Tu agenda',
    sinMias: 'Todavía no tienes carreras programadas.',
    apagadas: 'Las carreras programadas no están disponibles en este momento.',
    sinAcceso: (faltas: number) =>
      `Perdiste el acceso a las carreras programadas por ${faltas} faltas. Las carreras normales siguen igual.`,
    vuelve: (cuando: string) => `Vuelves a tenerlo el ${cuando}.`,
    precioFijo: 'Precio fijo',
    ganas: 'Ganas',
    tomar: 'Tomar esta carrera',
    soltar: 'Soltar',
    viajeFijo: 'Viaje fijo',
    programada: 'Programada',
    menor: 'Viaja un menor: pide su PIN',
    confirmarTomar: '¿Tomas esta carrera?',
    confirmarTomarAyuda: (m: number) =>
      `Queda en tu agenda. Conéctate 30 minutos antes: si a los ${m} minutos no estás conectado, pasa a otro conductor y cuenta como una falta.`,
    siTomar: 'Sí, la tomo',
    tomadaOk: 'Listo: la carrera es tuya y quedó en tu agenda.',
    confirmarSoltar: '¿Sueltas esta carrera?',
    soltarSinFalta:
      'Todavía hay tiempo: soltarla no cuenta como falta. Le buscamos otro conductor.',
    soltarConFalta: (h: number) =>
      `Faltan menos de ${h} horas: soltarla ahora cuenta como una falta. Le buscamos otro conductor.`,
    siSoltar: 'Sí, soltarla',
    soltadaOk: 'Soltaste la carrera. Le buscamos otro conductor al pasajero.',
    cancelar: 'Cancelar',
    tope: (n: number) => `Puedes tener hasta ${n} por día.`,
    ofertaTitulo: 'Carrera programada',
    ofertaRevisa: 'Revisa tu agenda: ¿estás libre ese día?',
    ofertaQueda:
      'Si la dejas pasar, sigue en Cuenta, en «Carreras programadas», mientras nadie la tome.',
    ofertaTuya: 'Tu carrera programada ya empieza',
    ofertaTuyaAyuda: 'Toca Aceptar para confirmar que vas',
    hoy: 'Hoy',
    manana: 'Mañana',
  },
  en: {
    titulo: 'Scheduled rides',
    ayuda:
      'Rides that riders booked ahead of time. Take one that works for you: the price is fixed and it goes to your schedule. We remind you a day, an hour and 30 minutes before.',
    entrada: 'Scheduled rides',
    entradaDetalle: 'Book rides in your city ahead of time',
    disponibles: 'Available in your city',
    sinDisponibles:
      'There are no open scheduled rides in your city right now. When a rider books one, you get the offer and it shows up here.',
    mias: 'Your schedule',
    sinMias: 'You don’t have scheduled rides yet.',
    apagadas: 'Scheduled rides aren’t available right now.',
    sinAcceso: (faltas: number) =>
      `You lost access to scheduled rides after ${faltas} misses. Regular rides are not affected.`,
    vuelve: (cuando: string) => `You get it back on ${cuando}.`,
    precioFijo: 'Fixed price',
    ganas: 'You earn',
    tomar: 'Take this ride',
    soltar: 'Release',
    viajeFijo: 'Regular ride',
    programada: 'Scheduled',
    menor: 'A minor is riding: ask for their PIN',
    confirmarTomar: 'Take this ride?',
    confirmarTomarAyuda: (m: number) =>
      `It goes to your schedule. Be online 30 minutes before: if you’re offline ${m} minutes before, it goes to another driver and counts as a miss.`,
    siTomar: 'Yes, I’ll take it',
    tomadaOk: 'Done: the ride is yours and it’s on your schedule.',
    confirmarSoltar: 'Release this ride?',
    soltarSinFalta:
      'There’s still time: releasing it doesn’t count as a miss. We’ll find another driver.',
    soltarConFalta: (h: number) =>
      `It’s less than ${h} hours away: releasing it now counts as a miss. We’ll find another driver.`,
    siSoltar: 'Yes, release it',
    soltadaOk: 'You released the ride. We’re finding the rider another driver.',
    cancelar: 'Cancel',
    tope: (n: number) => `You can have up to ${n} per day.`,
    ofertaTitulo: 'Scheduled ride',
    ofertaRevisa: 'Check your schedule: are you free that day?',
    ofertaQueda:
      'If you let it go, it stays under Account, in “Scheduled rides,” until someone takes it.',
    ofertaTuya: 'Your scheduled ride is starting',
    ofertaTuyaAyuda: 'Tap Accept to confirm you’re going',
    hoy: 'Today',
    manana: 'Tomorrow',
  },
};

/** «Hoy», «Mañana» o el día con su fecha, en la hora de la ciudad. */
export function tituloDiaProgramada(
  fecha: string,
  zonaHoraria: string,
  idioma: string,
  ahora: Date = new Date(),
) {
  const t = idioma === 'en' ? TEXTOS_PROGRAMADAS.en : TEXTOS_PROGRAMADAS.es;
  const hoy = cuandoProgramada(ahora.toISOString(), zonaHoraria, idioma).fecha;
  const manana = cuandoProgramada(
    new Date(ahora.getTime() + 86_400_000).toISOString(),
    zonaHoraria,
    idioma,
  ).fecha;
  if (fecha === hoy) return t.hoy;
  if (fecha === manana) return t.manana;
  const [y, m, d] = fecha.split('-').map(Number);
  const texto = new Date(Date.UTC(y ?? 0, (m ?? 1) - 1, d ?? 1, 12)).toLocaleDateString(
    LOCAL(idioma),
    { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' },
  );
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}
