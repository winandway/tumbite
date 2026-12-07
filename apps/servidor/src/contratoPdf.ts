import {
  PDFDocument,
  type PDFFont,
  type PDFImage,
  type PDFPage,
  StandardFonts,
  rgb,
} from 'pdf-lib';
import { bloquesContrato } from '@tumbite/compartido';

/**
 * C-CONTRATO-FIRMA (6 dic 2026) — todos los países. Los dos PDF del contrato de zona, hechos en el
 * servidor (pdf-lib corre en el Worker, sin navegador ni archivos externos):
 *
 * - «firmado»: el texto exacto con la firma dibujada, los datos de la firma (fecha y hora, dirección de
 *   internet, aparato), la huella sha256 del texto y, al contrafirmar, la contrafirma de Windoce LLC.
 * - «a mano»: el mismo texto con líneas para firmar a mano en papel.
 *
 * Siempre en horizontal (regla de PDF de la casa): dos columnas de texto por hoja. Las letras son las
 * estándar del PDF (Helvetica), que cubren el español (acentos, ñ, ¿, ¡, «»); lo que no cubren se
 * cambia por «?» para que nunca falle una descarga.
 */

export type DatosPdfContrato = {
  idioma: 'es' | 'en';
  texto: string;
  huella: string;
  gerenteNombre: string;
  firma?: {
    nombre: string;
    cedula: string;
    correo: string;
    celular: string;
    fecha: string;
    ip: string;
    aparato: string;
    /** Empresa que el Gerente designa para firmar con él, y su RIF (opcionales). */
    empresa?: string;
    rif?: string;
    imagen: Uint8Array | null;
  } | null;
  contrafirma?: { nombre: string; fecha: string } | null;
};

const ROJO = rgb(0.949, 0.051, 0.125);
const NEGRO = rgb(0.063, 0.063, 0.063);
const GRIS = rgb(0.4, 0.42, 0.45);
const LINEA = rgb(0.82, 0.83, 0.85);
const FONDO_TABLA = rgb(0.965, 0.965, 0.97);

const ANCHO = 841.89;
const ALTO = 595.28;
const MARGEN = 42;
const SEPARACION = 28;
const ARRIBA = ALTO - 92;
const ABAJO = 48;
const COLUMNA = (ANCHO - MARGEN * 2 - SEPARACION) / 2;

const T = {
  es: {
    firmado: 'Contrato firmado electrónicamente',
    aMano: 'Versión para firmar a mano',
    pagina: (n: number, t: number) => `Página ${n} de ${t}`,
    huella: 'Huella SHA-256 del texto',
    firmas: 'Firmas',
    gerente: 'El Gerente de Zona',
    empresa: 'Por Windoce LLC (Divoox)',
    firma: 'Firma',
    nombre: 'Nombre y apellido',
    cedula: 'Cédula o documento',
    empresaGerente: 'Empresa designada (si firma con su empresa)',
    rif: 'RIF de la empresa',
    correo: 'Correo',
    celular: 'Celular',
    fecha: 'Fecha y hora',
    fechaMano: 'Fecha',
    ip: 'Dirección de internet',
    aparato: 'Aparato',
    contrafirma: 'Contrafirmado por',
    sinContrafirma: 'Pendiente de la contrafirma de Windoce LLC.',
    nota: 'La huella permite comprobar que el texto firmado no cambió: cualquier cambio, por pequeño que sea, da otra huella.',
    notaMano: 'Imprime, firma cada parte en su línea y entrega el original firmado a Divoox.',
  },
  en: {
    firmado: 'Electronically signed agreement',
    aMano: 'Print-and-sign version',
    pagina: (n: number, t: number) => `Page ${n} of ${t}`,
    huella: 'SHA-256 fingerprint of the text',
    firmas: 'Signatures',
    gerente: 'The Zone Manager',
    empresa: 'For Windoce LLC (Divoox)',
    firma: 'Signature',
    nombre: 'Full name',
    cedula: 'ID number',
    empresaGerente: 'Designated company (if signing with a company)',
    rif: 'Company tax ID (RIF)',
    correo: 'Email',
    celular: 'Mobile',
    fecha: 'Date and time',
    fechaMano: 'Date',
    ip: 'Internet address',
    aparato: 'Device',
    contrafirma: 'Countersigned by',
    sinContrafirma: 'Awaiting the countersignature of Windoce LLC.',
    nota: 'The fingerprint proves the signed text did not change: any change, however small, produces a different fingerprint.',
    notaMano:
      'Print it, have each party sign on their line and deliver the signed original to Divoox.',
  },
} as const;

