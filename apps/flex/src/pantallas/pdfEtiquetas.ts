import QRCode from 'qrcode';
import { type IdiomaFlex, barrasCode128, formatearMonto } from '@tumbite/compartido';
import { pedir } from '../../../panel/src/panel/api';
import {
  type BytesLetraChina,
  cargarLetraChina,
  esLatina,
  letrasDelPdf,
  necesitaLetraChina,
} from './letrasPdf';

/**
 * C-FLEX-ETIQUETA-TERMICA (21 dic 2026, importadora de China) — todos los países. El PDF de las etiquetas de
 * un lote entero, una por página de 4 × 6 pulgadas (100 × 150 mm, la medida de las impresoras
 * térmicas de Zebra, Rollo o Xprinter que usan las bodegas). Se arma en la computadora de quien lo
 * pide, sin la ventana de impresión del navegador, para que miles de etiquetas salgan de un toque.
 * Los datos de entrega van en español (se entregan en Venezuela) y cada título lleva también su
 * inglés, para la bodega de origen en China. Nunca lleva el teléfono del destinatario
 * (C-FLEX-ETIQUETA).
 */

export type EtiquetaLote = {
  paqueteId: string;
  codigoEtiqueta: string;
  codigoSeguimiento: string;
  qr: string;
  referenciaExterna: string | null;
  destinatarioNombre: string;
  direccion: string;
  instrucciones?: string;
  referencias?: string;
  codigoPlus?: string | null;
  cobro?: { monto: number; moneda: string } | null;
  centro: string | null;
  ciudadCentro?: string | null;
  empresa: string;
  pieza: number;
  total: number;
  descripcion: string;
  pesoG?: number | null;
  largoCm?: number | null;
  anchoCm?: number | null;
  altoCm?: number | null;
};

export type FiltroLote =
  { importacion: string } | { lote: string } | { manifiesto: string } | { paquetes: string[] };

/** Medida de la etiqueta en puntos PDF: 4 × 6 pulgadas. */
export const PAGINA_4X6 = { ancho: 288, alto: 432 } as const;

/** Los títulos de la etiqueta, en los dos idiomas (español primero). */
export const TITULOS_ETIQUETA = {
  pieza: (n: number, de: number) => `Paquete ${n} de ${de} · Package ${n} of ${de}`,
  seguimiento: 'Código de seguimiento · Tracking number',
  destinatario: 'Destinatario · Ship to',
  centro: 'Centro · Hub',
  cobrar: 'Cobrar al entregar · Collect on delivery',
  referencia: 'Referencia · Reference',
  peso: 'Peso · Weight',
  medidas: 'Medidas · Size',
  remitente: 'Remitente · From',
  contenido: 'Contenido · Contents',
  lema: 'Divoox Flex · Entrega puerta a puerta · Door-to-door delivery',
} as const;

type TitulosEtiqueta = {
  [K in keyof typeof TITULOS_ETIQUETA]: K extends 'pieza'
    ? (n: number, de: number) => string
    : string;
};

/** C-FLEX-IDIOMA-CHINO: lo que suma el chino a cada título, como tercer idioma. */
const CHINO_ETIQUETA = {
  pieza: (n: number, de: number) => `第 ${n}/${de} 件`,
  seguimiento: '运单号',
  destinatario: '收件人',
  centro: '集散中心',
  cobrar: '货到付款',
  referencia: '参考号',
  peso: '重量',
  medidas: '尺寸',
  remitente: '寄件人',
  contenido: '品名',
  lema: '门到门配送',
} as const;

