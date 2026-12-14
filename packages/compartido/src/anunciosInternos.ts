/**
 * C-ANUNCIO-INTERNO (9 dic 2026, orden de Richard por Gerencia) — todos los países. Los anuncios
 * internos de Divoox: la tarjeta que sale al abrir la app o la web para contarle algo a la gente
 * (el primero: camiones de carga, para captar camioneros).
 *
 * C-ANUNCIO-RESTAURANTES (14 dic 2026, orden urgente de Richard por Gerencia: «Un restaurante es más
 * importante que un camión»): a los clientes (la app Divoox y la web) les sale «¿Tienes un restaurante
 * o un negocio de comida?»; el aviso del camión queda SOLO para Divoox Driver. El servidor manda qué
 * aviso sale (`/datos/anuncios-internos`, con esta misma lista): se cambia sin compilar las apps.
 *
 * UNA sola pieza: el texto, el público, los países y ciudades, las fechas y cada cuánto sale viven
 * aquí como datos. Las pantallas (Driver, la app del cliente y la web) solo preguntan
 * `anuncioParaMostrar` y pintan lo que les toca.
 *
 * Reglas:
 * - Cada cuánto: la fecha del último día que la persona lo vio se guarda en SU celular o navegador
 *   (`llaveAnuncioVisto`). Nada se escribe en la base por mirarlo.
 * - Fechas: `desde` es el primer día que sale; `hasta` es el día en que ya NO sale (se apaga solo).
 *   Los días se cuentan en la hora del celular.
 * - Prohibidas «pronto», «próximamente» y «beta» (C-SOLO-LO-TERMINADO): se dice en positivo y con fecha.
 *
 * Sin importaciones: la leen las apps, la web y las pruebas.
 */

export type PublicoAnuncio = 'conductores' | 'clientes' | 'restaurantes';
export type FotoAnuncio = 'camion-mudanza' | 'restaurante';

/** Las fotos que traen las apps y la web (con la de la web, la que manda el servidor para una nueva). */
export const FOTOS_ANUNCIO: Record<FotoAnuncio, string> = {
  'camion-mudanza': '/marca/anuncios/camion-mudanza.webp',
  restaurante: '/marca/anuncios/restaurante.webp',
};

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
  /** Fijo: con él se guarda el «visto» en cada celular. No se cambia una vez publicado. */
  id: string;
  publico: readonly PublicoAnuncio[];
  /** Códigos de país (VE, US, CO, PE…) o 'todos'. */
  paises: readonly string[] | 'todos';
  /** Ciudades (en minúsculas, como las guarda el servidor) o 'todas'. */
  ciudades: readonly string[] | 'todas';
  /** Primer día que sale (AAAA-MM-DD, incluido). */
  desde: string;
  /** Día en que se apaga solo (AAAA-MM-DD): ese día ya no sale. */
  hasta: string;
  /** Cada cuántos días sale como máximo a la misma persona (1 = una vez al día). */
  cadaDias: number;
  foto: FotoAnuncio;
  /**
   * La foto en la web (ruta de divoox.com). La manda el servidor: una app que todavía no trae esa foto
   * la baja de ahí, así un aviso nuevo sale sin compilar.
   */
  fotoUrl?: string;
  /** Servicio del que habla: se pregunta a /datos/servicios si está abierto donde está la persona. */
  servicio?: string;
  /**
   * Adónde lleva el botón: una ruta de divoox.com. Abre la app que la tiene (C-ENLACES-ABREN-APP) o
   * la web si no está instalada; dentro de esa app, abre su pantalla.
   */
  enlace: string;
  textos: { es: Textos; en: Textos };
};

