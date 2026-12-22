import { formatearMonto } from '@tumbite/compartido';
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

const COLUMNAS_CSV = [
  ['n', 'N.º / No.'],
  ['codigoSeguimiento', 'Código de seguimiento / Tracking number'],
  ['codigoEtiqueta', 'Código de etiqueta / Label code'],
  ['referenciaExterna', 'Referencia / Reference'],
  ['bulto', 'Bulto / Bag'],
  ['destinatario', 'Destinatario / Consignee'],
  ['documento', 'Documento / ID'],
  ['telefono', 'Teléfono / Phone'],
  ['direccion', 'Dirección / Address'],
  ['descripcion', 'Contenido / Contents'],
  ['peso', 'Peso kg / Weight kg'],
  ['cobro', 'Cobrar al entregar / Collect on delivery'],
] as const;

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
export function csvManifiesto(paquetes: PaqueteManifiesto[]): string {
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
  return `\uFEFF${[COLUMNAS_CSV.map(([, t]) => celdaCsv(t)).join(','), ...filas].join('\r\n')}\r\n`;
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
): Promise<Uint8Array> {
  const { PDFDocument, rgb } = await import('pdf-lib');
  const doc = await PDFDocument.create();
  doc.setTitle(textoPdf(`Manifiesto ${m.nombre}`));
  doc.setProducer('Divoox Flex');
  const hace = necesitaLetraChina([m, empresa, paquetes]);
  const china = !hace ? null : letraChina !== undefined ? letraChina : await cargarLetraChina();
  const { normal, negrita } = await letrasDelPdf(doc, china);
  const imagen = logo ? await doc.embedPng(logo).catch(() => null) : null;
  const negro = rgb(0, 0, 0);
  const gris = rgb(0.4, 0.4, 0.4);
  const W = 612;
  const H = 792;
  const M = 40;
  // Columnas de la tabla: x y ancho.
  const cols = [
    { t: 'N.º', w: 26 },
    { t: 'Seguimiento / Tracking', w: 92 },
    { t: 'Ref.', w: 62 },
    { t: 'Destinatario / Consignee', w: 120 },
    { t: 'Documento / ID', w: 64 },
    { t: 'Ciudad / City', w: 82 },
    { t: 'Kg', w: 34 },
    { t: 'Bulto / Bag', w: 52 },
  ];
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
      x += c.w;
    }
    y -= 4;
    pagina.drawLine({ start: { x: M, y }, end: { x: W - M, y }, thickness: 0.8, color: negro });
    y -= 11;
  };
  const pie = () =>
    texto(
      `Divoox Flex · ${m.nombre} · Página ${numeroPagina} / Page ${numeroPagina}`,
      M,
      22,
      7,
      normal,
      gris,
    );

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
  const titulo =
    m.tipo === 'troncal'
      ? 'Manifiesto de traslado · Transfer manifest'
      : 'Manifiesto de carga · Cargo manifest';
  texto(titulo, W - M - negrita.widthOfTextAtSize(titulo, 13), y - 16, 13, negrita);
  y -= 46;
  const datos: [string, string][] = [
    ['Empresa · Shipper', empresa],
    ['Manifiesto · Manifest', m.nombre],
    ['Guía de carga · Bill of lading / AWB', m.referenciaCarga || '-'],
    ['Transportista · Carrier', m.transportista || '-'],
    ['Sale de · From', m.centroOrigen || '-'],
    ['Llega a · To', m.centroDestino || '-'],
    ['Paquetes · Parcels', String(paquetes.length)],
    ['Bultos · Bags', String(m.bultos || '-')],
    ['Peso total · Total weight', `${(pesoTotal / 1000).toFixed(2)} kg`],
    ['Fecha · Date', (m.enviadoEn ?? m.creadoEn ?? '').slice(0, 10)],
  ];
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
  for (const [j, f] of ['Entrega · Released by', 'Recibe · Received by'].entries()) {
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
