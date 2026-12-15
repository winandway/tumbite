/**
 * C-LISTA-PRECIOS: la hoja subida (un PDF o fotos) se convierte en imágenes JPEG dentro del navegador,
 * para que el servidor solo reciba imágenes de un tamaño razonable. El PDF se dibuja página por página
 * con PDF.js (cargado solo al usarlo; versión 6.2 o más nueva, sin el fallo que ejecutaba código de un
 * PDF malicioso).
 */
export const PAGINAS_MAXIMAS = 6;
const ANCHO_MAXIMO = 1800;
const CALIDAD = 0.85;

export type PaginaHoja = { datos: string; mime: 'image/jpeg' };

function lienzoAJpeg(lienzo: HTMLCanvasElement): PaginaHoja {
  const url = lienzo.toDataURL('image/jpeg', CALIDAD);
  return { datos: url.slice(url.indexOf(',') + 1), mime: 'image/jpeg' };
}

async function imagenAPagina(archivo: File): Promise<PaginaHoja> {
  const bitmap = await createImageBitmap(archivo);
  const escala = Math.min(1, ANCHO_MAXIMO / Math.max(bitmap.width, bitmap.height));
  const lienzo = document.createElement('canvas');
  lienzo.width = Math.round(bitmap.width * escala);
  lienzo.height = Math.round(bitmap.height * escala);
  const ctx = lienzo.getContext('2d');
  if (!ctx) throw new Error('sin lienzo');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, lienzo.width, lienzo.height);
  ctx.drawImage(bitmap, 0, 0, lienzo.width, lienzo.height);
  bitmap.close();
  return lienzoAJpeg(lienzo);
}

async function pdfAPaginas(archivo: File): Promise<PaginaHoja[]> {
  const pdfjs = await import('pdfjs-dist');
  const trabajador = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
  pdfjs.GlobalWorkerOptions.workerSrc = trabajador.default;
  const tarea = pdfjs.getDocument({ data: new Uint8Array(await archivo.arrayBuffer()) });
  const doc = await tarea.promise;
  const paginas: PaginaHoja[] = [];
  for (let i = 1; i <= Math.min(doc.numPages, PAGINAS_MAXIMAS); i++) {
    const pagina = await doc.getPage(i);
    const base = pagina.getViewport({ scale: 1 });
    const vista = pagina.getViewport({ scale: Math.min(3, ANCHO_MAXIMO / base.width) });
    const lienzo = document.createElement('canvas');
    lienzo.width = Math.round(vista.width);
    lienzo.height = Math.round(vista.height);
    await pagina.render({ canvas: lienzo, viewport: vista }).promise;
    paginas.push(lienzoAJpeg(lienzo));
  }
  await tarea.destroy();
  return paginas;
}

/** Todas las páginas de los archivos elegidos, hasta el tope. */
export async function hojaAImagenes(archivos: File[]): Promise<PaginaHoja[]> {
  const out: PaginaHoja[] = [];
  for (const a of archivos) {
    if (out.length >= PAGINAS_MAXIMAS) break;
    if (a.type === 'application/pdf' || a.name.toLowerCase().endsWith('.pdf'))
      out.push(...(await pdfAPaginas(a)));
    else out.push(await imagenAPagina(a));
  }
  return out.slice(0, PAGINAS_MAXIMAS);
}
