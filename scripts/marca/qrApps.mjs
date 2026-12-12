// C-QR-APPS (8 dic 2026, orden de Richard: los QR van impresos en las camisetas de los motorizados).
// Arma los tres códigos QR de las apps de Divoox en Google Play, con la marca:
//   - el isotipo en el centro, tomado TAL CUAL de identidad-divoox/Divoox_Vectoriales (nunca deformado:
//     va en su propio <svg> con su viewBox y la proporción se conserva);
//   - corrección de errores alta (nivel H), margen libre de cuatro módulos alrededor;
//   - el nombre de la app debajo, en Poppins SemiBold convertida a trazos (se imprime igual en cualquier
//     programa, sin depender de que la letra esté instalada);
//   - versión clara (camiseta clara: QR negro, ojos rojos) y versión oscura (camiseta oscura: QR blanco
//     sobre negro). Solo los colores oficiales; sin degradados ni efectos.
// Cada QR sale en SVG (vectorial, con su fondo) y PNG de 4000 px a 300 ppp, con fondo y transparente.
// Lo usan generar-qr-apps.mjs (solo los QR) y generar-centro-marca.mjs (el kit entero).
/* eslint-disable security/detect-non-literal-fs-filename, security/detect-object-injection -- guion local sobre archivos fijos del repo */
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import QRCode from 'qrcode';
import sharp from 'sharp';

const RAIZ = join(import.meta.dirname, '..', '..');
const requerir = createRequire(join(RAIZ, 'package.json'));

const ROJO = '#F20D20';
const NEGRO = '#101010';
const BLANCO = '#FFFFFF';

/** Las tres apps, con el paquete de cada una en Google Play (apps/<app>/app.json). */
export const APPS_QR = [
  { id: 'app', app: 'cliente', texto: 'Descarga Divoox' },
  // La página en inglés muestra su propio QR (C-CAPTURAS-POR-IDIOMA): mismo enlace, texto en inglés.
  { id: 'app-en', app: 'cliente', texto: 'Download Divoox' },
  { id: 'driver', app: 'repartidor', texto: 'Divoox Driver' },
  { id: 'merchant', app: 'restaurante', texto: 'Divoox Merchant' },
].map((a) => {
  const paquete = JSON.parse(readFileSync(join(RAIZ, 'apps', a.app, 'app.json'), 'utf8')).expo
    .android.package;
  return { ...a, enlace: `https://play.google.com/store/apps/details?id=${paquete}` };
});

export const VERSIONES_QR = [
  {
    id: 'claro',
    fondo: BLANCO,
    tinta: NEGRO,
    ojo: ROJO,
    iso: '05_Isotipo_GPS_Fondo_Claro.svg',
  },
  // Sobre negro el ojo va blanco: el rojo, leído en gris, cae del lado del fondo y el lector no lo ve.
  {
    id: 'oscuro',
    fondo: NEGRO,
    tinta: BLANCO,
    ojo: BLANCO,
    iso: '06_Isotipo_GPS_Fondo_Oscuro.svg',
  },
];

// ——— Poppins SemiBold a trazos: lector mínimo de TrueType (cmap 4, hmtx, loca y glyf simples) ———
function cargarLetra(ruta) {
  const b = readFileSync(ruta);
  const tablas = {};
  for (let i = 0, n = b.readUInt16BE(4); i < n; i++) {
    const r = 12 + i * 16;
    tablas[b.toString('latin1', r, r + 4)] = b.readUInt32BE(r + 8);
  }
  const unidades = b.readUInt16BE(tablas.head + 18);
  const locaLarga = b.readInt16BE(tablas.head + 50) === 1;
  const metricas = b.readUInt16BE(tablas.hhea + 34);
  // cmap: la subtabla Windows Unicode BMP (formato 4).
  let sub = -1;
  for (let i = 0, n = b.readUInt16BE(tablas.cmap + 2); i < n; i++) {
    const r = tablas.cmap + 4 + i * 8;
    const off = tablas.cmap + b.readUInt32BE(r + 4);
    if (b.readUInt16BE(r) === 3 && b.readUInt16BE(r + 2) === 1 && b.readUInt16BE(off) === 4)
      sub = off;
  }
  if (sub < 0) throw new Error('La letra no trae la tabla cmap de formato 4.');
  const segmentos = b.readUInt16BE(sub + 6) / 2;
  const glifo = (codigo) => {
    for (let s = 0; s < segmentos; s++) {
      const fin = b.readUInt16BE(sub + 14 + s * 2);
      if (codigo > fin) continue;
      const ini = b.readUInt16BE(sub + 16 + segmentos * 2 + s * 2);
      if (codigo < ini) return 0;
      const delta = b.readInt16BE(sub + 16 + segmentos * 4 + s * 2);
      const pRango = sub + 16 + segmentos * 6 + s * 2;
      const rango = b.readUInt16BE(pRango);
      if (!rango) return (codigo + delta) & 0xffff;
      const g = b.readUInt16BE(pRango + rango + (codigo - ini) * 2);
      return g ? (g + delta) & 0xffff : 0;
    }
    return 0;
  };
  const avance = (g) => b.readUInt16BE(tablas.hmtx + Math.min(g, metricas - 1) * 4);
  const loca = (g) =>
    locaLarga ? b.readUInt32BE(tablas.loca + g * 4) : b.readUInt16BE(tablas.loca + g * 2) * 2;
  const contornos = (g) => {
    const ini = tablas.glyf + loca(g);
    if (loca(g + 1) === loca(g)) return [];
    const n = b.readInt16BE(ini);
    if (n < 0) throw new Error(`Glifo compuesto ${g}: el texto del QR no lo necesita.`);
    const finales = [];
    for (let i = 0; i < n; i++) finales.push(b.readUInt16BE(ini + 10 + i * 2));
    const total = finales[n - 1] + 1;
    let p = ini + 10 + n * 2;
    p += 2 + b.readUInt16BE(p);
    const banderas = [];
    while (banderas.length < total) {
      const f = b[p++];
      banderas.push(f);
      if (f & 8) for (let r = b[p++]; r > 0; r--) banderas.push(f);
    }
    const coord = (corta, igual) => {
      const v = [];
      let actual = 0;
      for (const f of banderas) {
        if (f & corta) {
          const d = b[p++];
          actual += f & igual ? d : -d;
        } else if (!(f & igual)) {
          actual += b.readInt16BE(p);
          p += 2;
        }
        v.push(actual);
      }
      return v;
    };
    const xs = coord(2, 16);
    const ys = coord(4, 32);
    const salida = [];
    let desde = 0;
    for (const fin of finales) {
      const puntos = [];
      for (let i = desde; i <= fin; i++) puntos.push({ x: xs[i], y: ys[i], en: banderas[i] & 1 });
      salida.push(puntos);
      desde = fin + 1;
    }
    return salida;
  };
  return { unidades, glifo, avance, contornos };
}

