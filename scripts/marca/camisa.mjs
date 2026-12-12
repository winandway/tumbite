// C-CAMISA-OFICIAL (12 dic 2026, orden de Richard por Gerencia): la camisa oficial de Divoox, lista
// para que quien manda a hacer camisas descargue el modelo.
//
// El modelo es el que Richard pasó el 12 dic 2026 (material-de-richard): la camisa es UNA sola, negra,
// de manga larga.
//   - Espalda: su lámina «espalda-modelo-original»: tres franjas verticales al centro (blanca fina, roja
//     ancha, blanca fina) cortadas por el logo en blanco con sus puntos rojos. Donde su lámina decía
//     VENEZUELA no va nada.
//   - Pecho: el logo Divoox otra vez, en blanco. Queda lista la otra lectura de sus palabras («con fondo
//     blanco»): el logo sobre una placa blanca (opción «placa»), para que él señale una.
//   - Los QR de las tres apps, con su lámina «qr-tres-apps-transparente» (frase, tres tarjetas y
//     divoox.com), debajo del logo del pecho: es la parte más plana y quieta de la camisa y queda de
//     frente a quien apunta la cámara.
//
// Este archivo dibuja dos cosas, las dos en milímetros reales (1 unidad = 1 mm):
//   - el ARTE para la imprenta (lo que se estampa, sin la camisa): frente y espalda;
//   - la VISTA de la camisa con el arte puesto en su lugar (lo que la página voltea).
// Los logos salen de los vectores aprobados, sin tocar sus trazados (la lámina de Richard no se usa como
// arte final), y los QR de qrApps.mjs (C-QR-APPS): aquí no se redibuja ninguno. El QR impreso mide
// siempre 5 cm o más: si un cambio lo achica, el guion se niega.
/* eslint-disable security/detect-object-injection -- guion local sobre archivos fijos del repo */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { APPS_QR, VERSIONES_QR, letra, svgQr, textoATrazo } from './qrApps.mjs';

const RAIZ = join(import.meta.dirname, '..', '..');

export const ROJO = '#F20D20';
export const NEGRO = '#101010';
export const BLANCO = '#FFFFFF';

/** El QR impreso nunca mide menos que esto (C-QR-APPS: a 5 cm se lee con cualquier celular). */
export const QR_MINIMO_MM = 50;

const VECTORES = join(RAIZ, 'identidad-divoox/Divoox_Vectoriales');
const LOGO_OSCURO = readFileSync(join(VECTORES, '02_Logo_Completo_Fondo_Oscuro.svg'), 'utf8');

/**
 * El logo como va en la lámina de Richard: todo blanco, con el punto del símbolo y el de la «i» en
 * rojo. Son los mismos trazados del vector aprobado para fondo oscuro; solo la X pasa de rojo a blanco.
 */
function logoBlanco() {
  const rojo = /<path fill="#F20D20" d="([^"]+)"\/>/.exec(LOGO_OSCURO);
  if (!rojo) throw new Error('El logo para fondo oscuro ya no trae su trazado rojo.');
  const partes = rojo[1]
    .split('Z')
    .map((p) => p.trim())
    .filter(Boolean);
  // La X es lo que queda a la derecha de las letras; los dos puntos quedan a la izquierda.
  const esX = (p) => Number(/^M(\d+)/.exec(p)[1]) > 1700;
  const x = partes.filter(esX);
  const puntos = partes.filter((p) => !esX(p));
  if (x.length !== 3 || puntos.length !== 2)
    throw new Error('El logo para fondo oscuro cambió: revisa cuáles trazados son la X.');
  const d = (lista) => lista.map((p) => `${p} Z`).join(' ');
  return LOGO_OSCURO.replace(
    rojo[0],
    `<path fill="${BLANCO}" d="${d(x)}"/><path fill="${ROJO}" d="${d(puntos)}"/>`,
  );
}
const LOGOS = {
  // Sobre la tela negra: como en la lámina de Richard.
  blanco: logoBlanco(),
  // Sobre la placa blanca (la otra opción del pecho): el logo aprobado para fondo claro.
  claro: readFileSync(join(VECTORES, '01_Logo_Completo_Fondo_Claro.svg'), 'utf8'),
};

/** Las dos lecturas del pecho. La primera es la que lleva la camisa; la otra espera a Richard. */
export const PECHOS = ['blanco', 'placa'];

export const IDIOMAS = ['es', 'en'];
const FRASE = {
  es: 'Descarga nuestras apps en Google Play',
  en: 'Download our apps on Google Play',
};

