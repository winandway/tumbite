import {
  type CargaPublicada,
  type Encargados,
  type Idioma,
  LARGO_LUGAR,
  type TipoDeCamion,
  type TipoDeCarga,
  type UnidadDePeso,
  direccionConReferencia,
  kilosDe,
  nombreDePiso,
  nombreDeTipoDeCamion,
  nombreDeTipoDeCarga,
} from '@tumbite/compartido';
import {
  type DatosQuienRecibe,
  type Punto,
  SIN_QUIEN_RECIBE,
  diaVale,
  esLaMisma,
  hoyEn,
  lugaresAlGuardar,
  quienRecibeAlGuardar,
  quienRecibeDe,
  tieneQuienRecibe,
} from './logica';
import { textoPeso, type textosCamiones } from './textos';

/**
 * C-CAMIONES-ASISTENTE (Richard, 27 dic 2026: «Sí, así») — Venezuela, visible desde cualquier país. Pedir
 * un camión son cuatro preguntas y el resumen; lo opcional se agrega desde el resumen. Aquí, sin React:
 * qué se guarda en el borrador, qué pregunta falta y qué se le manda al servidor.
 */
export const PASOS = ['que', 'recoger', 'entregar', 'cuando', 'resumen'] as const;
export type Paso = (typeof PASOS)[number];
export type Extra = 'fotos' | 'tipo' | 'ayudantes' | 'pisos' | 'referencia' | 'recibe' | 'peso';
export type Punta = 'recoger' | 'entregar';

export type Borrador = {
  queLleva: string;
  /** Como se escribió, en la unidad `pesoEn`: el borrador puede volver con la app en otro idioma. */
  peso: string;
  pesoEn?: UnidadDePeso;
  tipoCarga: string;
  guia: string;
  quienCarga: string;
  /** «0» a «3», o vacío si no lo dijo. */
  ayudantes: string;
  pisoRecoger: string;
  pisoEntregar: string;
  /** «si», «no» o vacío. */
  ascensorRecoger: string;
  ascensorEntregar: string;
  tipoCamion: string;
  /** Los nombres de sus fotos, ya subidas. */
  fotos: string[];
  recoger: string;
  entregar: string;
  dia: string;
  /** «HH:MM» en la ciudad de recogida, o vacía. */
  hora: string;
  /** «si»: contestó «Cualquier hora». Vacío y sin hora = todavía no lo ha dicho. */
  cualquierHora: string;
  puntoRecoger: Punto;
  puntoEntregar: Punto;
} & DatosQuienRecibe;

export const VACIO: Borrador = {
  queLleva: '',
  peso: '',
  tipoCarga: '',
  guia: '',
  quienCarga: '',
  ayudantes: '',
  pisoRecoger: '',
  pisoEntregar: '',
  ascensorRecoger: '',
  ascensorEntregar: '',
  tipoCamion: '',
  fotos: [],
  recoger: '',
  entregar: '',
  dia: '',
  hora: '',
  cualquierHora: '',
  ...SIN_QUIEN_RECIBE,
  puntoRecoger: null,
  puntoEntregar: null,
};

/** La carga con los puntos y la ciudad de entrega que tiene el servidor (solo los recibe su dueño). */
export type MiCarga = {
  carga: CargaPublicada;
  puntoRecoger: Punto;
  puntoEntregar: Punto;
  zonaEntregaId: string | null;
  encargados?: Encargados | null;
};

const siONo = (x: boolean | null | undefined) => (x == null ? '' : x ? 'si' : 'no');

/** Los datos de una carga suya, listos para las preguntas. */
export function borradorDe(
  { carga: g, puntoRecoger, puntoEntregar, encargados }: MiCarga,
  { conDia, otraCiudad }: { conDia: boolean; otraCiudad: boolean },
): Borrador {
  return {
    queLleva: g.queLleva,
    peso: g.pesoKg ? String(g.pesoKg) : '',
    pesoEn: 'kg',
    tipoCarga: g.tipoCarga ?? '',
    guia: g.guia ?? '',
    quienCarga: g.quienCarga ?? '',
    ayudantes: String(g.ayudantes ?? ''),
    pisoRecoger: String(g.pisoRecoger ?? ''),
    pisoEntregar: String(g.pisoEntregar ?? ''),
    ascensorRecoger: siONo(g.ascensorRecoger),
    ascensorEntregar: siONo(g.ascensorEntregar),
    tipoCamion: g.tipoCamion ?? '',
    fotos: g.fotos ?? [],
    recoger: otraCiudad ? '' : g.recoger,
    entregar: g.entregar,
    dia: conDia ? g.dia : '',
    hora: g.hora ?? '',
    cualquierHora: g.hora ? '' : 'si',
    // Escogió otra ciudad: quien entregaba en la anterior no está ahí.
    ...quienRecibeDe(encargados, !otraCiudad),
    puntoRecoger: otraCiudad ? null : puntoRecoger,
    puntoEntregar,
  };
}