/** Los caracteres que las letras estándar del PDF (WinAnsi) sí pueden escribir. */
const EXTRA_WINANSI = new Set('€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ');
export function aWinAnsi(texto: string): string {
  return Array.from(texto.replace(/\r/g, ''))
    .map((ch) => {
      const c = ch.codePointAt(0) ?? 0;
      if (ch === '\n' || ch === '\t') return ' ';
      if ((c >= 0x20 && c <= 0x7e) || (c >= 0xa0 && c <= 0xff)) return ch;
      if (EXTRA_WINANSI.has(ch)) return ch;
      if (c === 0x2009 || c === 0x202f) return ' ';
      return '?';
    })
    .join('');
}

/** Parte un texto en renglones que caben en el ancho (las palabras muy largas se cortan). */
export function renglones(texto: string, letra: PDFFont, tam: number, ancho: number): string[] {
  const salida: string[] = [];
  let actual = '';
  const cabe = (s: string) => letra.widthOfTextAtSize(s, tam) <= ancho;
  for (const palabra of aWinAnsi(texto).split(/\s+/).filter(Boolean)) {
    const prueba = actual ? `${actual} ${palabra}` : palabra;
    if (cabe(prueba)) {
      actual = prueba;
      continue;
    }
    if (actual) salida.push(actual);
    let resto = palabra;
    while (!cabe(resto)) {
      let i = resto.length - 1;
      while (i > 1 && !cabe(resto.slice(0, i))) i--;
      salida.push(resto.slice(0, i));
      resto = resto.slice(i);
    }
    actual = resto;
  }
  if (actual) salida.push(actual);
  return salida;
}

type Lienzo = {
  doc: PDFDocument;
  normal: PDFFont;
  negrita: PDFFont;
  pagina: PDFPage;
  columna: 0 | 1;
  y: number;
};

function nuevaPagina(l: Lienzo, titulo: string, sub: string) {
  const p = l.doc.addPage([ANCHO, ALTO]);
  p.drawText('Divoox', { x: MARGEN, y: ALTO - 52, size: 22, font: l.negrita, color: ROJO });
  p.drawText(aWinAnsi(titulo), {
    x: MARGEN + 92,
    y: ALTO - 46,
    size: 11,
    font: l.negrita,
    color: NEGRO,
  });
  p.drawText(aWinAnsi(sub), {
    x: MARGEN + 92,
    y: ALTO - 60,
    size: 8.5,
    font: l.normal,
    color: GRIS,
  });
  const empresa = 'Windoce LLC';
  p.drawText(empresa, {
    x: ANCHO - MARGEN - l.negrita.widthOfTextAtSize(empresa, 9),
    y: ALTO - 46,
    size: 9,
    font: l.negrita,
    color: NEGRO,
  });
  p.drawLine({
    start: { x: MARGEN, y: ALTO - 72 },
    end: { x: ANCHO - MARGEN, y: ALTO - 72 },
    thickness: 0.8,
    color: LINEA,
  });
  // Separador fino entre las dos columnas.
  p.drawLine({
    start: { x: MARGEN + COLUMNA + SEPARACION / 2, y: ARRIBA + 6 },
    end: { x: MARGEN + COLUMNA + SEPARACION / 2, y: ABAJO },
    thickness: 0.5,
    color: LINEA,
  });
  l.pagina = p;
  l.columna = 0;
  l.y = ARRIBA;
}