/** El texto como un solo trazo SVG, centrado en `cx` con la línea base en `base`. */
export function textoATrazo(letra, texto, tam, cx, base) {
  const e = tam / letra.unidades;
  const glifos = [...texto].map((c) => letra.glifo(c.codePointAt(0)));
  const ancho = glifos.reduce((s, g) => s + letra.avance(g), 0) * e;
  let x0 = cx - ancho / 2;
  const n = (v) => Number(v.toFixed(2));
  let d = '';
  for (const g of glifos) {
    for (const c of letra.contornos(g)) {
      const P = c.map((q) => ({ x: x0 + q.x * e, y: base - q.y * e, en: q.en }));
      // Arranca en un punto sobre la curva (o en el medio de dos de control).
      let k = P.findIndex((q) => q.en);
      const inicio =
        k >= 0 ? P[k] : { x: (P[0].x + P.at(-1).x) / 2, y: (P[0].y + P.at(-1).y) / 2, en: 1 };
      if (k < 0) k = -1;
      const orden = k >= 0 ? [...P.slice(k + 1), ...P.slice(0, k + 1)] : [...P, inicio];
      d += `M${n(inicio.x)} ${n(inicio.y)}`;
      let control = null;
      for (const q of orden) {
        if (q.en) {
          d += control
            ? `Q${n(control.x)} ${n(control.y)} ${n(q.x)} ${n(q.y)}`
            : `L${n(q.x)} ${n(q.y)}`;
          control = null;
        } else if (control) {
          const m = { x: (control.x + q.x) / 2, y: (control.y + q.y) / 2 };
          d += `Q${n(control.x)} ${n(control.y)} ${n(m.x)} ${n(m.y)}`;
          control = q;
        } else control = q;
      }
      if (control) d += `Q${n(control.x)} ${n(control.y)} ${n(inicio.x)} ${n(inicio.y)}`;
      d += 'Z';
    }
    x0 += letra.avance(g) * e;
  }
  return { d, ancho };
}

let letraCache;
export const letra = () =>
  (letraCache ??= cargarLetra(
    requerir.resolve('@expo-google-fonts/poppins/600SemiBold/Poppins_600SemiBold.ttf'),
  ));

/** El isotipo aprobado, sin tocar sus trazados, dentro de una caja (proporción conservada). */
function isotipo(archivo, x, y, lado) {
  const svg = readFileSync(join(RAIZ, 'identidad-divoox/Divoox_Vectoriales', archivo), 'utf8');
  const caja = /viewBox="([^"]+)"/.exec(svg)[1];
  const trazos = svg
    .replace(/^[\s\S]*?<svg[^>]*>/, '')
    .replace(/<\/svg>\s*$/, '')
    .replace(/<title>[\s\S]*?<\/title>/, '');
  return `<svg x="${x}" y="${y}" width="${lado}" height="${lado}" viewBox="${caja}" preserveAspectRatio="xMidYMid meet">${trazos}</svg>`;
}

/**
 * El QR de una app en una versión. Unidades: el módulo del QR. Devuelve el SVG (con o sin fondo) y
 * sus medidas en módulos.
 */
