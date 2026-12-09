import { ESTADOS_VE, estadosDelPais, sinAcentos } from './lugarCuenta';

/**
 * C-CIUDADES-MUNICIPIOS (8 dic 2026, orden de Richard: abrir Aragua con Maracay a la cabeza y después
 * Carabobo) — Venezuela (y cualquier país con estados en `lugarCuenta.ts`).
 *
 * El CATÁLOGO DE CIUDADES de Divoox: por cada ciudad, su estado, su municipio, los habitantes estimados,
 * la prioridad (1 a 3) y la zona de Divoox a la que pertenece. Lo carga el equipo desde el superadmin
 * (importando un JSON con el mismo formato de la lista de Richard, o una a una), sin tocar código.
 *
 * Con él se mide la PENETRACIÓN: cuántas cuentas de Divoox viven en cada municipio (clientes,
 * conductores y comercios, por el lugar que eligieron al registrarse) frente a sus habitantes.
 *
 * No es el catálogo de lugares donde vive la gente (ese es `catalogoLugares.ts`, de GeoNames, con
 * todos los pueblos): este es corto, lo escribe el equipo y nombra el municipio como lo escribió quien
 * lo cargó («Revenga»); por eso se casa con el municipio de la cuenta («José Rafael Revenga») sin
 * acentos y, si no hay uno igual, por palabras completas contenidas.
 *
 * Módulo puro: lo usan el servidor y el panel.
 */

/** Una fila tal cual viene en el JSON (el formato de `aragua.json`). */
export type FilaImportacionCiudad = {
  estado: string;
  ciudad: string;
  municipio: string;
  habitantes_estimados: number;
  prioridad: number;
  /** Opcional en el archivo: si falta, se usa la zona elegida al importar. */
  zona_id?: string | null;
  /** Opcional: el eje de campaña. Si falta, el de su prioridad en ese estado (`EJES_POR_ESTADO`). */
  eje?: string | null;
};

/** Una ciudad ya leída y lista para guardar. */
export type CiudadCatalogo = {
  id: string;
  pais: string;
  /** Código del estado de `lugarCuenta.ts` («D» = Aragua). */
  estadoCodigo: string;
  estado: string;
  ciudad: string;
  municipio: string;
  habitantes: number;
  prioridad: 1 | 2 | 3;
  /** El eje de campaña («Gran Maracay»); '' si no tiene. Agrupa ciudades para segmentar campañas. */
  eje: string;
  zonaId: string | null;
};

export const PRIORIDADES = [1, 2, 3] as const;
/** Tope de filas por archivo: un estado entero cabe de sobra (Zulia tiene 21 municipios). */
export const MAX_FILAS_IMPORTACION = 500;
const ZONA_VALIDA = /^[A-Za-z0-9_-]{1,40}$/;
export const MAX_LARGO_EJE = 60;

/**
 * Los ejes de campaña de cada estado por prioridad, como los nombró Richard (8 dic 2026). Un archivo
 * sin la columna «eje» toma estos; uno con «eje» manda lo suyo. Se editan desde el panel por ciudad.
 */
export const EJES_POR_ESTADO: ReadonlyMap<string, readonly [string, string, string]> = new Map([
  ['VE-D', ['Gran Maracay', 'Eje Este / Corredor Industrial', 'Costa, Montaña y Sur'] as const],
  ['VE-G', ['Gran Valencia', 'Eje Oriental e Industrial', 'Eje Costero y Occidental'] as const],
]);

/** El eje por defecto de una prioridad en un estado, o ''. */
export function ejePorDefecto(pais: string, estadoCodigo: string, prioridad: number): string {
  const ejes = EJES_POR_ESTADO.get(`${pais.toUpperCase()}-${estadoCodigo}`);
  return (ejes && [...ejes].find((_, i) => i + 1 === prioridad)) ?? '';
}

const plano = (t: string) => sinAcentos(t).replace(/ñ/g, 'n');
const slug = (t: string) => plano(t).replace(/ /g, '-');

