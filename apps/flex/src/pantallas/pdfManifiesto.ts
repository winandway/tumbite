import { type IdiomaFlex, formatearMonto } from '@tumbite/compartido';
import { pedir } from '../../../panel/src/panel/api';
import { renglones, textoPdf } from './pdfEtiquetas';
import {
  type BytesLetraChina,
  cargarLetraChina,
  letrasDelPdf,
  necesitaLetraChina,
} from './letrasPdf';

/**
 * C-FLEX-MANIFIESTO (21 dic 2026, importadora de China) — todos los países. El manifiesto de carga (la
 * «pre-alerta» que la importadora le manda a la empresa de carga antes de que el contenedor salga) en
 * dos formas: un PDF vertical con el logo arriba, para imprimir y firmar, y un CSV que abre en Excel
 * para el sistema de la empresa de carga. Los títulos van en español y en inglés.
 */

export type DatosManifiesto = {
  id: string;
  tipo: 'origen' | 'troncal';
  nombre: string;
  centroOrigen: string | null;
  centroDestino: string | null;
  referenciaCarga: string;
  transportista: string;
  bultos: number;
  estado: string;
  enviadoEn: string | null;
  creadoEn: string;
  total: number;
};

export type PaqueteManifiesto = {
  codigoSeguimiento: string;
  codigoEtiqueta: string;
  bulto: string | null;
  referenciaExterna: string | null;
  destinatario: string;
  documento: string;
  telefono: string;
  direccion: string;
  descripcion: string;
  pesoG: number | null;
  cobro: { monto: number; moneda: string } | null;
  estado: string;
  recibidoEn: string | null;
};

/** Todos los paquetes del manifiesto, de 500 en 500. */
export async function traerPaquetesManifiesto(
  base: string,
  empresaId: string,
  manifiestoId: string,
): Promise<PaqueteManifiesto[]> {
  const todos: PaqueteManifiesto[] = [];
  let despues: number | null = 0;
  for (let vueltas = 0; despues !== null && vueltas < 100; vueltas++) {
    const r: { paquetes: PaqueteManifiesto[]; siguiente: number | null } = await pedir(
      'GET',
      `${base}/empresas/${empresaId}/manifiestos/${manifiestoId}/paquetes?despues=${despues}`,
    );
    todos.push(...r.paquetes);
    despues = r.siguiente;
  }
  return todos;
}

// C-FLEX-IDIOMA-CHINO: el tercer elemento es el chino, que se suma cuando el panel está en chino.
const COLUMNAS_CSV = [
  ['n', 'N.º / No.', '序号'],
  ['codigoSeguimiento', 'Código de seguimiento / Tracking number', '运单号'],
  ['codigoEtiqueta', 'Código de etiqueta / Label code', '面单条码'],
  ['referenciaExterna', 'Referencia / Reference', '参考号'],
  ['bulto', 'Bulto / Bag', '集包袋'],
  ['destinatario', 'Destinatario / Consignee', '收件人'],
  ['documento', 'Documento / ID', '证件号码'],
  ['telefono', 'Teléfono / Phone', '电话'],
  ['direccion', 'Dirección / Address', '地址'],
  ['descripcion', 'Contenido / Contents', '品名'],
  ['peso', 'Peso kg / Weight kg', '重量 kg'],
  ['cobro', 'Cobrar al entregar / Collect on delivery', '货到付款'],
] as const;

type DatoManifiesto =
  | 'empresa'
  | 'manifiesto'
  | 'guia'
  | 'transportista'
  | 'origen'
  | 'destino'
  | 'paquetes'
  | 'bultos'
  | 'peso'
  | 'fecha';

const TITULOS_ES_EN = {
  titulo: (tipo: DatosManifiesto['tipo']) =>
    tipo === 'troncal'
      ? 'Manifiesto de traslado · Transfer manifest'
      : 'Manifiesto de carga · Cargo manifest',
  datos: [
    ['Empresa · Shipper', 'empresa'],
    ['Manifiesto · Manifest', 'manifiesto'],
    ['Guía de carga · Bill of lading / AWB', 'guia'],
    ['Transportista · Carrier', 'transportista'],
    ['Sale de · From', 'origen'],
    ['Llega a · To', 'destino'],
    ['Paquetes · Parcels', 'paquetes'],
    ['Bultos · Bags', 'bultos'],
    ['Peso total · Total weight', 'peso'],
    ['Fecha · Date', 'fecha'],
  ] as [string, DatoManifiesto][],
  columnas: [
    { t: 'N.º', w: 26 },
    { t: 'Seguimiento / Tracking', w: 92 },
    { t: 'Ref.', w: 62 },
    { t: 'Destinatario / Consignee', w: 120 },
    { t: 'Documento / ID', w: 64 },
    { t: 'Ciudad / City', w: 82 },
    { t: 'Kg', w: 34 },
    { t: 'Bulto / Bag', w: 52 },
  ] as { t: string; w: number; zh?: string }[],
  pagina: (n: number) => `Página ${n} / Page ${n}`,
  firmas: ['Entrega · Released by', 'Recibe · Received by'],
};

