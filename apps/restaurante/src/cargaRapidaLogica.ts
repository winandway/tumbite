import {
  COLUMNAS_PLANTILLA_MENU,
  PLANTILLA_PRODUCTOS,
  montoATexto,
  montoEscrito,
} from '@tumbite/compartido';

/**
 * C-CARTA-FACIL (14 dic 2026, Richard vía Gerencia: «subir la carta es muy complicado, pide muchas
 * cosas») — todos los países. La carga rápida de Divoox Merchant: foto, nombre y precio, guardar y el
 * siguiente. Solo el nombre y el precio son obligatorios; lo demás se completa después, si se quiere.
 * Vale igual para restaurantes (platos), tiendas y comercios de agua (productos).
 */
export type TipoCarga = 'menu' | 'tienda';

export type FormRapido = {
  imagen: string;
  nombre: string;
  precio: string;
  descripcion: string;
};

export const RAPIDO_VACIO: FormRapido = { imagen: '', nombre: '', precio: '', descripcion: '' };

/** Lo único que se revisa antes de guardar: un nombre y un precio que se entiendan. */
export function faltaEnRapido(v: FormRapido, moneda: string): 'nombre' | 'precio' | null {
  if (v.nombre.trim().length < 2) return 'nombre';
  const p = montoEscrito(v.precio, moneda);
  if (p === null || p < 0) return 'precio';
  return null;
}

/** El plato para `POST /datos/mi-restaurante/platos` (mismo esquema del formulario completo). */
export function cuerpoPlatoRapido(v: FormRapido, moneda: string, idiomaPais: 'es' | 'en') {
  const nombre = v.nombre.trim();
  const descripcion = v.descripcion.trim();
  return {
    // El servidor pide el nombre en español; en EE. UU. el mismo nombre va también en inglés.
    nombreEs: nombre,
    nombreEn: idiomaPais === 'en' ? nombre : '',
    descripcionEs: descripcion,
    descripcionEn: idiomaPais === 'en' ? descripcion : '',
    precioCentavos: montoEscrito(v.precio, moneda) ?? 0,
    imagen: v.imagen || null,
  };
}

/** Una fila que la lectura de la foto de la carta (o de la lista) trajo, para revisar. */
export type FilaRevision = {
  incluir: boolean;
  nombre: string;
  precio: string;
  descripcion: string;
  categoria: string;
};

export type Leido = {
  nombre: string;
  precio: number | null;
  descripcion?: string;
  categoria?: string;
  marca?: string;
};

/** Lo leído, como filas para revisar. Sin precio legible queda vacío: nunca se inventa. */
export function filasDeLeidos(leidos: Leido[], moneda: string): FilaRevision[] {
  return leidos.map((p) => ({
    incluir: true,
    nombre: [p.nombre, p.marca].filter(Boolean).join(' ').trim(),
    precio: p.precio == null ? '' : montoATexto(p.precio, moneda),
    descripcion: (p.descripcion ?? '').trim(),
    categoria: (p.categoria ?? '').trim(),
  }));
}

/** Las filas marcadas que todavía no se pueden publicar (sin nombre o sin precio). */
export function filasIncompletas(filas: FilaRevision[], moneda: string): number {
  return filas.filter((f) => f.incluir && faltaEnRapido({ ...RAPIDO_VACIO, ...f }, moneda) !== null)
    .length;
}

const celda = (x: string) => (/[",\n]/.test(x) ? `"${x.replaceAll('"', '""')}"` : x);

/**
 * Las filas listas (marcadas, con nombre y precio) como la planilla de la carga masiva de siempre,
 * para guardarlas TODAS en una sola llamada (`…/platos/importar` o `…/productos/importar`).
 */
export function planillaDeRevision(
  filas: FilaRevision[],
  tipo: TipoCarga,
  moneda: string,
  prefijoSku = `RAPIDO-${Date.now().toString(36).toUpperCase()}`,
): { csv: string; cuantos: number } {
  const listas = filas.filter(
    (f) => f.incluir && faltaEnRapido({ ...RAPIDO_VACIO, ...f }, moneda) === null,
  );
  if (tipo === 'menu') {
    const lineas = [COLUMNAS_PLANTILLA_MENU.join(',')];
    for (const f of listas) {
      const precio = montoEscrito(f.precio, moneda) ?? 0;
      const fila = new Map<string, string>([
        ['category_es', f.categoria.slice(0, 40)],
        ['name_es', f.nombre.trim().slice(0, 80)],
        ['description_es', f.descripcion.trim().slice(0, 300)],
        ['price', montoATexto(precio, moneda)],
        ['available', 'si'],
      ]);
      lineas.push(COLUMNAS_PLANTILLA_MENU.map((c) => celda(fila.get(c) ?? '')).join(','));
    }
    return { csv: lineas.join('\n'), cuantos: listas.length };
  }
  const lineas = [PLANTILLA_PRODUCTOS.join(',')];
  listas.forEach((f, i) => {
    const precio = montoEscrito(f.precio, moneda) ?? 0;
    const fila = new Map<string, string>([
      ['sku', `${prefijoSku}-${String(i + 1).padStart(3, '0')}`],
      ['name', f.nombre.trim().slice(0, 120)],
      ['category_1', f.categoria.trim().slice(0, 60) || 'General'],
      ['description', f.descripcion.trim().slice(0, 300)],
      ['price', (precio / 100).toFixed(2)],
      ['available', 'si'],
    ]);
    lineas.push(PLANTILLA_PRODUCTOS.map((c) => celda(fila.get(c) ?? '')).join(','));
  });
  return { csv: lineas.join('\n'), cuantos: listas.length };
}