/** El código del estado por su nombre («Aragua» → «D»), sin acentos ni mayúsculas. */
export function codigoEstado(pais: string, nombre: string): string | null {
  const p = plano(nombre);
  const e = estadosDelPais(pais).find((x) => plano(x.nombre) === p || plano(x.codigo) === p);
  return e?.codigo ?? null;
}

/** La llave fija de una ciudad: el mismo archivo importado dos veces no la duplica. */
export function idCiudad(pais: string, estadoCodigo: string, municipio: string, ciudad: string) {
  return `${pais.toUpperCase()}-${estadoCodigo}-${slug(municipio)}-${slug(ciudad)}`.slice(0, 120);
}

const texto = (v: unknown, max = 80) =>
  typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '';

/**
 * Lee UNA fila (del archivo o del formulario «Agregar ciudad»). Devuelve la ciudad o el problema dicho
 * en palabras (para mostrarlo con el número de la fila).
 */
export function leerFilaCiudad(
  fila: unknown,
  opciones: { pais?: string; zonaPorDefecto?: string | null } = {},
): { ok: true; ciudad: CiudadCatalogo } | { ok: false; error: string } {
  const pais = (opciones.pais ?? 'VE').toUpperCase();
  if (!fila || typeof fila !== 'object' || Array.isArray(fila))
    return { ok: false, error: 'No es una ciudad (faltan sus datos).' };
  const f = fila as Record<string, unknown>;
  const estado = texto(f.estado);
  const ciudad = texto(f.ciudad);
  const municipio = texto(f.municipio);
  if (!estado) return { ok: false, error: 'Falta el estado.' };
  if (!ciudad) return { ok: false, error: 'Falta la ciudad.' };
  if (!municipio) return { ok: false, error: 'Falta el municipio.' };
  const estadoCodigo = codigoEstado(pais, estado);
  if (!estadoCodigo) return { ok: false, error: `«${estado}» no es un estado de este país.` };
  const habitantes = Number(f.habitantes_estimados ?? f.habitantes);
  if (!Number.isInteger(habitantes) || habitantes < 0 || habitantes > 50_000_000)
    return { ok: false, error: 'Los habitantes estimados tienen que ser un número entero.' };
  const prioridad = Number(f.prioridad);
  if (!(PRIORIDADES as readonly number[]).includes(prioridad))
    return { ok: false, error: 'La prioridad va del 1 al 3.' };
  const zonaEscrita = texto(f.zona_id ?? f.zonaId, 40);
  const zona = zonaEscrita || (opciones.zonaPorDefecto ?? '');
  if (zona && !ZONA_VALIDA.test(zona))
    return { ok: false, error: `«${zona}» no es el código de una zona.` };
  const ejeEscrito = texto(f.eje, MAX_LARGO_EJE);
  const eje = ejeEscrito || ejePorDefecto(pais, estadoCodigo, prioridad);
  const nombreEstado =
    estadosDelPais(pais).find((e) => e.codigo === estadoCodigo)?.nombre ?? estado;
  return {
    ok: true,
    ciudad: {
      id: idCiudad(pais, estadoCodigo, municipio, ciudad),
      pais,
      estadoCodigo,
      estado: nombreEstado,
      ciudad,
      municipio,
      habitantes,
      prioridad: prioridad as 1 | 2 | 3,
      eje,
      zonaId: zona || null,
    },
  };
}

/**
 * Lee el archivo entero (lista de filas, o `{ ciudades: [...] }`). Las filas buenas se guardan y las
 * malas se cuentan con su número y su porqué: un archivo con una fila rota no se pierde entero.
 */
