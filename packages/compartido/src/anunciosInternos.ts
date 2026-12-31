/**
 * C-ANUNCIO-INTERNO (9 dic 2026) y C-ANUNCIOS-CON-TOPE (16 dic 2026, orden de Richard por Gerencia) —
 * todos los países. Los anuncios internos de Divoox: la tarjeta que sale encima al abrir la web o una
 * app para contarle algo a la gente.
 *
 * Richard, 16 dic: _«una página profesional no puede tener el mismo banner mostrándose cada rato… si
 * hay un toggle, desconéctalo, que no salga más desde el servidor»_. Por eso TODO anuncio lleva:
 * - **Tope por persona** (`topePorPersona`, 2 por defecto): cuántas veces en total lo ve la misma
 *   persona, y NUNCA dos días seguidos ni dos veces el mismo día. Si lo cierra o toca el botón, no
 *   vuelve más. El conteo va en SU celular o navegador (`llaveAnuncioVisto`): mirar no escribe.
 * - **Meta de alcance** (`metaAlcance`): cuántas personas distintas deben verlo. El servidor guarda
 *   UNA fila por persona y anuncio, solo la primera vez (`POST /datos/anuncios/:id/alcance`); al
 *   llegar a la meta se apaga solo.
 * - **Interruptor en el servidor**: Configuración del superadmin apaga cualquiera al instante, sin
 *   compilar. Las pantallas preguntan a `GET /datos/anuncios` cuáles siguen vivos; sin respuesta del
 *   servidor no sale ninguno.
 * - **Fecha de fin** (`hasta`) obligatoria: ese día ya no sale.
 *
 * El catálogo (texto, público, dónde sale, fechas y topes) vive aquí como datos; la base solo guarda
 * si está apagado y cuántas personas lo vieron. Prohibidas «pronto», «próximamente» y «beta».
 *
 * Sin importaciones: la leen las apps, la web, el servidor y las pruebas.
 */

export type PublicoAnuncio = 'conductores' | 'clientes' | 'restaurantes';
/** Dónde se pinta: la web pública, Divoox Driver o la app Divoox (cliente). */
export type SuperficieAnuncio = 'web' | 'driver' | 'cliente';
export type FotoAnuncio = 'camion-mudanza' | 'restaurante';

type Textos = {
  titulo: string;
  cuerpo: string;
  /** Frase que se suma SOLO donde el servicio del anuncio (`servicio`) está abierto. */
  extraSiAbierto?: string;
  boton: string;
  cerrar: string;
  /** Una línea opcional dentro del registro del vehículo, mientras el anuncio está vigente. */
  pistaRegistro?: string;
};

export type AnuncioInterno = {
  /** Fijo: con él se guarda el conteo en cada celular y el alcance en la base. No se cambia. */
  id: string;
  publico: readonly PublicoAnuncio[];
  /** Dónde sale. Un anuncio para captar restaurantes va solo en la web pública. */
  superficies: readonly SuperficieAnuncio[];
  /** Códigos de país (VE, US, CO, PE…) o 'todos'. */
  paises: readonly string[] | 'todos';
  /** Ciudades (en minúsculas, como las guarda el servidor) o 'todas'. */
  ciudades: readonly string[] | 'todas';
  /** Primer día que sale (AAAA-MM-DD, incluido). */
  desde: string;
  /** Día en que se apaga solo (AAAA-MM-DD): ese día ya no sale. Obligatorio. */
  hasta: string;
  /** Cuántas veces en total lo ve la misma persona (2 por defecto); nunca dos días seguidos. */
  topePorPersona: number;
  /** Cuántas personas distintas deben verlo: al llegar, se apaga solo. */
  metaAlcance: number;
  foto: FotoAnuncio;
  /** Servicio del que habla: se pregunta a /datos/servicios si está abierto donde está la persona. */
  servicio?: string;
  /**
   * Adónde lleva el botón: una ruta de divoox.com. Abre la app que la tiene (C-ENLACES-ABREN-APP) o
   * la web si no está instalada; dentro de esa app, abre su pantalla.
   */
  enlace: string;
  textos: { es: Textos; en: Textos };
};