/** Las tres apps con el nombre que va debajo de cada QR en la camisa (como en la lámina de Richard). */
const APPS = [
  { id: 'app', nombre: 'Divoox' },
  { id: 'driver', nombre: 'Divoox Driver' },
  { id: 'merchant', nombre: 'Divoox Merchant' },
].map((a) => ({ ...a, enlace: APPS_QR.find((q) => q.id === a.id).enlace }));
export const ENLACES_QR = APPS.map((a) => a.enlace);

const n2 = (v) => Number(v.toFixed(2));

/** Un logo aprobado, sin tocar sus trazados, a `ancho` mm (la proporción se conserva). */
function logo(cual, x, y, ancho) {
  const svg = LOGOS[cual];
  const [, , w, h] = /viewBox="([^"]+)"/.exec(svg)[1].split(/\s+/).map(Number);
  const trazos = svg
    .replace(/^[\s\S]*?<svg[^>]*>/, '')
    .replace(/<\/svg>\s*$/, '')
    .replace(/<title>[\s\S]*?<\/title>/, '');
  const alto = (ancho * h) / w;
  return {
    alto,
    svg: `<svg x="${n2(x)}" y="${n2(y)}" width="${n2(ancho)}" height="${n2(alto)}" viewBox="0 0 ${w} ${h}">${trazos}</svg>`,
  };
}

/** El QR claro de una app (negro, ojos rojos, isotipo al centro), sin su texto, en un cuadrado. */
function qr(app, x, y, lado) {
  const { svg, W, n } = svgQr({ texto: app.nombre, enlace: app.enlace }, VERSIONES_QR[0], {
    conFondo: false,
  });
  const dentro = svg
    .replace(/<path fill="[^"]+" d="[^"]+"\/><\/svg>\s*$/, '</svg>')
    .replace(/^[\s\S]*?<svg[^>]*>/, '')
    .replace(/<\/svg>\s*$/, '')
    .replace(/<title>[\s\S]*?<\/title>/, '');
  // Lo que mide el código solo (sin su margen libre), que es lo que lee la cámara.
  const codigo = (lado * n) / W;
  if (codigo < QR_MINIMO_MM)
    throw new Error(
      `El QR de ${app.nombre} quedaría de ${codigo.toFixed(1)} mm: el mínimo es ${QR_MINIMO_MM} mm.`,
    );
  return {
    codigo,
    svg: `<svg x="${n2(x)}" y="${n2(y)}" width="${n2(lado)}" height="${n2(lado)}" viewBox="0 0 ${W} ${W}">${dentro}</svg>`,
  };
}

const texto = (t, tam, cx, base, color) => {
  const { d, ancho } = textoATrazo(letra(), t, tam, cx, base);
  return { ancho, svg: `<path fill="${color}" d="${d}"/>` };
};

// El nombre de la app: mismo tamaño en las tres tarjetas, que el más largo quepa en el 82 % del ancho.
const ANCHO_NOMBRE = Math.max(...APPS.map((a) => textoATrazo(letra(), a.nombre, 1, 0, 0).ancho));

/** La tarjeta de un QR: fondo de color, placa blanca con el QR y el nombre de la app debajo. */
function tarjeta(app, x, y, ancho) {
  const alto = ancho * 1.2;
  const borde = ancho * 0.036;
  const placa = ancho - borde * 2;
  const aire = ancho * 0.012;
  const codigo = qr(app, x + borde + aire, y + borde + aire, placa - aire * 2);
  const tam = (ancho * 0.82) / ANCHO_NOMBRE;
  const base = y + borde + placa + (alto - borde - placa) * 0.66;
  return {
    alto,
    codigo: codigo.codigo,
    // Dónde cae la tarjeta en el arte y qué enlace debe abrir: lo usa comprobar-camisa.mjs.
    caja: { x, y, ancho, alto, enlace: app.enlace, nombre: app.nombre },
    svg:
      `<rect x="${n2(x)}" y="${n2(y)}" width="${n2(ancho)}" height="${n2(alto)}" rx="${n2(ancho * 0.09)}" fill="${ROJO}"/>` +
      `<rect x="${n2(x + borde)}" y="${n2(y + borde)}" width="${n2(placa)}" height="${n2(placa)}" rx="${n2(ancho * 0.06)}" fill="${BLANCO}"/>` +
      codigo.svg +
      texto(app.nombre, tam, x + ancho / 2, base, BLANCO).svg,
  };
}

// ——— El arte: lo que se estampa, en su lienzo, a tamaño real ———