export function leerImportacionCiudades(
  datos: unknown,
  opciones: { pais?: string; zonaPorDefecto?: string | null } = {},
): { ciudades: CiudadCatalogo[]; errores: { fila: number; error: string }[] } {
  const lista = Array.isArray(datos)
    ? datos
    : datos &&
        typeof datos === 'object' &&
        Array.isArray((datos as { ciudades?: unknown }).ciudades)
      ? (datos as { ciudades: unknown[] }).ciudades
      : null;
  if (!lista)
    return {
      ciudades: [],
      errores: [{ fila: 0, error: 'El archivo tiene que ser una lista de ciudades.' }],
    };
  if (lista.length > MAX_FILAS_IMPORTACION)
    return {
      ciudades: [],
      errores: [
        {
          fila: 0,
          error: `Son ${lista.length} filas; carga hasta ${MAX_FILAS_IMPORTACION} por vez.`,
        },
      ],
    };
  const vistas = new Map<string, CiudadCatalogo>();
  const errores: { fila: number; error: string }[] = [];
  lista.forEach((f, i) => {
    const r = leerFilaCiudad(f, opciones);
    if (r.ok) vistas.set(r.ciudad.id, r.ciudad);
    else errores.push({ fila: i + 1, error: r.error });
  });
  return { ciudades: [...vistas.values()], errores };
}

const ERRORES_CIUDAD_EN: ReadonlyMap<string, string> = new Map([
  ['No es una ciudad (faltan sus datos).', 'This is not a city (its details are missing).'],
  ['Falta el estado.', 'The state is missing.'],
  ['Falta la ciudad.', 'The city is missing.'],
  ['Falta el municipio.', 'The municipality is missing.'],
  [
    'Los habitantes estimados tienen que ser un número entero.',
    'The estimated population has to be a whole number.',
  ],
  ['La prioridad va del 1 al 3.', 'Priority goes from 1 to 3.'],
  ['El archivo tiene que ser una lista de ciudades.', 'The file has to be a list of cities.'],
]);

/** El error de una fila de la importación, en el idioma de quien la carga (el panel en inglés). */
export function errorCiudadEnIdioma(error: string, idioma: 'es' | 'en'): string {
  if (idioma === 'es') return error;
  const fijo = ERRORES_CIUDAD_EN.get(error);
  if (fijo) return fijo;
  const estado = /^«(.*)» no es un estado de este país\.$/.exec(error);
  if (estado) return `“${estado[1]}” is not a state of this country.`;
  const zona = /^«(.*)» no es el código de una zona\.$/.exec(error);
  if (zona) return `“${zona[1]}” is not a zone code.`;
  const filas = /^Son (\d+) filas; carga hasta (\d+) por vez\.$/.exec(error);
  if (filas) return `There are ${filas[1]} rows; load up to ${filas[2]} at a time.`;
  return error;
}

// ───────────────────────── Casar las cuentas con las ciudades ─────────────────────────

/** ¿El municipio de la cuenta es el del catálogo? Igual sin acentos, o uno contiene al otro por palabras. */
export function municipioCoincide(delCatalogo: string, deLaCuenta: string): boolean {
  const a = plano(delCatalogo);
  const b = plano(deLaCuenta);
  if (!a || !b) return false;
  if (a === b) return true;
  const contiene = (largo: string, corto: string) => ` ${largo} `.includes(` ${corto} `);
  return contiene(a, b) || contiene(b, a);
}

/** Lo que cuenta el servidor: cuentas por rol en cada lugar (estado, municipio y ciudad de la cuenta). */
export type ConteoLugar = {
  estado: string;
  municipio: string | null;
  ciudad: string | null;
  clientes: number;
  conductores: number;
  comercios: number;
  /** Conductores con su identidad aprobada y comercios aprobados. */
  verificados: number;
  /** Conductores y comercios que todavía no están aprobados (y no fueron rechazados). */
  pendientes: number;
};

export type FilaPenetracion = CiudadCatalogo & {
  clientes: number;
  conductores: number;
  comercios: number;
  registrados: number;
  verificados: number;
  pendientes: number;
  /** Porcentaje de los habitantes estimados con cuenta en Divoox (null si no hay habitantes). */
  penetracion: number | null;
};