/** La primera pregunta sin contestar; con todo, el resumen. */
export function pasoQueFalta(b: Borrador, zonaHoraria: string | null | undefined): Paso {
  if (b.queLleva.trim().length < 3) return 'que';
  if (b.recoger.trim().length < 3) return 'recoger';
  if (b.entregar.trim().length < 3) return 'entregar';
  return diaVale(b.dia, zonaHoraria) && (b.hora || b.cualquierHora) ? 'resumen' : 'cuando';
}

export const pasoSiguiente = (p: Paso): Paso => PASOS[PASOS.indexOf(p) + 1] ?? 'resumen';
export const pasoAnterior = (p: Paso): Paso | null => PASOS[PASOS.indexOf(p) - 1] ?? null;

/** Hoy y mañana en la ciudad donde se recoge («AAAA-MM-DD»). */
export function hoyYManana(zonaHoraria: string | null | undefined, ahora = new Date()) {
  const hoy = hoyEn(zonaHoraria, ahora);
  if (!hoy) return null;
  const manana = new Date(`${hoy}T12:00:00Z`);
  manana.setUTCDate(manana.getUTCDate() + 1);
  return { hoy, manana: manana.toISOString().slice(0, 10) };
}

/** «Rosa Virginia · Ref.: portón azul» → sus dos partes. */
export const partesDelLugar = (texto: string) => {
  const [direccion = '', referencia = ''] = texto.split(' · Ref.: ');
  return { direccion, referencia };
};
/** El mismo lugar con otro punto de referencia. */
export const conReferencia = (texto: string, referencia: string) =>
  direccionConReferencia(partesDelLugar(texto).direccion, referencia).slice(0, LARGO_LUGAR);

export const kilosDelBorrador = (b: Borrador) => kilosDe(Number(b.peso || 0), b.pesoEn ?? 'kg');

/** ¿Movió el pin? Sin pin nuevo se queda el que tenía la carga. */
const movido = (ahora: Punto, antes: Punto) =>
  Boolean(ahora && (ahora.lat !== antes?.lat || ahora.lng !== antes.lng));

/** ¿Cambió algo? Guardar sin cambiar nada no molesta a nadie ni retira un acuerdo ya enviado. */
export function huboCambio(b: Borrador, antes: Borrador): boolean {
  const previos = new Map<string, unknown>(Object.entries(antes));
  return (
    kilosDelBorrador(b) !== kilosDelBorrador(antes) ||
    movido(b.puntoRecoger, antes.puntoRecoger) ||
    movido(b.puntoEntregar, antes.puntoEntregar) ||
    b.fotos.join() !== antes.fotos.join() ||
    Object.entries(b).some(
      ([k, v]) =>
        typeof v === 'string' &&
        !k.startsWith('peso') &&
        v.trim() !== String(previos.get(k) ?? '').trim(),
    )
  );
}

const numero = (x: string) => (x ? Number(x) : null);
const ascensor = (x: string) => (x ? x === 'si' : null);