/**
 * Medidas del frente, en mm. El lienzo va centrado en el pecho; su borde de arriba, bajo el cuello.
 * `placa` es el aire que deja la placa blanca alrededor del logo en la otra opción del pecho.
 */
export const FRENTE = {
  ancho: 290,
  logo: 280,
  bajoCuello: 90,
  bajoLogo: 40,
  frase: 270,
  tarjeta: 86,
  placa: 14,
};
/**
 * Medidas de la espalda, en mm: las franjas (`roja` ancha al centro, una `blanca` fina a cada lado,
 * `separacion` de tela entre ellas), el tramo de `arriba` del logo, el `aire` entre las franjas y el
 * logo, y el tramo de `abajo`.
 */
export const ESPALDA = {
  ancho: 300,
  logo: 300,
  bajoCuello: 60,
  roja: 40,
  blanca: 11,
  separacion: 11,
  arriba: 83,
  aire: 14,
  abajo: 313,
};

/** El logo del pecho: en blanco sobre la tela o, en la otra opción, sobre su placa blanca. */
function pecho(cual) {
  const x = (FRENTE.ancho - FRENTE.logo) / 2;
  if (cual === 'blanco') {
    const l = logo('blanco', x, 0, FRENTE.logo);
    return { alto: l.alto, svg: l.svg };
  }
  const l = logo('claro', x + FRENTE.placa, FRENTE.placa, FRENTE.logo - FRENTE.placa * 2);
  const alto = l.alto + FRENTE.placa * 2;
  return {
    alto,
    svg: `<rect x="${n2(x)}" y="0" width="${FRENTE.logo}" height="${n2(alto)}" rx="10" fill="${BLANCO}"/>${l.svg}`,
  };
}

/** El arte del frente: el logo en el pecho y, debajo, la frase, los tres QR y divoox.com. */
export function arteFrente(idioma, cual = PECHOS[0]) {
  const A = FRENTE.ancho;
  const l = pecho(cual);
  const tamFrase = FRENTE.frase / textoATrazo(letra(), FRASE[idioma], 1, 0, 0).ancho;
  const baseFrase = l.alto + FRENTE.bajoLogo + tamFrase * 0.72;
  const frase = texto(FRASE[idioma], tamFrase, A / 2, baseFrase, BLANCO);
  const yTarjetas = baseFrase + 16;
  const separacion = (A - FRENTE.tarjeta * 3) / 2;
  const tarjetas = APPS.map((a, i) =>
    tarjeta(a, i * (FRENTE.tarjeta + separacion), yTarjetas, FRENTE.tarjeta),
  );
  const tamWeb = 20;
  const baseWeb = yTarjetas + tarjetas[0].alto + 16 + tamWeb * 0.72;
  const web = texto('divoox.com', tamWeb, A / 2, baseWeb, BLANCO);
  return {
    ancho: A,
    alto: Math.ceil(baseWeb + tamWeb * 0.3),
    dentro: l.svg + frase.svg + tarjetas.map((t) => t.svg).join('') + web.svg,
    cajas: tarjetas.map((t) => t.caja),
    medidas: {
      logoAlto: l.alto,
      fraseLetra: tamFrase * 0.7,
      tarjetaAlto: tarjetas[0].alto,
      separacion,
      codigo: tarjetas[0].codigo,
      webLetra: tamWeb * 0.7,
      webAncho: web.ancho,
    },
  };
}

/** El arte de la espalda: las tres franjas al centro, cortadas por el logo. Sin texto debajo. */
export function arteEspalda() {
  const A = ESPALDA.ancho;
  const l = logo('blanco', (A - ESPALDA.logo) / 2, ESPALDA.arriba + ESPALDA.aire, ESPALDA.logo);
  const yAbajo = ESPALDA.arriba + ESPALDA.aire * 2 + l.alto;
  const alto = Math.ceil(yAbajo + ESPALDA.abajo);
  const xRoja = (A - ESPALDA.roja) / 2;
  const xBlancas = [
    xRoja - ESPALDA.separacion - ESPALDA.blanca,
    xRoja + ESPALDA.roja + ESPALDA.separacion,
  ];
  const tramo = (y, h) =>
    `<rect x="${n2(xRoja)}" y="${n2(y)}" width="${ESPALDA.roja}" height="${n2(h)}" fill="${ROJO}"/>` +
    xBlancas
      .map(
        (x) =>
          `<rect x="${n2(x)}" y="${n2(y)}" width="${ESPALDA.blanca}" height="${n2(h)}" fill="${BLANCO}"/>`,
      )
      .join('');
  return {
    ancho: A,
    alto,
    dentro: tramo(0, ESPALDA.arriba) + l.svg + tramo(yAbajo, alto - yAbajo),
    cajas: [],
    medidas: {
      logoAlto: l.alto,
      franjas: ESPALDA.roja + (ESPALDA.separacion + ESPALDA.blanca) * 2,
      abajo: alto - yAbajo,
    },
  };
}