const CHINO_DATOS = new Map<DatoManifiesto, string>([
  ['empresa', '发货人'],
  ['manifiesto', '舱单'],
  ['guia', '提单号 / 空运单号'],
  ['transportista', '承运商'],
  ['origen', '始发地'],
  ['destino', '目的地'],
  ['paquetes', '包裹数'],
  ['bultos', '集包袋数'],
  ['peso', '总重量'],
  ['fecha', '日期'],
]);
const CHINO_COLUMNAS = ['序号', '运单号', '参考号', '收件人', '证件号码', '城市', '重量', '集包袋'];

/**
 * C-FLEX-IDIOMA-CHINO (22 dic 2026): los títulos del manifiesto. Con el panel de empresas en chino, cada
 * uno suma el chino como tercer idioma; en las columnas de la tabla, el chino va en un segundo renglón.
 */
export function titulosManifiesto(idioma: IdiomaFlex = 'es') {
  if (idioma !== 'zh') return TITULOS_ES_EN;
  return {
    titulo: (tipo: DatosManifiesto['tipo']) =>
      `${TITULOS_ES_EN.titulo(tipo)} · ${tipo === 'troncal' ? '调拨舱单' : '货物舱单'}`,
    datos: TITULOS_ES_EN.datos.map(([t, k]): [string, DatoManifiesto] => [
      `${t} · ${CHINO_DATOS.get(k) ?? ''}`,
      k,
    ]),
    columnas: TITULOS_ES_EN.columnas.map((c, i) => ({ ...c, zh: CHINO_COLUMNAS.at(i) ?? '' })),
    pagina: (n: number) => `${TITULOS_ES_EN.pagina(n)} / 第 ${n} 页`,
    firmas: [`${TITULOS_ES_EN.firmas[0]} · 交货人`, `${TITULOS_ES_EN.firmas[1]} · 收货人`],
  };
}

/**
 * Una celda de CSV a prueba de Excel: entre comillas, y sin que un texto que empieza con «=», «+»,
 * «-» o «@» se ejecute como fórmula al abrirlo (inyección de fórmulas).
 */