/** El tope por persona cuando un anuncio no dice otro (Gerencia, 16 dic 2026). */
export const TOPE_POR_PERSONA_ANUNCIO = 2;

export const ANUNCIOS_INTERNOS: readonly AnuncioInterno[] = [
  {
    // C-ANUNCIOS-CON-TOPE: el primero con el sistema nuevo, para captar RESTAURANTES (lo que busca
    // Divoox, Richard 16 dic). Solo en la web pública; dos veces por persona como mucho.
    id: 'restaurantes-divoox-2027',
    publico: ['restaurantes'],
    superficies: ['web'],
    paises: 'todos',
    ciudades: 'todas',
    desde: '2026-12-15',
    hasta: '2027-02-01',
    topePorPersona: TOPE_POR_PERSONA_ANUNCIO,
    metaAlcance: 500,
    foto: 'restaurante',
    enlace: '/panel',
    textos: {
      es: {
        titulo: '¿Tienes un restaurante o un comercio?',
        cuerpo:
          'Abre tu comercio en Divoox: sube tu menú, recibe pedidos y un repartidor los lleva a tus clientes.',
        boton: 'Crear mi cuenta de comercio',
        cerrar: 'Cerrar',
      },
      en: {
        titulo: 'Do you have a restaurant or a store?',
        cuerpo:
          'Open your business on Divoox: upload your menu, receive orders and a driver delivers them to your customers.',
        boton: 'Create my merchant account',
        cerrar: 'Close',
      },
    },
  },
  {
    // C-ANUNCIO-FLOTA-PESADA (cambio de Richard por Gerencia, 9 dic): los camiones van YA, sin fecha.
    // APAGADO por orden de Richard (16 dic 2026, C-ANUNCIOS-CON-TOPE): «una página profesional no
    // puede tener el mismo banner mostrándose cada rato». Ya no sale en ningún país ni zona horaria.
    // El registro con el camión preelegido (/driver/camion) se queda.
    id: 'flota-pesada-2027',
    publico: ['conductores', 'clientes'],
    superficies: ['driver', 'cliente'],
    paises: 'todos',
    ciudades: 'todas',
    desde: '2026-12-09',
    hasta: '2026-12-15',
    topePorPersona: TOPE_POR_PERSONA_ANUNCIO,
    metaAlcance: 1000,
    foto: 'camion-mudanza',
    enlace: '/driver/camion',
    servicio: 'carga',
    textos: {
      es: {
        titulo: '¿Tienes un camión o una camioneta de carga?',
        cuerpo: 'Ya puedes registrarlo en Divoox para hacer mudanzas y fletes.',
        extraSiAbierto: 'Y ya puedes pedir camiones.',
        boton: 'Registrar mi camión',
        cerrar: 'Cerrar',
        pistaRegistro:
          'Ya puedes registrar tu camión o tu pick-up de carga para mudanzas y fletes. Elígelo aquí.',
      },
      en: {
        titulo: 'Do you have a truck or a cargo pickup?',
        cuerpo: 'Register it with Divoox now for moves and freight.',
        extraSiAbierto: 'And you can already request trucks.',
        boton: 'Register my truck',
        cerrar: 'Close',
        pistaRegistro:
          'You can now register your truck or cargo pickup for moves and freight. Choose it here.',
      },
    },
  },
];

/** Lo que ningún anuncio dice (en minúsculas). */
export const PALABRAS_PROHIBIDAS_ANUNCIO = [
  'pronto',
  'próximamente',
  'proximamente',
  'beta',
  'soon',
] as const;

/** La llave del almacén del celular o del navegador donde va el conteo de esa persona. */
export const llaveAnuncioVisto = (id: string) => `divoox:anuncio-interno:${id}`;

