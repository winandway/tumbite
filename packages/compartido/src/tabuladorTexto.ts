/**
 * C-TABULADOR-SECTORES (8 dic 2026, Richard: el tabulador de Ciudad Guayana «exacto y serio») — todos los
 * países. Lee un tabulador escrito a mano o pegado de una hoja de cálculo. Una sola pieza: la usan el
 * panel (vista previa de «Importar») y el servidor (lo que se guarda).
 *
 * Formatos que entiende, una línea por sector:
 * - El del equipo: «Core 8 · Zona 3 · 8 a 14 km · moto $5,00 · carro $7,50».
 * - CSV o columnas de una hoja (separadas por punto y coma, tabulador o coma):
 *   «sector;zona;moto;carro» y, si se quiere, «;lat;lng». La primera fila puede ser el título.
 * Los precios aceptan «$1,30», «1.30» o «1,3». Salen en centavos.
 */

export type SectorLeido = {
  nombre: string;
  /** La zona del tabulador (1, 2, 3…). */
  zona: number;
  /** Lo que dice la zona («8 a 14 km», «San Félix»), si lo trae. */
  rango: string | null;
  /** En centavos (null = ese vehículo no tiene precio en esa línea). */
  moto: number | null;
  carro: number | null;
  lat: number | null;
  lng: number | null;
};

export type ErrorTabulador = { linea: number; texto: string; motivo: string };

export const TOPE_SECTORES_TABULADOR = 300;

/** «$1,30», «1.30», «1,3», «2» → centavos; null si no es un precio. */
export function centavosDeTexto(t: string): number | null {
  const limpio = t.replace(/usd|us\$|\$|bs\.?/gi, '').replace(/\s+/g, '');
  if (!limpio) return null;
  const n = Number(
    limpio.includes(',') && !limpio.includes('.') ? limpio.replace(',', '.') : limpio,
  );
  if (!Number.isFinite(n) || n <= 0 || n > 100_000) return null;
  return Math.round(n * 100);
}

/** Separa una línea de CSV respetando comillas («"Core 8, sur";3;5;7»). */
function columnas(linea: string): string[] {
  const sep = linea.includes(';') ? ';' : linea.includes('\t') ? '\t' : ',';
  const out: string[] = [];
  let actual = '';
  let comillas = false;
  for (const ch of linea) {
    if (ch === '"') comillas = !comillas;
    else if (ch === sep && !comillas) {
      out.push(actual.trim());
      actual = '';
    } else actual += ch;
  }
  out.push(actual.trim());
  return out;
}