/** El arte como archivo SVG: en mm reales, o a `anchoPx` píxeles para sacar el PNG. */
export function svgArte(arte, titulo, { anchoPx } = {}) {
  const medidas = anchoPx
    ? `width="${anchoPx}" height="${Math.round((anchoPx * arte.alto) / arte.ancho)}"`
    : `width="${arte.ancho}mm" height="${arte.alto}mm"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${arte.ancho} ${arte.alto}" ${medidas}><title>${titulo}</title>${arte.dentro}</svg>\n`;
}

// ——— La vista: la camisa dibujada, con el arte en su lugar (lienzo de 1000 × 1000 mm) ———

/** Dónde cae la esquina del arte sobre la camisa dibujada. */
const CUELLO_FRENTE = 135;
const CUELLO_ESPALDA = 113;
export const SITIO = {
  frente: { x: (1000 - FRENTE.ancho) / 2, y: CUELLO_FRENTE + FRENTE.bajoCuello },
  espalda: { x: (1000 - ESPALDA.ancho) / 2, y: CUELLO_ESPALDA + ESPALDA.bajoCuello },
};
// Las costuras y el cuello, apenas más claros que la tela, para que la camisa negra se entienda.
const COSTURA = '#3A3A3A';
const CUELLO = '#1E1E1E';

/**
 * La camisa negra de manga larga, vista de frente o de espalda. Dibujo plano, sin sombras ni brillos:
 * el cuerpo, las dos mangas con sus puños y el cuello. Lo único de color es el arte.
 */
export function svgVista(lado, idioma, { marcas = '', cual = PECHOS[0] } = {}) {
  const frente = lado === 'frente';
  const hundido = frente ? 174 : 116;
  const trazo = `stroke="${COSTURA}" stroke-width="2" stroke-linejoin="round"`;
  const mitad = `
    <path d="M412 98C352 110 288 138 240 175L64 716L150 748L250 330Q330 190 412 98Z" fill="${NEGRO}" ${trazo}/>
    <path d="M69 700.8L153.7 732.4" fill="none" ${trazo}/>`;
  const cuello = frente
    ? `<path d="M412 98Q500 68 588 98Q500 150 412 98Z" fill="${CUELLO}" ${trazo}/>
       <path d="M408 96Q500 178 592 96L576 92Q500 152 424 92Z" fill="${NEGRO}" ${trazo}/>`
    : `<path d="M410 94Q500 104 590 94L588 106Q500 124 412 106Z" fill="${NEGRO}" ${trazo}/>`;
  const arte = frente ? arteFrente(idioma, cual) : arteEspalda();
  const s = SITIO[lado];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="40 50 920 880" width="920" height="880"><title>Camisa oficial Divoox · ${frente ? 'frente' : 'espalda'}</title>
    <path d="M412 98Q330 190 250 330L256 900Q500 912 744 900L750 330Q670 190 588 98Q500 ${hundido} 412 98Z" fill="${NEGRO}" ${trazo}/>
    ${mitad}<g transform="translate(1000 0) scale(-1 1)">${mitad}</g>
    ${cuello}
    <svg x="${n2(s.x)}" y="${n2(s.y)}" width="${arte.ancho}" height="${arte.alto}" viewBox="0 0 ${arte.ancho} ${arte.alto}">${arte.dentro}</svg>
    ${marcas}</svg>\n`;
}

/** Los nombres de los archivos de la camisa, en un solo lugar. */
export const nombres = {
  frente: (idioma) => `divoox-camisa-frente-${idioma}`,
  espalda: 'divoox-camisa-espalda',
  vista: (lado, idioma) =>
    lado === 'frente'
      ? `divoox-camisa-vista-frente-${idioma}.svg`
      : 'divoox-camisa-vista-espalda.svg',
  medidas: (idioma) => `divoox-camisa-medidas-${idioma}.pdf`,
  zip: 'divoox-camisa-oficial.zip',
  leeme: 'divoox-camisa-LEEME.txt',
  /** La otra opción del pecho: fuera del kit público, solo para que Richard la vea. */
  opcion: (cual, idioma) => `divoox-camisa-opcion-${cual}-frente-${idioma}`,
  carpetaOpciones: 'camisa-opciones',
};
