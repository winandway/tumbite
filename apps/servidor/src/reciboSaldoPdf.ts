import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { etiquetaMotivoRecibo, formatearMonto } from '@tumbite/compartido';
import { aWinAnsi } from './contratoPdf';
import {
  LOGO_DIVOOX_ALTO,
  LOGO_DIVOOX_ANCHO,
  LOGO_DIVOOX_NEGRO,
  LOGO_DIVOOX_ROJO,
} from './logoDivooxVector';

/**
 * C-FIADO-RECIBO — todos los países. El recibo para compartir, en PDF: hoja VERTICAL, una sola
 * columna, el logo arriba. Lleva SOLO lo público (nombre de pila, monto y moneda, motivo de la lista
 * fija, fecha, número y si sigue vigente): nunca el apellido, el celular, quién lo cargó ni la deuda.
 */
export type ReciboPublico = {
  numero: string;
  nombre: string;
  monto: number;
  moneda: string;
  motivo: string;
  fecha: string;
  estado: 'vigente' | 'anulado';
};

const ROJO = rgb(0.949, 0.051, 0.125);
const NEGRO = rgb(0.063, 0.063, 0.063);
const GRIS = rgb(0.4, 0.42, 0.45);
const LINEA = rgb(0.82, 0.83, 0.85);
const VERDE = rgb(0.086, 0.471, 0.243);
const FONDO_VERDE = rgb(0.914, 0.969, 0.933);
const FONDO_ROJO = rgb(0.996, 0.925, 0.929);

const ANCHO = 419.53; // A5 vertical: cabe entero en la pantalla del celular.
const ALTO = 595.28;
const MARGEN = 36;

const T = {
  es: {
    titulo: 'Recibo de saldo',
    numero: 'Recibo',
    para: 'Para',
    motivo: 'Motivo',
    fecha: 'Fecha',
    monto: 'Monto',
    anulado: 'ANULADO',
    pie: 'Divoox · Este recibo se emitió desde el panel de Divoox. Guarda el enlace para verlo de nuevo.',
  },
  en: {
    titulo: 'Balance receipt',
    numero: 'Receipt',
    para: 'For',
    motivo: 'Reason',
    fecha: 'Date',
    monto: 'Amount',
    anulado: 'VOIDED',
    pie: 'Divoox · This receipt was issued from the Divoox panel. Keep the link to open it again.',
  },
};

/** Los motivos que son deuda van en rojo; lo demás (saldo que entra, pago recibido), en verde. */
export const reciboEsDeuda = (motivo: string) =>
  motivo === 'fiado' || motivo === 'paso_a_fiado' || motivo === 'anulacion_pago';

export const fechaRecibo = (fecha: string, idioma: 'es' | 'en') => {
  const d = new Date(`${fecha.replace(' ', 'T')}Z`);
  return Number.isNaN(d.getTime())
    ? fecha
    : `${d.toLocaleDateString(idioma === 'en' ? 'en-US' : 'es-US', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })} · ${d.toISOString().slice(11, 16)} UTC`;
};

export async function pdfReciboSaldo(r: ReciboPublico, idioma: 'es' | 'en'): Promise<Uint8Array> {
  const t = idioma === 'en' ? T.en : T.es;
  const doc = await PDFDocument.create();
  doc.setTitle(`${t.titulo} ${r.numero}`);
  doc.setAuthor('Divoox');
  const normal = await doc.embedFont(StandardFonts.Helvetica);
  const negrita = await doc.embedFont(StandardFonts.HelveticaBold);
  const p = doc.addPage([ANCHO, ALTO]);
  // El logo arriba, desde el vector aprobado, sin deformar.
  const anchoLogo = 132;
  const escala = anchoLogo / LOGO_DIVOOX_ANCHO;
  const yLogo = ALTO - MARGEN;
  p.drawSvgPath(LOGO_DIVOOX_NEGRO, { x: MARGEN, y: yLogo, scale: escala, color: NEGRO });
  p.drawSvgPath(LOGO_DIVOOX_ROJO, { x: MARGEN, y: yLogo, scale: escala, color: ROJO });
  let y = yLogo - LOGO_DIVOOX_ALTO * escala - 30;
  p.drawText(aWinAnsi(t.titulo), { x: MARGEN, y, size: 20, font: negrita, color: NEGRO });
  y -= 20;
  p.drawText(aWinAnsi(`${t.numero} ${r.numero}`), {
    x: MARGEN,
    y,
    size: 11,
    font: normal,
    color: GRIS,
  });
  y -= 26;
  // La tarjeta del monto: verde suave si es saldo que entra o un pago; rojo suave si es deuda.
  const deuda = reciboEsDeuda(r.motivo);
  const altoTarjeta = 78;
  p.drawRectangle({
    x: MARGEN,
    y: y - altoTarjeta,
    width: ANCHO - MARGEN * 2,
    height: altoTarjeta,
    color: deuda ? FONDO_ROJO : FONDO_VERDE,
  });
  p.drawText(aWinAnsi(t.monto), { x: MARGEN + 16, y: y - 24, size: 10, font: normal, color: GRIS });
  p.drawText(aWinAnsi(formatearMonto(r.monto, r.moneda, idioma)), {
    x: MARGEN + 16,
    y: y - 58,
    size: 28,
    font: negrita,
    color: deuda ? ROJO : VERDE,
  });
  y -= altoTarjeta + 28;
  const fila = (etiqueta: string, valor: string) => {
    p.drawText(aWinAnsi(etiqueta), { x: MARGEN, y, size: 10, font: normal, color: GRIS });
    p.drawText(aWinAnsi(valor), { x: MARGEN + 90, y, size: 12, font: negrita, color: NEGRO });
    y -= 12;
    p.drawLine({
      start: { x: MARGEN, y },
      end: { x: ANCHO - MARGEN, y },
      thickness: 0.6,
      color: LINEA,
    });
    y -= 22;
  };
  fila(t.para, r.nombre);
  fila(t.motivo, etiquetaMotivoRecibo(r.motivo, idioma));
  fila(t.fecha, fechaRecibo(r.fecha, idioma));
  if (r.estado === 'anulado')
    p.drawText(t.anulado, { x: MARGEN, y: y - 10, size: 22, font: negrita, color: ROJO });
  let yPie = MARGEN + 12;
  const palabras = aWinAnsi(t.pie).split(' ');
  const lineas: string[] = [];
  let actual = '';
  for (const w of palabras) {
    const prueba = actual ? `${actual} ${w}` : w;
    if (normal.widthOfTextAtSize(prueba, 8.5) <= ANCHO - MARGEN * 2) actual = prueba;
    else {
      lineas.push(actual);
      actual = w;
    }
  }
  if (actual) lineas.push(actual);
  for (const l of lineas.reverse()) {
    p.drawText(l, { x: MARGEN, y: yPie, size: 8.5, font: normal, color: GRIS });
    yPie += 11;
  }
  return doc.save();
}