/**
 * La ciudad del catálogo de un lugar de cuenta (estado, municipio y ciudad), o null. UNA sola:
 * 1. la del mismo estado cuyo municipio y nombre coinciden;
 * 2. si no, la del mismo municipio (exacto antes que contenido); si el municipio tiene varias
 *    ciudades en el catálogo, la de más habitantes.
 * Lo que no cae en ninguna ciudad del catálogo queda fuera (vive en otro municipio). La usan la tabla
 * de penetración y el filtro de Verificaciones: las dos cuentan a la misma persona en el mismo lugar.
 */
export function ciudadDeLugar(
  ciudades: readonly CiudadCatalogo[],
  estado: string,
  municipio: string | null | undefined,
  ciudad: string | null | undefined,
): CiudadCatalogo | null {
  if (!municipio) return null;
  const delEstado = ciudades.filter((c) => c.estadoCodigo === estado);
  const exactas = delEstado.filter((c) => plano(c.municipio) === plano(municipio));
  const mismas = exactas.length
    ? exactas
    : delEstado.filter((c) => municipioCoincide(c.municipio, municipio));
  if (!mismas.length) return null;
  const porNombre = ciudad ? mismas.find((c) => plano(c.ciudad) === plano(ciudad)) : undefined;
  return (
    porNombre ??
    [...mismas].sort(
      (a, b) => b.habitantes - a.habitantes || a.ciudad.localeCompare(b.ciudad),
    )[0] ??
    null
  );
}

/** Reparte los conteos en las ciudades del catálogo (cada conteo en UNA, con `ciudadDeLugar`). */
export function penetracionPorCiudad(
  ciudades: readonly CiudadCatalogo[],
  conteos: readonly ConteoLugar[],
): FilaPenetracion[] {
  const filas = new Map<string, FilaPenetracion>(
    ciudades.map((c) => [
      c.id,
      {
        ...c,
        clientes: 0,
        conductores: 0,
        comercios: 0,
        registrados: 0,
        verificados: 0,
        pendientes: 0,
        penetracion: null,
      },
    ]),
  );
  for (const k of conteos) {
    const destino = ciudadDeLugar(ciudades, k.estado, k.municipio, k.ciudad);
    const f = destino ? filas.get(destino.id) : undefined;
    if (!f) continue;
    f.clientes += k.clientes;
    f.conductores += k.conductores;
    f.comercios += k.comercios;
    f.verificados += k.verificados;
    f.pendientes += k.pendientes;
  }
  return [...filas.values()]
    .map((f) => {
      const registrados = f.clientes + f.conductores + f.comercios;
      return {
        ...f,
        registrados,
        penetracion: f.habitantes > 0 ? (registrados / f.habitantes) * 100 : null,
      };
    })
    .sort(
      (a, b) =>
        a.estado.localeCompare(b.estado) ||
        a.prioridad - b.prioridad ||
        b.habitantes - a.habitantes ||
        a.ciudad.localeCompare(b.ciudad),
    );
}

/** La penetración escrita: «0,04 %», con más decimales cuanto más chica (nunca «0 %» si hay alguien). */
export function penetracionEscrita(p: number | null, idioma: 'es' | 'en'): string {
  if (p === null) return '—';
  if (p > 0 && p < 0.001) return idioma === 'es' ? 'menos de 0,001 %' : 'under 0.001 %';
  const decimales = p === 0 ? 0 : p < 0.01 ? 3 : p < 1 ? 2 : 1;
  return `${p.toLocaleString(idioma === 'es' ? 'es-VE' : 'en-US', {
    minimumFractionDigits: decimales,
    maximumFractionDigits: decimales,
  })} %`;
}

// ───────────────────────── Segmentar campañas: ejes, orden y CSV ─────────────────────────

export type SumaEje = {
  eje: string;
  /** La prioridad más alta (el número más chico) de sus ciudades. */
  prioridad: number;
  ciudades: number;
  habitantes: number;
  registrados: number;
  penetracion: number | null;
};