/** La llave del número al azar de este celular o navegador (para contar el alcance sin nombres). */
export const LLAVE_PERSONA_ANUNCIOS = 'divoox:anuncios:persona';

/** Cómo es ese número al azar: lo valida el servidor antes de contarlo. */
export const PERSONA_ANUNCIO_VALIDA = /^[a-z0-9-]{16,64}$/;

/** Un número al azar nuevo para este celular o navegador (sin datos de la persona). */
export function nuevaPersonaAnuncio(azar: () => number = Math.random): string {
  let s = '';
  while (s.length < 24) s += Math.floor(azar() * 36).toString(36);
  return s;
}

/** Lo que el celular o el navegador guarda de cada anuncio. */
export type ConteoAnuncio = { veces: number; ultimo: string | null; cerrado: boolean };

const fechaValida = (x: string | null | undefined): x is string =>
  typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x);

/**
 * Lee el conteo guardado. Lo viejo (solo la fecha del último día, de antes del 16 dic) cuenta como
 * una vez vista; algo que no se entiende cuenta como «ya no sale» (nunca de más).
 */
export function leerConteoAnuncio(valor: string | null | undefined): ConteoAnuncio {
  if (valor == null || valor === '') return { veces: 0, ultimo: null, cerrado: false };
  if (fechaValida(valor)) return { veces: 1, ultimo: valor, cerrado: false };
  try {
    const d = JSON.parse(valor) as Partial<ConteoAnuncio>;
    const veces = Number(d.veces);
    if (!Number.isInteger(veces) || veces < 0) throw new Error('conteo');
    return { veces, ultimo: fechaValida(d.ultimo) ? d.ultimo : null, cerrado: d.cerrado === true };
  } catch {
    return { veces: Number.MAX_SAFE_INTEGER, ultimo: null, cerrado: true };
  }
}

/** El conteo después de mostrarlo hoy. `primera`: era la primera vez (se cuenta en el alcance). */
export function conteoTrasVerlo(
  c: ConteoAnuncio,
  hoy: string,
): { conteo: ConteoAnuncio; primera: boolean } {
  return { conteo: { ...c, veces: c.veces + 1, ultimo: hoy }, primera: c.veces === 0 };
}

/** El conteo después de cerrarlo o tocar su botón: no vuelve más. */
export const conteoTrasCerrarlo = (c: ConteoAnuncio): ConteoAnuncio => ({ ...c, cerrado: true });

export const guardarConteoAnuncio = (c: ConteoAnuncio) => JSON.stringify(c);

/** El día de hoy (AAAA-MM-DD) en la hora del celular o del navegador. */
export function diaDelAnuncio(d: Date = new Date()): string {
  const dos = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
}

/** Días entre dos fechas AAAA-MM-DD (b − a). */
function diasEntre(a: string, b: string): number {
  const ms = (x: string) => Date.UTC(+x.slice(0, 4), +x.slice(5, 7) - 1, +x.slice(8, 10));
  return Math.round((ms(b) - ms(a)) / 86_400_000);
}

/**
 * ¿Le puede salir hoy? Ni cerrado, ni pasado del tope, ni dos días seguidos (ni dos veces el mismo día).
 * También lo usa la tarjeta de C-BURBUJA-DRIVER.
 */
export function puedeSalirHoy(c: ConteoAnuncio, tope: number, hoy: string): boolean {
  return !c.cerrado && c.veces < tope && !(c.ultimo && diasEntre(c.ultimo, hoy) < 2);
}

type Donde = {
  /** Sin público (la web, que no sabe quién la visita): vale cualquiera. */
  publico?: PublicoAnuncio;
  superficie: SuperficieAnuncio;
  hoy: string;
  pais?: string | null;
  ciudad?: string | null;
};