export function celdaCsv(valor: unknown): string {
  let s = String(valor ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

/** El CSV del manifiesto, con BOM para que Excel lea bien los acentos. */
export function csvManifiesto(paquetes: PaqueteManifiesto[], idioma: IdiomaFlex = 'es'): string {
  const filas = paquetes.map((p, i) => {
    const valores: Record<(typeof COLUMNAS_CSV)[number][0], unknown> = {
      n: i + 1,
      codigoSeguimiento: p.codigoSeguimiento,
      codigoEtiqueta: p.codigoEtiqueta,
      referenciaExterna: p.referenciaExterna ?? '',
      bulto: p.bulto ?? '',
      destinatario: p.destinatario,
      documento: p.documento,
      telefono: p.telefono,
      direccion: p.direccion,
      descripcion: p.descripcion,
      peso: typeof p.pesoG === 'number' ? (p.pesoG / 1000).toFixed(2) : '',
      cobro: p.cobro ? formatearMonto(p.cobro.monto, p.cobro.moneda, 'es') : '',
    };
    const mapa = new Map(Object.entries(valores));
    return COLUMNAS_CSV.map(([k]) => celdaCsv(mapa.get(k))).join(',');
  });
  const cabeza = COLUMNAS_CSV.map(([, t, zh]) => celdaCsv(idioma === 'zh' ? `${t} / ${zh}` : t));
  return `\uFEFF${[cabeza.join(','), ...filas].join('\r\n')}\r\n`;
}

export function bajarTexto(texto: string, nombre: string, tipo: string) {
  const url = URL.createObjectURL(new Blob([texto], { type: tipo }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/** El PDF del manifiesto: hoja carta vertical, logo arriba, una fila por paquete. */
export async function pdfManifiesto(
  m: DatosManifiesto,
  empresa: string,
  paquetes: PaqueteManifiesto[],
  logo: ArrayBuffer | null,
  /** C-FLEX-LETRA-CHINA: la letra china ya bajada; si falta y algún texto la necesita, se baja aquí. */
  letraChina?: BytesLetraChina | null,
  /** C-FLEX-IDIOMA-CHINO: el idioma del panel; en chino, los títulos suman el chino. */
  idioma: IdiomaFlex = 'es',
): Promise<Uint8Array> {
  const { PDFDocument, rgb } = await import('pdf-lib');
  const doc = await PDFDocument.create();
  doc.setTitle(textoPdf(`Manifiesto ${m.nombre}`));
  doc.setProducer('Divoox Flex');
  const hace = idioma === 'zh' || necesitaLetraChina([m, empresa, paquetes]);
  const china = !hace ? null : letraChina !== undefined ? letraChina : await cargarLetraChina();
  const { normal, negrita } = await letrasDelPdf(doc, china);
  // Sin la letra china (no se pudo bajar), los títulos van en español e inglés: nunca «???».
  const T = titulosManifiesto(china ? idioma : 'es');
  const imagen = logo ? await doc.embedPng(logo).catch(() => null) : null;
  const negro = rgb(0, 0, 0);
  const gris = rgb(0.4, 0.4, 0.4);
  const W = 612;
  const H = 792;
  const M = 40;
  // Columnas de la tabla: x y ancho.
  const cols = T.columnas;
  const pesoTotal = paquetes.reduce((s, p) => s + (typeof p.pesoG === 'number' ? p.pesoG : 0), 0);
  let pagina = doc.addPage([W, H]);
  let y = H - M;
  let numeroPagina = 1;
  const texto = (t: string, x: number, yy: number, tam: number, f = normal, color = negro) =>
    f.dibujar(pagina, t, { x, y: yy, size: tam, color });
  const cabezaTabla = () => {
    let x = M;
    for (const c of cols) {
      texto(c.t, x, y, 7, negrita);
      if (c.zh) texto(c.zh, x, y - 9, 7, negrita);
      x += c.w;
    }
    // En chino, la cabeza de la tabla lleva un segundo renglón.
    y -= cols.some((c) => c.zh) ? 13 : 4;
    pagina.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.8, color: negro });
    y -= 11;
  };
  const pie = () =>
    texto(`Divoox Flex · ${m.nombre} · ${T.pagina(numeroPagina)}`, M, 22, 7, normal, gris);

  // Cabeza: logo y título.
  if (imagen) {
    const alto = 26;
    pagina.drawImage(imagen, {
      x: M,
      y: y - alto,
      width: (alto * imagen.width) / imagen.height,
      height: alto,
    });
  } else texto('Divoox', M, y - 20, 20, negrita);
  const titulo = T.titulo(m.tipo);
  texto(titulo, W - M - negrita.widthOfTextAtSize(titulo, 13), y - 16, 13, negrita);
  y -= 46;
  const valores = new Map<DatoManifiesto, string>([
    ['empresa', empresa],
    ['manifiesto', m.nombre],
    ['guia', m.referenciaCarga || '-'],
    ['transportista', m.transportista || '-'],
    ['origen', m.centroOrigen || '-'],
    ['destino', m.centroDestino || '-'],
    ['paquetes', String(paquetes.length)],
    ['bultos', String(m.bultos || '-')],
    ['peso', `${(pesoTotal / 1000).toFixed(2)} kg`],
    ['fecha', (m.enviadoEn ?? m.creadoEn ?? '').slice(0, 10)],
  ]);
  const datos: [string, string][] = T.datos.map(([t, k]) => [t, valores.get(k) ?? '-']);
  for (let i = 0; i < datos.length; i += 2) {
    for (const [j, par] of datos.slice(i, i + 2).entries()) {
      const x = M + j * ((W - 2 * M) / 2);
      texto(par[0], x, y, 7, normal, gris);
      texto(
        renglones(par[1], negrita, 10, (W - 2 * M) / 2 - 10, 1)[0] ?? '',
        x,
        y - 12,
        10,
        negrita,
      );
    }
    y -= 28;
  }
  y -= 6;
  cabezaTabla();
  for (const [i, p] of paquetes.entries()) {
    if (y < M + 30) {
      pie();
      pagina = doc.addPage([W, H]);
      numeroPagina += 1;
      y = H - M;
      cabezaTabla();
    }
    const partes = p.direccion.split(',').map((s) => s.trim());
    const ciudad = partes.length > 1 ? (partes[partes.length - 2] ?? '') : (partes[0] ?? '');
    const celdas = [
      String(i + 1),
      p.codigoSeguimiento,
      p.referenciaExterna ?? '',
      p.destinatario,
      p.documento,
      ciudad,
      typeof p.pesoG === 'number' ? (p.pesoG / 1000).toFixed(2) : '',
      p.bulto ?? '',
    ];
    let x = M;
    for (const [k, c] of cols.entries()) {
      texto(renglones(celdas.at(k) ?? '', normal, 7.5, c.w - 4, 1)[0] ?? '', x, y, 7.5);
      x += c.w;
    }
    y -= 12;
  }
  y -= 18;
  if (y < M + 60) {
    pie();
    pagina = doc.addPage([W, H]);
    numeroPagina += 1;
    y = H - M - 20;
  }
  // Firmas de quien entrega y de quien recibe.
  const media = (W - 2 * M) / 2;
  for (const [j, f] of T.firmas.entries()) {
    const x = M + j * media;
    pagina.drawLine({
      start: { x, y: y - 24 },
      end: { x: x + media - 20, y: y - 24 },
      thickness: 0.6,
      color: negro,
    });
    texto(f, x, y - 34, 7, normal, gris);
  }
  pie();
  return doc.save();
}