/** Suma de habitantes y cuentas por eje, en el orden de su prioridad y luego de sus habitantes. */
export function sumaPorEje(filas: readonly FilaPenetracion[]): SumaEje[] {
  const ejes = new Map<string, SumaEje>();
  for (const f of filas) {
    const s = ejes.get(f.eje) ?? {
      eje: f.eje,
      prioridad: f.prioridad,
      ciudades: 0,
      habitantes: 0,
      registrados: 0,
      penetracion: null,
    };
    s.prioridad = Math.min(s.prioridad, f.prioridad);
    s.ciudades += 1;
    s.habitantes += f.habitantes;
    s.registrados += f.registrados;
    ejes.set(f.eje, s);
  }
  return [...ejes.values()]
    .map((s) => ({
      ...s,
      penetracion: s.habitantes > 0 ? (s.registrados / s.habitantes) * 100 : null,
    }))
    .sort((a, b) => a.prioridad - b.prioridad || b.habitantes - a.habitantes);
}

export type OrdenCiudades = 'habitantes' | 'prioridad' | 'penetracion' | 'registrados';

/** Ordena las filas por una columna (mayor primero; la prioridad, 1 primero). */
export function ordenarCiudades(
  filas: readonly FilaPenetracion[],
  orden: OrdenCiudades,
  ascendente = orden === 'prioridad',
): FilaPenetracion[] {
  const valor = (f: FilaPenetracion) =>
    orden === 'habitantes'
      ? f.habitantes
      : orden === 'prioridad'
        ? f.prioridad
        : orden === 'registrados'
          ? f.registrados
          : (f.penetracion ?? -1);
  return [...filas].sort((a, b) => {
    const d = valor(a) - valor(b);
    return (ascendente ? d : -d) || b.habitantes - a.habitantes || a.ciudad.localeCompare(b.ciudad);
  });
}

/** Un valor de CSV: entre comillas si hace falta, y sin fórmulas (una celda que empieza con = + - @). */
function celdaCsv(v: string | number | null): string {
  if (v === null) return '';
  if (typeof v === 'number') return String(v);
  const seguro = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[",;\n\r]/.test(seguro) ? `"${seguro.replace(/"/g, '""')}"` : seguro;
}

const COLUMNAS_CSV = {
  es: [
    'Estado',
    'Ciudad',
    'Municipio',
    'Eje',
    'Prioridad',
    'Zona',
    'Habitantes estimados',
    'Clientes',
    'Conductores',
    'Comercios',
    'Registrados',
    'Penetración (%)',
    'Verificados',
    'Pendientes',
  ],
  en: [
    'State',
    'City',
    'Municipality',
    'Axis',
    'Priority',
    'Zone',
    'Estimated population',
    'Customers',
    'Drivers',
    'Businesses',
    'Registered',
    'Penetration (%)',
    'Verified',
    'Pending',
  ],
} as const;

/**
 * La tabla en CSV para segmentar campañas (Excel y Google Sheets la abren tal cual). La penetración va
 * como número con punto decimal y cuatro decimales, para poder ordenarla y sumarla en la hoja.
 */
export function csvPenetracion(filas: readonly FilaPenetracion[], idioma: 'es' | 'en'): string {
  const lineas = [(idioma === 'en' ? COLUMNAS_CSV.en : COLUMNAS_CSV.es).join(',')];
  for (const f of filas)
    lineas.push(
      [
        f.estado,
        f.ciudad,
        f.municipio,
        f.eje,
        f.prioridad,
        f.zonaId ?? '',
        f.habitantes,
        f.clientes,
        f.conductores,
        f.comercios,
        f.registrados,
        f.penetracion === null ? null : Number(f.penetracion.toFixed(4)),
        f.verificados,
        f.pendientes,
      ]
        .map(celdaCsv)
        .join(','),
    );
  // Con BOM: Excel lee los acentos bien.
  return `\uFEFF${lineas.join('\r\n')}\r\n`;
}

/** Los estados de Venezuela que el panel ofrece al agregar una ciudad a mano. */
export const ESTADOS_CATALOGO_VE = ESTADOS_VE;