/** Deja espacio para `alto` puntos; si no cabe, pasa a la otra columna o a otra hoja. */
function espacio(l: Lienzo, alto: number, titulo: string, sub: string) {
  if (l.y - alto >= ABAJO) return;
  if (l.columna === 0) {
    l.columna = 1;
    l.y = ARRIBA;
  } else nuevaPagina(l, titulo, sub);
}

const x0 = (l: Lienzo) => MARGEN + (l.columna === 1 ? COLUMNA + SEPARACION : 0);

function escribir(
  l: Lienzo,
  texto: string,
  o: {
    tam: number;
    negrita?: boolean;
    color?: ReturnType<typeof rgb>;
    antes?: number;
    interlinea?: number;
  },
  titulo: string,
  sub: string,
) {
  const letra = o.negrita ? l.negrita : l.normal;
  const salto = o.tam * (o.interlinea ?? 1.38);
  const lineas = renglones(texto, letra, o.tam, COLUMNA);
  if (o.antes) l.y -= o.antes;
  for (const linea of lineas) {
    espacio(l, salto, titulo, sub);
    l.pagina.drawText(linea, {
      x: x0(l),
      y: l.y - o.tam,
      size: o.tam,
      font: letra,
      color: o.color ?? NEGRO,
    });
    l.y -= salto;
  }
}

/** Una tabla del contrato (ejemplos de ganancia): la primera fila va en negrita y con fondo gris. */
function tabla(l: Lienzo, filas: string[][], titulo: string, sub: string, rotulo = '') {
  const tam = 7.6;
  const salto = tam * 1.3;
  const relleno = 3;
  const columnas = Math.max(1, ...filas.map((f) => f.length));
  // La primera columna (el concepto) lleva la mitad del ancho; las cifras se reparten el resto.
  const anchos = Array.from({ length: columnas }, (_, k) =>
    columnas === 1 ? COLUMNA : k === 0 ? COLUMNA * 0.46 : (COLUMNA * 0.54) / (columnas - 1),
  );
  const medidas = filas.map((fila, r) => {
    const letra = r === 0 ? l.negrita : l.normal;
    const celdas = anchos.map((w, k) => renglones(fila.at(k) ?? '', letra, tam, w - relleno * 2));
    return {
      letra,
      celdas,
      alto: Math.max(1, ...celdas.map((c) => c.length)) * salto + relleno * 2,
    };
  });
  // La tabla se lee entera: si cabe en una columna, no se parte entre dos.
  // El rótulo que la presenta («Ejemplo A: …») va pegado a ella.
  const altoRotulo = rotulo ? renglones(rotulo, l.normal, 9, COLUMNA).length * 9 * 1.38 + 4 : 0;
  const total = medidas.reduce((t, m) => t + m.alto, 0) + 3 + altoRotulo;
  if (total <= ARRIBA - ABAJO) espacio(l, total, titulo, sub);
  if (rotulo) escribir(l, rotulo, { tam: 9, antes: 4 }, titulo, sub);
  l.y -= 3;
  medidas.forEach(({ letra, celdas, alto }, r) => {
    espacio(l, alto, titulo, sub);
    const x = x0(l);
    if (r === 0)
      l.pagina.drawRectangle({
        x,
        y: l.y - alto,
        width: COLUMNA,
        height: alto,
        color: FONDO_TABLA,
      });
    let cx = x;
    celdas.forEach((lineas, k) => {
      const w = anchos.at(k) ?? 0;
      lineas.forEach((linea, j) => {
        const ancho = letra.widthOfTextAtSize(linea, tam);
        // Las cifras se alinean a la derecha; el concepto, a la izquierda.
        const lx = k === 0 ? cx + relleno : cx + w - relleno - ancho;
        l.pagina.drawText(linea, {
          x: lx,
          y: l.y - relleno - tam - j * salto,
          size: tam,
          font: letra,
          color: NEGRO,
        });
      });
      cx += w;
    });
    l.y -= alto;
    l.pagina.drawLine({
      start: { x, y: l.y },
      end: { x: x + COLUMNA, y: l.y },
      thickness: 0.4,
      color: LINEA,
    });
  });
  l.y -= 6;
}