/** Si el anuncio está dentro de sus fechas, su público, su superficie, su país y su ciudad. */
function leToca(a: AnuncioInterno, p: Donde): boolean {
  if (p.publico && !a.publico.includes(p.publico)) return false;
  if (!a.superficies.includes(p.superficie)) return false;
  if (!fechaValida(a.hasta) || p.hoy < a.desde || p.hoy >= a.hasta) return false;
  if (a.paises !== 'todos' && !(p.pais && a.paises.includes(p.pais.toUpperCase()))) return false;
  if (a.ciudades !== 'todas' && !(p.ciudad && a.ciudades.includes(p.ciudad.toLowerCase())))
    return false;
  return true;
}

/**
 * El anuncio que le toca ver ahora a esta persona, o null.
 * - `vivos`: los que el servidor dice encendidos y sin la meta cumplida. `null` (sin respuesta) = ninguno.
 * - `visto(llave)`: lee el conteo del almacén del celular o del navegador (síncrono: se leyó antes).
 */
export function anuncioParaMostrar(
  p: Donde & {
    vivos: ReadonlySet<string> | null;
    visto: (llave: string) => string | null | undefined;
    lista?: readonly AnuncioInterno[];
  },
): AnuncioInterno | null {
  if (!p.vivos) return null;
  for (const a of p.lista ?? ANUNCIOS_INTERNOS) {
    if (!p.vivos.has(a.id) || !leToca(a, p)) continue;
    const c = leerConteoAnuncio(p.visto(llaveAnuncioVisto(a.id)));
    const tope = Math.max(1, a.topePorPersona || TOPE_POR_PERSONA_ANUNCIO);
    if (!puedeSalirHoy(c, tope, p.hoy)) continue;
    return a;
  }
  return null;
}

/**
 * El anuncio vigente hoy para ese público en Driver, sin mirar el conteo ni el servidor (para la
 * línea dentro del registro del vehículo, que no es una ventana y no cuenta como «visto»).
 */
export function anuncioVigente(
  publico: PublicoAnuncio,
  hoy: string,
  superficie: SuperficieAnuncio = 'driver',
): AnuncioInterno | null {
  return ANUNCIOS_INTERNOS.find((a) => leToca(a, { publico, superficie, hoy })) ?? null;
}

/**
 * Lo que decide el servidor de cada anuncio: vivo si no está apagado, no llegó a su meta y su fecha
 * de fin no pasó (día de UTC: el celular vuelve a mirar las fechas en su hora).
 */
export function anuncioVivo(
  a: AnuncioInterno,
  estado: { apagado?: number | boolean | null; alcanzados?: number | null } | undefined,
  hoyUtc: string,
): boolean {
  if (estado?.apagado) return false;
  if (Number(estado?.alcanzados ?? 0) >= a.metaAlcance) return false;
  return fechaValida(a.hasta) && hoyUtc < a.hasta;
}

/** La respuesta de GET /datos/anuncios convertida en el conjunto de vivos (null si no se entiende). */
export function anunciosVivosDe(respuesta: unknown): ReadonlySet<string> | null {
  const v = (respuesta as { vivos?: unknown } | null)?.vivos;
  return Array.isArray(v) ? new Set(v.filter((x): x is string => typeof x === 'string')) : null;
}

/**
 * Los textos del anuncio. `abierto`: el servicio del anuncio ya se puede pedir donde está la persona
 * (`servicioAbierto`). Sin saberlo, nunca se promete: solo sale la invitación a registrarse.
 */
export function textosAnuncio(a: AnuncioInterno, idioma: string, abierto = false): Textos {
  const t = idioma === 'en' ? a.textos.en : a.textos.es;
  return abierto && t.extraSiAbierto ? { ...t, cuerpo: `${t.cuerpo} ${t.extraSiAbierto}` } : t;
}

/** Si la respuesta de /datos/servicios trae ese servicio disponible (se puede pedir ahora). */
export function servicioAbierto(respuesta: unknown, id: string): boolean {
  const lista = (respuesta as { servicios?: { id?: string; estado?: string }[] } | null)?.servicios;
  return Array.isArray(lista) && lista.some((s) => s.id === id && s.estado === 'disponible');
}
