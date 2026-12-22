import type { Color, PDFDocument, PDFFont, PDFPage } from 'pdf-lib';
import { BASE_DATOS } from '../../../panel/src/panel/api';

/**
 * C-FLEX-LETRA-CHINA (22 dic 2026, importadora de China) — todos los países. Las letras de los PDF de
 * Divoox Flex (etiqueta 4 × 6 y manifiesto). Lo latino va con Helvetica, la letra de siempre. Lo que
 * Helvetica no tiene (chino, la coma y el punto chinos) va con Noto Sans SC, licencia OFL, que el
 * servidor entrega desde el almacén en `/datos/letras/`. Se baja SOLO si algún texto la necesita y se mete recortada a las letras usadas,
 * así que el PDF sigue liviano. Lo que tampoco está en la letra china sale como «?»: el PDF nunca se
 * rompe.
 */

const WIN_ANSI_EXTRA = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ');

/** ¿Helvetica (la letra base del PDF) escribe esta letra? */
export function esLatina(ch: string): boolean {
  const n = ch.codePointAt(0) ?? 0;
  return (n >= 0x20 && n <= 0x7e) || (n >= 0xa0 && n <= 0xff) || WIN_ANSI_EXTRA.has(ch);
}

/**
 * Las dos letras chinas, la normal y la negrita. Las genera `scripts/flex/fuente-china.py` en
 * `docs/letras-flex/` y las sube al almacén `scripts/flex/subir-letra-china.mjs`.
 */
export const RUTAS_LETRA_CHINA = {
  normal: '/datos/letras/noto-sans-sc-400.ttf',
  negrita: '/datos/letras/noto-sans-sc-700.ttf',
} as const;

export type BytesLetraChina = {
  normal: ArrayBuffer | Uint8Array;
  negrita: ArrayBuffer | Uint8Array;
};

/** ¿Algún texto trae letras que Helvetica no tiene? Entonces hace falta la letra china. */
export function necesitaLetraChina(textos: unknown): boolean {
  const todo = typeof textos === 'string' ? textos : JSON.stringify(textos ?? '');
  for (const ch of todo.normalize('NFC'))
    if (ch !== '\n' && ch !== '\t' && !esLatina(ch)) return true;
  return false;
}

/** Baja las dos letras chinas. Si no se pueden bajar, null: el PDF sale igual, con «?». */
export async function cargarLetraChina(): Promise<BytesLetraChina | null> {
  try {
    const [normal, negrita] = await Promise.all(
      [RUTAS_LETRA_CHINA.normal, RUTAS_LETRA_CHINA.negrita].map(async (ruta) => {
        const r = await fetch(`${BASE_DATOS}${ruta}`);
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return r.arrayBuffer();
      }),
    );
    if (!normal || !negrita) return null;
    return { normal, negrita };
  } catch {
    // Sin la letra china el PDF sale igual: las letras chinas quedan como «?» (nunca se rompe).
    return null;
  }
}

type Tramo = { texto: string; fuente: PDFFont };

/** Una letra del PDF que sabe escribir lo latino y lo chino en la misma línea. */
export type LetraPdf = {
  /** El texto tal como sale en el PDF (lo que ninguna letra tiene queda como «?»). */
  limpiar: (texto: string | null | undefined) => string;
  widthOfTextAtSize: (texto: string, tamano: number) => number;
  dibujar: (
    pagina: PDFPage,
    texto: string,
    o: { x: number; y: number; size: number; color: Color },
  ) => void;
};

function armarLetra(latina: PDFFont, china: PDFFont | null, tieneChina: (n: number) => boolean) {
  const tramos = (texto: string | null | undefined): Tramo[] => {
    const salida: Tramo[] = [];
    for (const original of String(texto ?? '').normalize('NFC')) {
      let ch = original === '\n' || original === '\t' ? ' ' : original;
      let fuente = latina;
      if (!esLatina(ch)) {
        if (china && tieneChina(ch.codePointAt(0) ?? 0)) fuente = china;
        else ch = '?';
      }
      const ultimo = salida[salida.length - 1];
      if (ultimo && ultimo.fuente === fuente) ultimo.texto += ch;
      else salida.push({ texto: ch, fuente });
    }
    return salida;
  };
  const letra: LetraPdf = {
    limpiar: (texto) =>
      tramos(texto)
        .map((t) => t.texto)
        .join(''),
    widthOfTextAtSize: (texto, tamano) =>
      tramos(texto).reduce((s, t) => s + t.fuente.widthOfTextAtSize(t.texto, tamano), 0),
    dibujar: (pagina, texto, o) => {
      let x = o.x;
      for (const t of tramos(texto)) {
        pagina.drawText(t.texto, { x, y: o.y, size: o.size, font: t.fuente, color: o.color });
        x += t.fuente.widthOfTextAtSize(t.texto, o.size);
      }
    },
  };
  return letra;
}

/**
 * Las dos letras del PDF (normal y negrita). Con `china` mete la letra china, recortada a lo que el
 * documento usa; sin ella, todo sale con Helvetica y lo que no tiene, como «?».
 */
export async function letrasDelPdf(
  doc: PDFDocument,
  china: BytesLetraChina | null,
): Promise<{ normal: LetraPdf; negrita: LetraPdf }> {
  const { StandardFonts } = await import('pdf-lib');
  const normal = await doc.embedFont(StandardFonts.Helvetica);
  const negrita = await doc.embedFont(StandardFonts.HelveticaBold);
  if (!china)
    return {
      normal: armarLetra(normal, null, () => false),
      negrita: armarLetra(negrita, null, () => false),
    };
  const modulo = await import('@pdf-lib/fontkit');
  const fontkit = modulo.default;
  doc.registerFontkit(fontkit);
  const meter = async (bytes: ArrayBuffer | Uint8Array) => {
    const datos = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    const fuente = await doc.embedFont(datos, { subset: true });
    const leida = fontkit.create(datos);
    return { fuente, tiene: (n: number) => leida.hasGlyphForCodePoint(n) };
  };
  const [cn, cnNegrita] = await Promise.all([meter(china.normal), meter(china.negrita)]);
  return {
    normal: armarLetra(normal, cn.fuente, cn.tiene),
    negrita: armarLetra(negrita, cnNegrita.fuente, cnNegrita.tiene),
  };
}