/** Un dato de la firma: etiqueta pequeña gris y su valor debajo. */
function dato(l: Lienzo, etiqueta: string, valor: string, titulo: string, sub: string) {
  escribir(l, etiqueta, { tam: 7, color: GRIS, antes: 3, interlinea: 1.25 }, titulo, sub);
  escribir(l, valor || '—', { tam: 9, interlinea: 1.3 }, titulo, sub);
}

function rayaFirma(l: Lienzo, etiqueta: string, titulo: string, sub: string) {
  espacio(l, 34, titulo, sub);
  l.y -= 24;
  l.pagina.drawLine({
    start: { x: x0(l), y: l.y },
    end: { x: x0(l) + COLUMNA * 0.8, y: l.y },
    thickness: 0.8,
    color: NEGRO,
  });
  l.pagina.drawText(aWinAnsi(etiqueta), {
    x: x0(l),
    y: l.y - 10,
    size: 7.5,
    font: l.normal,
    color: GRIS,
  });
  l.y -= 14;
}

export async function pdfContrato(
  d: DatosPdfContrato,
  modo: 'firmado' | 'a-mano',
): Promise<Uint8Array> {
  const t = T[d.idioma];
  const doc = await PDFDocument.create();
  const titulo = bloquesContrato(d.texto).find((b) => b.tipo === 'titulo')?.texto ?? 'Divoox';
  const sub = `${modo === 'firmado' ? t.firmado : t.aMano} · ${d.gerenteNombre}`;
  doc.setTitle(aWinAnsi(`${titulo} · ${d.gerenteNombre}`));
  doc.setAuthor('Windoce LLC');
  doc.setCreator('Divoox');
  doc.setProducer('Divoox');
  doc.setLanguage(d.idioma === 'en' ? 'en-US' : 'es');
  const l: Lienzo = {
    doc,
    normal: await doc.embedFont(StandardFonts.Helvetica),
    negrita: await doc.embedFont(StandardFonts.HelveticaBold),
    pagina: undefined as unknown as PDFPage,
    columna: 0,
    y: ARRIBA,
  };
  nuevaPagina(l, titulo, sub);

  const bloques = bloquesContrato(d.texto);
  for (const [k, b] of bloques.entries()) {
    const siguiente = bloques.at(k + 1);
    // Un párrafo que presenta una tabla se escribe con ella; la tabla ya trae su rótulo.
    if (b.tipo === 'parrafo' && siguiente?.tipo === 'tabla') continue;
    const anterior = bloques.at(k - 1);
    if (b.tipo === 'titulo')
      escribir(l, b.texto, { tam: 13, negrita: true, antes: 0 }, titulo, sub);
    else if (b.tipo === 'clausula') {
      // El título de la cláusula no queda solo al pie de una columna.
      espacio(l, 44, titulo, sub);
      escribir(l, b.texto, { tam: 9.5, negrita: true, antes: 8 }, titulo, sub);
    } else if (b.tipo === 'tabla')
      tabla(l, b.filas, titulo, sub, k > 0 && anterior?.tipo === 'parrafo' ? anterior.texto : '');
    else escribir(l, b.texto, { tam: 9, antes: 4 }, titulo, sub);
  }

  // Firmas: siempre empiezan en una columna nueva para que se lean juntas.
  if (l.columna === 0 && l.y < ARRIBA - 1) {
    l.columna = 1;
    l.y = ARRIBA;
  } else if (l.columna === 1) nuevaPagina(l, titulo, sub);
  escribir(l, t.firmas, { tam: 12, negrita: true }, titulo, sub);

  escribir(l, t.gerente, { tam: 9.5, negrita: true, antes: 8 }, titulo, sub);
  if (modo === 'firmado' && d.firma) {
    const f = d.firma;
    if (f.imagen) {
      // Una firma que no se puede leer no frena el PDF: queda la línea y los datos de quien firmó.
      const img: PDFImage | null = await doc.embedPng(f.imagen).catch(() => null);
      if (img) {
        const escala = Math.min(170 / img.width, 56 / img.height, 1);
        const w = img.width * escala;
        const h = img.height * escala;
        espacio(l, h + 12, titulo, sub);
        l.pagina.drawImage(img, { x: x0(l), y: l.y - h - 4, width: w, height: h });
        l.y -= h + 6;
      }
    }
    l.pagina.drawLine({
      start: { x: x0(l), y: l.y },
      end: { x: x0(l) + COLUMNA * 0.8, y: l.y },
      thickness: 0.6,
      color: LINEA,
    });
    l.y -= 2;
    dato(l, t.nombre, f.nombre, titulo, sub);
    dato(l, t.cedula, f.cedula, titulo, sub);
    dato(l, t.correo, f.correo, titulo, sub);
    dato(l, t.celular, f.celular, titulo, sub);
    if (f.empresa) {
      dato(l, t.empresaGerente, f.empresa, titulo, sub);
      dato(l, t.rif, f.rif ?? '', titulo, sub);
    }
    dato(l, t.fecha, `${f.fecha} UTC`, titulo, sub);
    dato(l, t.ip, f.ip, titulo, sub);
    dato(l, t.aparato, f.aparato, titulo, sub);
  } else {
    rayaFirma(l, t.firma, titulo, sub);
    rayaFirma(l, `${t.nombre}: ${d.gerenteNombre}`, titulo, sub);
    rayaFirma(l, t.cedula, titulo, sub);
    rayaFirma(l, t.empresaGerente, titulo, sub);
    rayaFirma(l, t.rif, titulo, sub);
    rayaFirma(l, t.fechaMano, titulo, sub);
  }

  escribir(l, t.empresa, { tam: 9.5, negrita: true, antes: 12 }, titulo, sub);
  if (modo === 'firmado') {
    if (d.contrafirma) {
      dato(l, t.contrafirma, d.contrafirma.nombre, titulo, sub);
      dato(l, t.fecha, `${d.contrafirma.fecha} UTC`, titulo, sub);
    } else escribir(l, t.sinContrafirma, { tam: 8.5, color: GRIS, antes: 2 }, titulo, sub);
  } else {
    rayaFirma(l, t.firma, titulo, sub);
    rayaFirma(l, t.nombre, titulo, sub);
    rayaFirma(l, t.fechaMano, titulo, sub);
  }

  escribir(l, t.huella, { tam: 7, color: GRIS, antes: 12, interlinea: 1.25 }, titulo, sub);
  escribir(l, d.huella, { tam: 8, interlinea: 1.3 }, titulo, sub);
  escribir(
    l,
    modo === 'firmado' ? t.nota : t.notaMano,
    { tam: 7.5, color: GRIS, antes: 4 },
    titulo,
    sub,
  );

  // Pie: número de página y el comienzo de la huella en cada hoja.
  const paginas = doc.getPages();
  paginas.forEach((p, i) => {
    p.drawText(aWinAnsi(t.pagina(i + 1, paginas.length)), {
      x: MARGEN,
      y: 24,
      size: 7.5,
      font: l.normal,
      color: GRIS,
    });
    const pie = `SHA-256 ${d.huella.slice(0, 16)}…`;
    p.drawText(aWinAnsi(pie), {
      x: ANCHO - MARGEN - l.normal.widthOfTextAtSize(aWinAnsi(pie), 7.5),
      y: 24,
      size: 7.5,
      font: l.normal,
      color: GRIS,
    });
  });
  return doc.save();
}