export const ANUNCIOS_INTERNOS: readonly AnuncioInterno[] = [
  {
    // C-ANUNCIO-RESTAURANTES (14 dic 2026, Richard por Gerencia): a los clientes, los restaurantes.
    // Una vez al día. El botón abre el registro de comercio; el equipo lo pone la ciudad que elija
    // (C-GERENTE-POR-CIUDAD: ya no hay código de Gerente que escribir).
    id: 'restaurantes-2027',
    publico: ['clientes'],
    paises: 'todos',
    ciudades: 'todas',
    desde: '2026-12-14',
    hasta: '2027-12-31',
    cadaDias: 1,
    foto: 'restaurante',
    enlace: '/panel?registro=restaurante',
    textos: {
      es: {
        titulo: '¿Tienes un restaurante o un negocio de comida?',
        cuerpo: 'Súmalo a Divoox y recibe pedidos.',
        boton: 'Registrar mi restaurante',
        cerrar: 'Cerrar',
      },
      en: {
        titulo: 'Do you have a restaurant or a food business?',
        cuerpo: 'Add it to Divoox and start getting orders.',
        boton: 'Register my restaurant',
        cerrar: 'Close',
      },
    },
  },
  {
    // C-ANUNCIO-FLOTA-PESADA (cambio de Richard por Gerencia, 9 dic): los camiones van YA, sin fecha.
    // El tope de una vez al día y el apagado el 15 de enero de 2027 se mantienen. Desde el 14 dic
    // (C-ANUNCIO-RESTAURANTES) solo en Divoox Driver: ahí el público son dueños de vehículos.
    id: 'flota-pesada-2027',
    publico: ['conductores'],
    paises: 'todos',
    ciudades: 'todas',
    desde: '2026-12-09',
    hasta: '2027-01-15',
    cadaDias: 1,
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

/** La llave del almacén del celular o del navegador donde va el último día visto. */
export const llaveAnuncioVisto = (id: string) => `divoox:anuncio-interno:${id}`;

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

const fechaValida = (x: string | null | undefined): x is string =>
  typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x);

/**
 * El anuncio que le toca ver ahora a esta persona, o null. `visto(llave)` lee del almacén del
 * celular o del navegador (síncrono: la pantalla lo leyó antes).
 */
export function anuncioParaMostrar(p: {
  publico: PublicoAnuncio;
  hoy: string;
  visto: (llave: string) => string | null | undefined;
  pais?: string | null;
  ciudad?: string | null;
  lista?: readonly AnuncioInterno[];
}): AnuncioInterno | null {
  for (const a of p.lista ?? ANUNCIOS_INTERNOS) {
    if (!a.publico.includes(p.publico)) continue;
    if (p.hoy < a.desde || p.hoy >= a.hasta) continue;
    if (a.paises !== 'todos' && !(p.pais && a.paises.includes(p.pais.toUpperCase()))) continue;
    if (a.ciudades !== 'todas' && !(p.ciudad && a.ciudades.includes(p.ciudad.toLowerCase())))
      continue;
    const ultimo = p.visto(llaveAnuncioVisto(a.id));
    if (fechaValida(ultimo) && diasEntre(ultimo, p.hoy) < Math.max(1, a.cadaDias)) continue;
    return a;
  }
  return null;
}

/**
 * El anuncio vigente hoy para ese público, sin mirar si ya lo vio (para la línea dentro del registro
 * del vehículo, que no es una ventana y no cuenta como «visto»).
 */
export function anuncioVigente(publico: PublicoAnuncio, hoy: string): AnuncioInterno | null {
  return anuncioParaMostrar({ publico, hoy, visto: () => null });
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

/** Lo que manda el servidor: una lista válida de avisos o null (entonces vale la que trae la app). */
export function anunciosDelServidor(respuesta: unknown): AnuncioInterno[] | null {
  const lista = (respuesta as { anuncios?: unknown } | null)?.anuncios;
  if (!Array.isArray(lista)) return null;
  const buenos = lista.filter(
    (a): a is AnuncioInterno =>
      !!a &&
      typeof a === 'object' &&
      typeof (a as AnuncioInterno).id === 'string' &&
      Array.isArray((a as AnuncioInterno).publico) &&
      typeof (a as AnuncioInterno).desde === 'string' &&
      typeof (a as AnuncioInterno).hasta === 'string' &&
      typeof (a as AnuncioInterno).enlace === 'string' &&
      typeof (a as AnuncioInterno).textos?.es?.titulo === 'string' &&
      typeof (a as AnuncioInterno).textos?.en?.titulo === 'string',
  );
  return buenos.length === lista.length ? buenos : null;
}