const TITULOS_CON_CHINO: TitulosEtiqueta = {
  pieza: (n, de) => `${TITULOS_ETIQUETA.pieza(n, de)} · ${CHINO_ETIQUETA.pieza(n, de)}`,
  seguimiento: `${TITULOS_ETIQUETA.seguimiento} · ${CHINO_ETIQUETA.seguimiento}`,
  destinatario: `${TITULOS_ETIQUETA.destinatario} · ${CHINO_ETIQUETA.destinatario}`,
  centro: `${TITULOS_ETIQUETA.centro} · ${CHINO_ETIQUETA.centro}`,
  cobrar: `${TITULOS_ETIQUETA.cobrar} · ${CHINO_ETIQUETA.cobrar}`,
  referencia: `${TITULOS_ETIQUETA.referencia} · ${CHINO_ETIQUETA.referencia}`,
  peso: `${TITULOS_ETIQUETA.peso} · ${CHINO_ETIQUETA.peso}`,
  medidas: `${TITULOS_ETIQUETA.medidas} · ${CHINO_ETIQUETA.medidas}`,
  remitente: `${TITULOS_ETIQUETA.remitente} · ${CHINO_ETIQUETA.remitente}`,
  contenido: `${TITULOS_ETIQUETA.contenido} · ${CHINO_ETIQUETA.contenido}`,
  lema: `${TITULOS_ETIQUETA.lema} · ${CHINO_ETIQUETA.lema}`,
};

/**
 * C-FLEX-IDIOMA-CHINO (22 dic 2026): con el panel de empresas en chino, cada título suma el chino como
 * tercer idioma («Destinatario · Ship to · 收件人»). En español e inglés, los de siempre.
 */
export function titulosEtiqueta(idioma: IdiomaFlex = 'es'): TitulosEtiqueta {
  return idioma === 'zh' ? TITULOS_CON_CHINO : TITULOS_ETIQUETA;
}

/**
 * Lo que Helvetica escribe tal cual. Lo demás se cambia por «?» en vez de romper el PDF. El chino no
 * pasa por aquí: lo escribe la letra china (C-FLEX-LETRA-CHINA, `letrasPdf.ts`).
 */
export function textoPdf(texto: string | null | undefined): string {
  return [...String(texto ?? '').normalize('NFC')]
    .map((ch) => (ch === '\n' || ch === '\t' ? ' ' : esLatina(ch) ? ch : '?'))
    .join('');
}

/** Trae todas las etiquetas del lote, de 500 en 500. */
export async function traerEtiquetasLote(
  base: string,
  empresaId: string,
  filtro: FiltroLote,
  alAvanzar?: (n: number) => void,
): Promise<EtiquetaLote[]> {
  const todas: EtiquetaLote[] = [];
  let despues: number | null = 0;
  const q =
    'importacion' in filtro
      ? `importacion=${encodeURIComponent(filtro.importacion)}`
      : 'lote' in filtro
        ? `lote=${encodeURIComponent(filtro.lote)}`
        : 'manifiesto' in filtro
          ? `manifiesto=${encodeURIComponent(filtro.manifiesto)}`
          : `paquetes=${encodeURIComponent(filtro.paquetes.join(','))}`;
  for (let vueltas = 0; despues !== null && vueltas < 100; vueltas++) {
    const r: { etiquetas: EtiquetaLote[]; siguiente: number | null } = await pedir(
      'GET',
      `${base}/empresas/${empresaId}/etiquetas-lote?${q}&despues=${despues}`,
    );
    todas.push(...r.etiquetas);
    alAvanzar?.(todas.length);
    despues = r.siguiente;
  }
  return todas;
}

const kilos = (g: number | null | undefined) =>
  typeof g === 'number' && g > 0 ? `${(g / 1000).toFixed(g % 1000 === 0 ? 0 : 1)} kg` : '-';
const medidas = (d: EtiquetaLote) =>
  d.largoCm && d.anchoCm && d.altoCm ? `${d.largoCm} x ${d.anchoCm} x ${d.altoCm} cm` : '-';

type Fuente = {
  widthOfTextAtSize: (t: string, s: number) => number;
  /** Con la letra china, lo que el PDF escribe de verdad (si no, `textoPdf`). */
  limpiar?: (t: string) => string;
};

