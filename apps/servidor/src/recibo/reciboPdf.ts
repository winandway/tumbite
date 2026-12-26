import { PDFDocument, type PDFFont, type PDFPage, StandardFonts, rgb } from 'pdf-lib';
import { type ReciboViaje, TEXTOS_RECIBO_VIAJE, reciboParaMostrar } from '@tumbite/compartido';
import { aWinAnsi, renglones } from '../contratoPdf';
import { LOGO_RECIBO_ALTO, LOGO_RECIBO_ANCHO, LOGO_RECIBO_BASE64 } from './logoRecibo';

/**
 * C-RECIBO-UNA-SOLA-PIEZA (25 dic 2026) — todos los países. El PDF del «Recibo de viaje»: hoja
 * vertical, una columna, el logo arriba (regla de documentos del 12 dic). Lo que dice sale de
 * `reciboParaMostrar` (la misma pieza de la página pública, el correo y la impresora), así que el
 * total siempre es el del historial. pdf-lib corre en el Worker, sin navegador.
 */
const NEGRO = rgb(0.063, 0.063, 0.063);
const GRIS = rgb(0.4, 0.42, 0.45);
const LINEA = rgb(0.86, 0.87, 0.89);
const FONDO = rgb(0.965, 0.965, 0.97);
const VERDE = rgb(0.05, 0.47, 0.25);

const ANCHO = 612;
const ALTO = 792;
const MARGEN = 96;
const UTIL = ANCHO - MARGEN * 2;

function logo(): Uint8Array {
  return Uint8Array.from(atob(LOGO_RECIBO_BASE64), (c) => c.charCodeAt(0));
}

export async function pdfReciboViaje(r: ReciboViaje, idioma: 'es' | 'en'): Promise<Uint8Array> {
  const m = reciboParaMostrar(r, idioma);
  const t = idioma === 'en' ? TEXTOS_RECIBO_VIAJE.en : TEXTOS_RECIBO_VIAJE.es;
  const doc = await PDFDocument.create();
  doc.setTitle(aWinAnsi(`${m.titulo} ${m.numero}`));
  doc.setAuthor('Divoox');
  doc.setCreator('Divoox');
  doc.setProducer('Divoox');
  doc.setLanguage(idioma === 'en' ? 'en-US' : 'es');
  const normal = await doc.embedFont(StandardFonts.Helvetica);
  const negrita = await doc.embedFont(StandardFonts.HelveticaBold);
  const imagen = await doc.embedPng(logo());
  const p: PDFPage = doc.addPage([ANCHO, ALTO]);
  let y = ALTO - 84;

  const escribir = (
    texto: string,
    o: { x?: number; tam?: number; letra?: PDFFont; color?: ReturnType<typeof rgb> } = {},
  ) =>
    p.drawText(aWinAnsi(texto), {
      x: o.x ?? MARGEN,
      y,
      size: o.tam ?? 11,
      font: o.letra ?? normal,
      color: o.color ?? NEGRO,
    });
  const derecha = (
    texto: string,
    o: { tam?: number; letra?: PDFFont; color?: ReturnType<typeof rgb> } = {},
  ) => {
    const limpio = aWinAnsi(texto);
    const letra = o.letra ?? normal;
    const tam = o.tam ?? 11;
    escribir(limpio, { ...o, x: ANCHO - MARGEN - letra.widthOfTextAtSize(limpio, tam) });
  };
  const raya = () => {
    p.drawLine({
      start: { x: MARGEN, y },
      end: { x: ANCHO - MARGEN, y },
      thickness: 0.8,
      color: LINEA,
    });
  };

  // Logo arriba, a su proporción (nunca estirado).
  const anchoLogo = 132;
  const altoLogo = (anchoLogo * LOGO_RECIBO_ALTO) / LOGO_RECIBO_ANCHO;
  p.drawImage(imagen, { x: MARGEN, y: y - 6, width: anchoLogo, height: altoLogo });
  derecha(m.titulo, { tam: 16, letra: negrita });
  y -= 16;
  derecha(`${t.numero} ${m.numero}`, { tam: 10, color: GRIS });
  y -= 34;
  raya();
  y -= 24;

  escribir(t.fecha, { tam: 10, color: GRIS });
  derecha(m.fecha);
  y -= 18;
  escribir(t.servicio, { tam: 10, color: GRIS });
  derecha(m.servicio);
  y -= 26;

  for (const [etiqueta, valor] of [
    [t.recogida, m.origen],
    [t.destino, m.destino],
  ] as const) {
    escribir(etiqueta, { tam: 10, color: GRIS });
    y -= 15;
    for (const linea of renglones(valor, normal, 11, UTIL).slice(0, 3)) {
      escribir(linea);
      y -= 15;
    }
    y -= 6;
  }
  y -= 4;
  raya();
  y -= 22;

  for (const l of m.lineas) {
    if (l.tipo === 'total') {
      y += 6;
      raya();
      y -= 20;
    }
    if (l.tipo === 'pagado') {
      // Lo que se pagó de verdad, en su caja: es el número que el pasajero busca.
      y -= 10;
      p.drawRectangle({
        x: MARGEN - 10,
        y: y - 9,
        width: UTIL + 20,
        height: 28,
        color: FONDO,
      });
    }
    const fuerte = l.tipo === 'total' || l.tipo === 'pagado';
    escribir(l.etiqueta, {
      letra: fuerte ? negrita : normal,
      tam: fuerte ? 12 : 11,
      color: l.tipo === 'pieza' ? GRIS : l.tipo === 'descuento' ? VERDE : NEGRO,
    });
    derecha(l.valor, {
      letra: fuerte ? negrita : normal,
      tam: fuerte ? 12 : 11,
      color: l.tipo === 'descuento' ? VERDE : NEGRO,
    });
    y -= fuerte ? 24 : 18;
  }
  if (m.enMano) {
    escribir(m.enMano.etiqueta, { color: GRIS });
    derecha(m.enMano.valor);
    y -= 15;
    derecha(m.enMano.tasa, { tam: 9, color: GRIS });
    y -= 18;
  }
  y -= 4;
  raya();
  y -= 22;

  for (const d of m.datos) {
    escribir(d.etiqueta, { tam: 10, color: GRIS });
    derecha(d.valor);
    y -= 18;
  }
  y -= 10;
  raya();
  y -= 24;
  escribir(m.gracias, { letra: negrita });
  y -= 16;
  escribir(m.leyenda, { tam: 9, color: GRIS });
  y -= 13;
  escribir('divoox.com', { tam: 9, color: GRIS });
  return doc.save();
}