/** Lo que se le manda al servidor al publicar o cambiar una carga. */
export function datosDeLaCarga(
  b: Borrador,
  zona: string,
  previa: { valores: Borrador; zonaEntregaId: string | null } | null,
) {
  const lugares = lugaresAlGuardar(
    b,
    previa && { ...previa.valores, zonaEntregaId: previa.zonaEntregaId },
  );
  const kilos = kilosDelBorrador(b);
  return {
    zonaId: zona,
    queLleva: b.queLleva.trim(),
    ...(kilos ? { pesoKg: kilos } : {}),
    ...(b.tipoCarga ? { tipoCarga: b.tipoCarga } : {}),
    ...(b.guia ? { guia: b.guia } : {}),
    ...(b.quienCarga ? { quienCarga: b.quienCarga } : {}),
    // Una carga de antes solo dice quién carga: si no lo tocó, así se queda.
    ...(b.ayudantes || !b.quienCarga ? { ayudantes: numero(b.ayudantes) } : {}),
    ...(b.pisoRecoger ? { pisoRecoger: Number(b.pisoRecoger) } : {}),
    ...(b.pisoEntregar ? { pisoEntregar: Number(b.pisoEntregar) } : {}),
    ascensorRecoger: ascensor(b.ascensorRecoger),
    ascensorEntregar: ascensor(b.ascensorEntregar),
    tipoCamion: b.tipoCamion || null,
    fotos: b.fotos,
    recoger: b.recoger.trim(),
    entregar: b.entregar.trim(),
    dia: b.dia,
    hora: b.hora,
    ...quienRecibeAlGuardar(b),
    ...(lugares.puntoRecoger
      ? { recogerLat: lugares.puntoRecoger.lat, recogerLng: lugares.puntoRecoger.lng }
      : {}),
    ...(lugares.puntoEntregar
      ? { entregarLat: lugares.puntoEntregar.lat, entregarLng: lugares.puntoEntregar.lng }
      : {}),
    ...(lugares.zonaEntregaId ? { zonaEntregaId: lugares.zonaEntregaId } : {}),
  };
}

/** La pregunta «¿a cuántos camiones les llega?», con lo que hoy tiene el pedido. */
export function rutaDelAlcance(b: Borrador, zona: string): string {
  const q = new URLSearchParams({ zona });
  const kilos = kilosDelBorrador(b);
  if (kilos) q.set('peso', String(kilos));
  if (b.tipoCamion) q.set('tipo', b.tipoCamion);
  if (b.puntoRecoger) {
    q.set('rLat', String(b.puntoRecoger.lat));
    q.set('rLng', String(b.puntoRecoger.lng));
  }
  if (b.puntoEntregar) {
    q.set('eLat', String(b.puntoEntregar.lat));
    q.set('eLng', String(b.puntoEntregar.lng));
  }
  return `/datos/camiones/alcance?${q.toString()}`;
}

/** Lo que ya puso en cada fila opcional; vacío = todavía nada, y la fila dice «Agregar». */
export function loQuePuso(
  extra: Extra,
  b: Borrador,
  idioma: Idioma,
  t: ReturnType<typeof textosCamiones>,
): string {
  const en = idioma === 'en' ? 'en' : 'es';
  const puntas = (uno: string, otro: string) => [uno, otro].filter(Boolean).join(' · ');
  const piso = (p: string, a: string) =>
    [
      p && nombreDePiso(Number(p), en),
      Number(p) > 0 && a && (a === 'si' ? t.conAscensor : t.sinAscensor),
    ]
      .filter(Boolean)
      .join(', ');
  switch (extra) {
    case 'fotos':
      return b.fotos.length ? t.cuantasFotos(b.fotos.length) : '';
    case 'tipo':
      return b.tipoCamion
        ? nombreDeTipoDeCamion(b.tipoCamion as TipoDeCamion, en)
        : t.cualquierCamion;
    case 'ayudantes':
      if (b.ayudantes) return b.ayudantes === '0' ? t.ninguno : b.ayudantes;
      return b.quienCarga === 'conductor'
        ? t.queLleveAyudantes
        : b.quienCarga === 'cliente'
          ? t.yoCargo
          : '';
    case 'pisos':
      return puntas(
        b.pisoRecoger && `${t.dondeSeRecoge}: ${piso(b.pisoRecoger, b.ascensorRecoger)}`,
        b.pisoEntregar && `${t.dondeSeEntrega}: ${piso(b.pisoEntregar, b.ascensorEntregar)}`,
      );
    case 'referencia':
      return puntas(partesDelLugar(b.recoger).referencia, partesDelLugar(b.entregar).referencia);
    case 'recibe':
      return tieneQuienRecibe(b)
        ? puntas(
            b.recibeRecogerNombre || b.recibeRecogerTelefono,
            esLaMisma(b) ? '' : b.recibeEntregarNombre || b.recibeEntregarTelefono,
          )
        : '';
    case 'peso':
      return puntas(
        textoPeso(kilosDelBorrador(b), idioma),
        b.tipoCarga && nombreDeTipoDeCarga(b.tipoCarga as TipoDeCarga, en),
      );
  }
}