export function svgQr(app, version, { conFondo = true, ancho = '120mm', anchoPx } = {}) {
  const qr = QRCode.create(app.enlace, { errorCorrectionLevel: 'H' });
  const n = qr.modules.size;
  const oscuro = (f, c) => f >= 0 && c >= 0 && f < n && c < n && qr.modules.get(f, c);
  const margen = 4;
  const W = n + margen * 2;
  // El isotipo tapa un cuadrado de ~21 % del lado (≈ 5 % del área; el nivel H recupera hasta 30 %).
  let hueco = Math.round(n * 0.21);
  if (hueco % 2 !== n % 2) hueco++;
  const h0 = (n - hueco) / 2;
  const enHueco = (f, c) => f >= h0 && f < h0 + hueco && c >= h0 && c < h0 + hueco;
  const enOjo = (f, c) => (f < 7 && c < 7) || (f < 7 && c >= n - 7) || (f >= n - 7 && c < 7);

  let d = '';
  for (let f = 0; f < n; f++) {
    let c = 0;
    while (c < n) {
      if (!oscuro(f, c) || enOjo(f, c) || enHueco(f, c)) {
        c++;
        continue;
      }
      let fin = c;
      while (fin + 1 < n && oscuro(f, fin + 1) && !enOjo(f, fin + 1) && !enHueco(f, fin + 1)) fin++;
      // Si abajo también hay módulo, el tramo baja una pizca para que no se vea la costura al pintarlo.
      const abajo = [...Array(fin - c + 1).keys()].every(
        (i) => oscuro(f + 1, c + i) && !enHueco(f + 1, c + i) && !enOjo(f + 1, c + i),
      );
      d += `M${c + margen} ${f + margen}h${fin - c + 1}v${abajo ? 1.05 : 1}h${-(fin - c + 1)}z`;
      c = fin + 1;
    }
  }
  const ojos = [
    [0, 0],
    [0, n - 7],
    [n - 7, 0],
  ]
    .map(([f, c]) => {
      const x = c + margen;
      const y = f + margen;
      const marco = `M${x + 1.6} ${y}h3.8a1.6 1.6 0 0 1 1.6 1.6v3.8a1.6 1.6 0 0 1-1.6 1.6h-3.8a1.6 1.6 0 0 1-1.6-1.6v-3.8a1.6 1.6 0 0 1 1.6-1.6z M${x + 1.9} ${y + 1}h3.2a0.9 0.9 0 0 1 0.9 0.9v3.2a0.9 0.9 0 0 1-0.9 0.9h-3.2a0.9 0.9 0 0 1-0.9-0.9v-3.2a0.9 0.9 0 0 1 0.9-0.9z`;
      return `<path fill="${version.tinta}" fill-rule="evenodd" d="${marco}"/><rect x="${x + 2}" y="${y + 2}" width="3" height="3" rx="0.7" fill="${version.ojo}"/>`;
    })
    .join('');
  const pad = hueco * 0.04;
  const logo = isotipo(version.iso, h0 + margen + pad, h0 + margen + pad, hueco - pad * 2);

  // El nombre de la app: mismo tamaño en las tres, que el más largo quepa en el 80 % del ancho.
  const L = letra();
  const largo = Math.max(...APPS_QR.map((a) => textoATrazo(L, a.texto, 1, 0, 0).ancho));
  const tam = Math.min((W * 0.8) / largo, W * 0.105);
  const base = W + tam * 0.35;
  const H = Number((base + tam * 0.75).toFixed(2));
  const texto = textoATrazo(L, app.texto, tam, W / 2, base);

  const medidas = anchoPx
    ? `width="${anchoPx}" height="${Math.round((anchoPx * H) / W)}"`
    : `width="${ancho}" height="${(Number.parseFloat(ancho) * H) / W}mm"`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" ${medidas}><title>${app.texto} · ${app.enlace}</title>${
    conFondo ? `<rect width="${W}" height="${H}" fill="${version.fondo}"/>` : ''
  }<path fill="${version.tinta}" d="${d}"/>${ojos}${logo}<path fill="${version.tinta}" d="${texto.d}"/></svg>\n`;
  return { svg, W, H, n };
}

/** Escribe en `carpeta` los seis archivos de cada app. Devuelve los nombres. */
export async function escribirQrApps(carpeta) {
  const hechos = [];
  for (const app of APPS_QR)
    for (const v of VERSIONES_QR) {
      const base = `divoox-qr-${app.id}-${v.id}`;
      writeFileSync(join(carpeta, `${base}.svg`), svgQr(app, v).svg);
      for (const conFondo of [true, false]) {
        const { svg } = svgQr(app, v, { conFondo, anchoPx: 4000 });
        const nombre = `${base}${conFondo ? '' : '-transparente'}.png`;
        await sharp(Buffer.from(svg))
          .png({ compressionLevel: 9 })
          .withMetadata({ density: 300 })
          .toFile(join(carpeta, nombre));
        hechos.push(nombre);
      }
      hechos.push(`${base}.svg`);
    }
  return hechos.sort();
}