/** Una palabra que no cabe sola en el renglón se parte por letras (el chino no lleva espacios). */
function partirPalabra(palabra: string, fuente: Fuente, tamano: number, ancho: number): string[] {
  if (fuente.widthOfTextAtSize(palabra, tamano) <= ancho) return [palabra];
  const piezas: string[] = [];
  let actual = '';
  for (const ch of palabra) {
    if (actual && fuente.widthOfTextAtSize(actual + ch, tamano) > ancho) {
      piezas.push(actual);
      actual = '';
    }
    actual += ch;
  }
  if (actual) piezas.push(actual);
  return piezas;
}

/**
 * C-FLEX-IDIOMA-CHINO: el tamaño de «Paquete 1 de 2» (7 puntos), achicado si hace falta para que nunca
 * pise el logo: en tres idiomas y con cientos de piezas el título es más largo.
 */
export function tamanoPieza(pieza: string, fuente: Fuente, anchoLogo: number): number {
  const espacio = PAGINA_4X6.ancho - 2 * 12 - anchoLogo - 8;
  return Math.min(7, espacio / Math.max(1, fuente.widthOfTextAtSize(pieza, 1)));
}

/** Parte un texto en renglones que caben en `ancho`, con un tope de renglones (el último con «…»). */
export function renglones(
  texto: string,
  fuente: Fuente,
  tamano: number,
  ancho: number,
  maximo: number,
): string[] {
  const limpio = fuente.limpiar ? fuente.limpiar(texto) : textoPdf(texto);
  const palabras = limpio
    .split(/\s+/)
    .filter(Boolean)
    .flatMap((p) => partirPalabra(p, fuente, tamano, ancho));
  const salida: string[] = [];
  let actual = '';
  for (const p of palabras) {
    const prueba = actual ? `${actual} ${p}` : p;
    if (fuente.widthOfTextAtSize(prueba, tamano) <= ancho) {
      actual = prueba;
      continue;
    }
    if (actual) salida.push(actual);
    actual = p;
    if (salida.length === maximo) break;
  }
  if (actual && salida.length < maximo) salida.push(actual);
  if (salida.length === maximo && palabras.join(' ') !== salida.join(' ')) {
    let ultimo = salida[maximo - 1] ?? '';
    while (ultimo && fuente.widthOfTextAtSize(`${ultimo}…`, tamano) > ancho)
      ultimo = ultimo.slice(0, -1);
    salida[maximo - 1] = `${ultimo}…`;
  }
  return salida;
}

/**
 * Arma el PDF: una etiqueta por página de 4 × 6 pulgadas. `alAvanzar` dice cuántas lleva, para la
 * barra de progreso. Devuelve los bytes del PDF.
 */