function numero(t: string | undefined): number | null {
  if (t == null || t.trim() === '') return null;
  const n = Number(t.trim().replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

function lineaDelEquipo(partes: string[]): Omit<SectorLeido, 'lat' | 'lng'> | string {
  const nombre = partes[0]?.trim() ?? '';
  let zona: number | null = null;
  let rango: string | null = null;
  let moto: number | null = null;
  let carro: number | null = null;
  for (const p0 of partes.slice(1)) {
    const p = p0.trim();
    const z = /^zona\s*(\d{1,2})$/i.exec(p);
    const m = /^moto\s*:?\s*(.+)$/i.exec(p);
    const c = /^carro\s*:?\s*(.+)$/i.exec(p);
    if (z) zona = Number(z[1]);
    else if (m) moto = centavosDeTexto(m[1] ?? '');
    else if (c) carro = centavosDeTexto(c[1] ?? '');
    else if (p) rango = p;
  }
  if (zona == null) return 'Falta la zona («Zona 3»).';
  if (moto == null && carro == null) return 'Falta el precio de moto o de carro.';
  return { nombre, zona, rango, moto, carro };
}

/** Lee el texto entero: los sectores buenos y, aparte, cada línea mala con su número y su motivo. */
export function leerTabulador(texto: string): {
  sectores: SectorLeido[];
  errores: ErrorTabulador[];
} {
  const sectores: SectorLeido[] = [];
  const errores: ErrorTabulador[] = [];
  const vistos = new Set<string>();
  const lineas = texto.split(/\r?\n/);
  lineas.forEach((crudo, i) => {
    const t = crudo.trim();
    if (!t) return;
    const linea = i + 1;
    let s: SectorLeido | string;
    if (t.includes('·')) {
      const r = lineaDelEquipo(t.split('·'));
      s = typeof r === 'string' ? r : { ...r, lat: null, lng: null };
      // El título del equipo («Precios del tabulador de…») no trae zona ni precio: se salta callado.
      if (typeof s === 'string' && !/zona\s*\d/i.test(t)) return;
    } else {
      const c = columnas(t);
      const zona = numero(c[1]);
      if (zona == null) {
        // La primera línea con texto puede ser el título o los nombres de las columnas: se salta.
        if (!sectores.length && !errores.length) return;
        s = 'La segunda columna tiene que ser la zona (un número).';
      } else {
        const moto = c[2] ? centavosDeTexto(c[2]) : null;
        const carro = c[3] ? centavosDeTexto(c[3]) : null;
        s =
          moto == null && carro == null
            ? 'Falta el precio de moto o de carro.'
            : {
                nombre: c[0] ?? '',
                zona,
                rango: null,
                moto,
                carro,
                lat: numero(c[4]),
                lng: numero(c[5]),
              };
      }
    }
    if (typeof s === 'string') {
      errores.push({ linea, texto: t.slice(0, 120), motivo: s });
      return;
    }
    s.nombre = s.nombre.replace(/\s+/g, ' ').trim();
    if (s.nombre.length < 2 || s.nombre.length > 80) {
      errores.push({ linea, texto: t.slice(0, 120), motivo: 'Escribe el nombre del sector.' });
      return;
    }
    if (!Number.isInteger(s.zona) || s.zona < 1 || s.zona > 20) {
      errores.push({ linea, texto: t.slice(0, 120), motivo: 'La zona va del 1 al 20.' });
      return;
    }
    const conPunto = s.lat != null && s.lng != null;
    if (
      (s.lat != null || s.lng != null) &&
      (!conPunto || Math.abs(s.lat ?? 99) > 90 || Math.abs(s.lng ?? 999) > 180)
    ) {
      errores.push({ linea, texto: t.slice(0, 120), motivo: 'El punto (lat, lng) no es válido.' });
      return;
    }
    const clave = s.nombre.toLowerCase();
    if (vistos.has(clave)) {
      errores.push({ linea, texto: t.slice(0, 120), motivo: 'Ese sector ya está más arriba.' });
      return;
    }
    if (sectores.length >= TOPE_SECTORES_TABULADOR) {
      errores.push({
        linea,
        texto: t.slice(0, 120),
        motivo: `Caben ${TOPE_SECTORES_TABULADOR} sectores por ciudad.`,
      });
      return;
    }
    vistos.add(clave);
    sectores.push(s);
  });
  return { sectores, errores };
}

/** La etiqueta de la zona que se guarda con cada ruta: «Zona 3 · 8 a 14 km». */
export const grupoDeZona = (zona: number, rango: string | null): string =>
  rango ? `Zona ${zona} · ${rango}`.slice(0, 60) : `Zona ${zona}`;

/** La zona y lo que dice, leídas de la etiqueta guardada («Zona 3 · 8 a 14 km» → 3, «8 a 14 km»). */
export function zonaDeGrupo(grupo: string | null | undefined): {
  zona: number | null;
  rango: string | null;
} {
  const [cabeza = '', ...resto] = (grupo ?? '').split('·');
  const m = /^zona\s*(\d{1,2})$/i.exec(cabeza.trim());
  if (!m) return { zona: null, rango: null };
  return { zona: Number(m[1]), rango: resto.join('·').trim() || null };
}