export async function pdfEtiquetas(
  etiquetas: EtiquetaLote[],
  opciones: {
    alAvanzar?: (n: number) => void;
    logo?: ArrayBuffer | null;
    /** La letra china ya bajada; si falta y algún texto la necesita, se baja aquí. */
    letraChina?: BytesLetraChina | null;
    /** C-FLEX-IDIOMA-CHINO: el idioma del panel; en chino, los títulos suman el chino. */
    idioma?: IdiomaFlex;
  } = {},
): Promise<Uint8Array> {
  const { PDFDocument, rgb } = await import('pdf-lib');
  const doc = await PDFDocument.create();
  doc.setTitle('Divoox Flex · Etiquetas');
  doc.setProducer('Divoox Flex');
  const hace = opciones.idioma === 'zh' || necesitaLetraChina(etiquetas);
  const china = !hace
    ? null
    : opciones.letraChina !== undefined
      ? opciones.letraChina
      : await cargarLetraChina();
  const { normal, negrita } = await letrasDelPdf(doc, china);
  // Sin la letra china (no se pudo bajar), los títulos van en español e inglés: nunca «???».
  const TITULOS = titulosEtiqueta(china ? opciones.idioma : 'es');
  const logo = opciones.logo ? await doc.embedPng(opciones.logo).catch(() => null) : null;
  const anchoLogo = logo
    ? (22 * logo.width) / logo.height
    : negrita.widthOfTextAtSize('Divoox', 18);
  const negro = rgb(0, 0, 0);
  const gris = rgb(0.35, 0.35, 0.35);
  const blanco = rgb(1, 1, 1);
  const { ancho: W, alto: H } = PAGINA_4X6;
  const M = 12;
  const util = W - 2 * M;

  for (const [i, d] of etiquetas.entries()) {
    const pagina = doc.addPage([W, H]);
    const texto = (t: string, x: number, y: number, tam: number, f = normal, color = negro) =>
      f.dibujar(pagina, t, { x, y, size: tam, color });
    const linea = (y: number) =>
      pagina.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 1, color: negro });
    let y = H - M;

    // Cabeza: logo y «Paquete 1 de 2».
    if (logo) {
      const alto = 22;
      pagina.drawImage(logo, {
        x: M,
        y: y - alto,
        width: (alto * logo.width) / logo.height,
        height: alto,
      });
    } else texto('Divoox', M, y - 18, 18, negrita);
    const pieza = TITULOS.pieza(d.pieza, d.total);
    const tamPieza = tamanoPieza(pieza, normal, anchoLogo);
    texto(pieza, W - M - normal.widthOfTextAtSize(pieza, tamPieza), y - 9, tamPieza, normal, gris);
    const lugar = negrita.limpiar(d.ciudadCentro || d.centro || '');
    if (lugar) {
      const tam = Math.min(14, (util * 0.55) / Math.max(1, negrita.widthOfTextAtSize(lugar, 1)));
      texto(lugar, W - M - negrita.widthOfTextAtSize(lugar, tam), y - 24, tam, negrita);
    }
    // C-FLEX-ETIQUETA-EMPRESA (21 dic 2026, Richard): el nombre de la empresa que usa Divoox Flex, en
    // texto plano y pequeño bajo el logo, para saber de quién es el paquete.
    if (d.empresa)
      texto(
        renglones(d.empresa, normal, 6.5, util * 0.45, 1)[0] ?? '',
        M,
        y - 31,
        6.5,
        normal,
        gris,
      );
    y -= 37;
    linea(y);

    // Seguimiento y barras (el código que lee la pistola es el identificador opaco de la etiqueta).
    y -= 10;
    texto(TITULOS.seguimiento, M, y, 6.5, normal, gris);
    y -= 18;
    texto(d.codigoSeguimiento, M, y, 17, negrita);
    y -= 6;
    const barras = barrasCode128(d.codigoEtiqueta);
    const ultima = barras[barras.length - 1];
    const modulos = ultima ? ultima.x + ultima.ancho : 1;
    const escala = util / (modulos + 20);
    const altoBarras = 58;
    for (const b of barras)
      pagina.drawRectangle({
        x: M + (b.x + 10) * escala,
        y: y - altoBarras,
        width: b.ancho * escala,
        height: altoBarras,
        color: negro,
      });
    y -= altoBarras + 10;
    const codigo = textoPdf(d.codigoEtiqueta);
    texto(codigo, M + (util - normal.widthOfTextAtSize(codigo, 7)) / 2, y, 7);
    y -= 6;
    linea(y);

    // Destinatario a la izquierda, QR a la derecha.
    const lado = 92;
    const anchoDestino = util - lado - 8;
    y -= 10;
    texto(TITULOS.destinatario, M, y, 6.5, normal, gris);
    const qr = QRCode.create(d.qr, { errorCorrectionLevel: 'M' });
    const n = qr.modules.size;
    const celda = lado / n;
    const qx = W - M - lado;
    const qy = y - lado + 4;
    for (let fila = 0; fila < n; fila++) {
      let inicio = -1;
      for (let col = 0; col <= n; col++) {
        const oscuro = col < n && qr.modules.get(fila, col);
        if (oscuro && inicio < 0) inicio = col;
        if (!oscuro && inicio >= 0) {
          pagina.drawRectangle({
            x: qx + inicio * celda,
            y: qy + (n - fila - 1) * celda,
            width: (col - inicio) * celda,
            height: celda,
            color: negro,
          });
          inicio = -1;
        }
      }
    }
    y -= 15;
    for (const r of renglones(d.destinatarioNombre, negrita, 12, anchoDestino, 2)) {
      texto(r, M, y, 12, negrita);
      y -= 14;
    }
    for (const r of renglones(d.direccion, normal, 9, anchoDestino, 4)) {
      texto(r, M, y, 9);
      y -= 11;
    }
    if (d.referencias)
      for (const r of renglones(`Ref.: ${d.referencias}`, normal, 8, anchoDestino, 2)) {
        texto(r, M, y, 8, normal, gris);
        y -= 10;
      }
    if (d.codigoPlus) {
      texto(d.codigoPlus, M, y, 10, negrita);
      y -= 12;
    }
    y = Math.min(y, qy - 8);

    // El monto a cobrar, en grande y en su recuadro.
    if (d.cobro) {
      const monto = formatearMonto(d.cobro.monto, d.cobro.moneda, 'es');
      pagina.drawRectangle({
        x: M,
        y: y - 30,
        width: util,
        height: 30,
        borderColor: negro,
        borderWidth: 1.5,
      });
      texto(TITULOS.cobrar, M + 6, y - 11, 6.5, normal, gris);
      texto(monto, W - M - 6 - negrita.widthOfTextAtSize(textoPdf(monto), 15), y - 22, 15, negrita);
      y -= 38;
    }
    linea(y);

    // Datos del paquete en dos columnas.
    const datos: [string, string][] = [
      [TITULOS.referencia, d.referenciaExterna ?? '-'],
      [TITULOS.peso, kilos(d.pesoG)],
      [TITULOS.medidas, medidas(d)],
      [TITULOS.contenido, d.descripcion || '-'],
    ];
    const media = util / 2;
    y -= 9;
    for (let k = 0; k < datos.length; k += 2) {
      for (const [j, par] of datos.slice(k, k + 2).entries()) {
        const x = M + j * media;
        texto(par[0], x, y, 6, normal, gris);
        const valor = renglones(par[1], negrita, 8, media - 6, 1)[0] ?? '';
        texto(valor, x, y - 10, 8, negrita);
      }
      y -= 22;
    }
    texto(TITULOS.remitente, M, y, 6, normal, gris);
    const remitente = [d.empresa, d.centro].filter(Boolean).join(' · ');
    texto(renglones(remitente || '-', negrita, 8, util, 1)[0] ?? '', M, y - 10, 8, negrita);

    // Franja negra con el lema, abajo.
    pagina.drawRectangle({ x: 0, y: 0, width: W, height: 18, color: negro });
    const lema = TITULOS.lema;
    texto(lema, (W - normal.widthOfTextAtSize(lema, 6.5)) / 2, 6, 6.5, normal, blanco);

    if (i % 50 === 49) {
      opciones.alAvanzar?.(i + 1);
      await new Promise((r) => setTimeout(r, 0));
    }
  }
  opciones.alAvanzar?.(etiquetas.length);
  return doc.save();
}

/** Baja el PDF con su nombre, sin abrir la ventana de impresión. */
export function bajarPdf(bytes: Uint8Array, nombre: string) {
  const blob = new Blob([bytes as BlobPart], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** El logo de la etiqueta (PNG del correo, que el PDF sabe poner). */
export async function logoEtiqueta(): Promise<ArrayBuffer | null> {
  try {
    const r = await fetch('/marca/divoox-logo-correo.png');
    return r.ok ? await r.arrayBuffer() : null;
  } catch {
    return null;
  }
}
