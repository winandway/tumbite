/* eslint-disable security/detect-non-literal-fs-filename, security/detect-object-injection -- guion local: rutas fijas del repositorio y recorrido del texto de la página por posición */
// C-TABULADOR-SERVIDOR (2 dic 2026, Richard: «el deber de ustedes es tomar esos precios y agregárselos al
// sistema») — Venezuela, Ciudad Guayana. Toma los sectores de Guayana de la página de referencia
// (progreso/tabulador-precios/index.html, los que propuso Divoox el 27 nov) y busca cada uno en Google
// Places (Ciudad Guayana, Bolívar). Un sector queda UBICADO solo si el nombre que da Google contiene el del
// sector y cae dentro de la ciudad; si no, sale sin punto y el servidor lo deja en «revisar» (no se cobra
// fijo hasta que alguien lo ponga en el mapa). Escribe apps/servidor/src/tabuladorGuayana.ts.
// La llave sale de ~/.config/tumbite/google-places-key; NUNCA se escribe en el repo ni en la salida.
// Uso: node scripts/tabulador/geocodificar-tabulador-guayana.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const RAIZ = join(import.meta.dirname, '..', '..');
const llave = readFileSync(join(homedir(), '.config/tumbite/google-places-key'), 'utf8').trim();
// La zona de producción VE-BOL-GUAYANA (leída el 2 dic 2026): centro y radio.
const CENTRO = { lat: 8.296, lng: -62.711 };
const RADIO_CIUDAD_KM = 30;

const pagina = readFileSync(join(RAIZ, 'progreso', 'tabulador-precios', 'index.html'), 'utf8');
const ini = pagina.indexOf('guayana: [', pagina.indexOf('const BASE'));
if (ini < 0) throw new Error('no encontré los sectores de Guayana en la página');
let prof = 0;
let fin = pagina.indexOf('[', ini);
for (let i = fin; i < pagina.length; i++) {
  if (pagina[i] === '[') prof++;
  if (pagina[i] === ']') prof--;
  if (prof === 0) {
    fin = i + 1;
    break;
  }
}
const sectores = new Function(`return ${pagina.slice(pagina.indexOf('[', ini), fin)};`)();

const llano = (s) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const km = (a, b) => {
  const r = (x) => (x * Math.PI) / 180;
  const d =
    Math.sin(r(b.lat - a.lat) / 2) ** 2 +
    Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.sqrt(d));
};

async function buscar(texto) {
  const r = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'X-Goog-Api-Key': llave,
      'X-Goog-FieldMask': 'places.displayName,places.formattedAddress,places.location',
    },
    body: JSON.stringify({
      textQuery: `${texto}, Ciudad Guayana, Bolívar, Venezuela`,
      locationBias: {
        circle: { center: { latitude: CENTRO.lat, longitude: CENTRO.lng }, radius: 30000 },
      },
      languageCode: 'es',
      regionCode: 'VE',
      maxResultCount: 5,
    }),
  });
  if (!r.ok) throw new Error(`Places respondió ${r.status}`);
  const d = await r.json();
  return (d.places ?? []).map((p) => ({
    nombre: p.displayName?.text ?? '',
    direccion: p.formattedAddress ?? '',
    lat: p.location?.latitude,
    lng: p.location?.longitude,
  }));
}

/** El primer resultado cuyo nombre contiene el del sector (o al revés) y cae dentro de la ciudad. */
function elegir(lugar, candidatos) {
  const l = llano(lugar);
  return (
    candidatos.find((c) => {
      if (typeof c.lat !== 'number') return false;
      const n = llano(c.nombre);
      const nombreOk = n.includes(l) || (n.length >= 4 && l.includes(n));
      return nombreOk && km(CENTRO, c) <= RADIO_CIUDAD_KM;
    }) ?? null
  );
}

const salidaCand = elegir('Alta Vista', await buscar('Alta Vista, Puerto Ordaz'));
if (!salidaCand) throw new Error('no se pudo ubicar Alta Vista (la salida)');
const filas = [];
for (const s of sectores) {
  const c = elegir(s.lugar, await buscar(s.lugar));
  filas.push({
    lugar: s.lugar,
    grupo: s.via,
    moto: Math.round(Number(s.moto) * 100) || null,
    carro: Math.round(Number(s.carro) * 100) || null,
    lat: c ? Math.round(c.lat * 1e5) / 1e5 : null,
    lng: c ? Math.round(c.lng * 1e5) / 1e5 : null,
  });
  console.log(`${c ? 'ubicado ' : 'REVISAR '} ${s.lugar}${c ? ` → ${c.nombre}` : ''}`);
}

const r5 = (x) => Math.round(x * 1e5) / 1e5;
const salida = {
  nombre: 'Alta Vista',
  lat: r5(salidaCand.lat),
  lng: r5(salidaCand.lng),
  radioKm: 2,
};
const cuerpo = `// GENERADO por scripts/tabulador/geocodificar-tabulador-guayana.mjs — no se edita a mano.
// C-TABULADOR-SERVIDOR (2 dic 2026, Richard), Venezuela: los sectores de Ciudad Guayana que propuso Divoox
// el 27 nov (página de referencia), en centavos de dólar. El punto salió de Google Places solo si el
// nombre coincide y cae en la ciudad; sin punto (lat null) el servidor lo deja en «revisar».

export const SALIDA_GUAYANA = ${JSON.stringify(salida)} as const;

export type SectorGuayana = {
  lugar: string;
  grupo: string;
  moto: number | null;
  carro: number | null;
  lat: number | null;
  lng: number | null;
};

export const SECTORES_GUAYANA: readonly SectorGuayana[] = [
${filas.map((f) => `  ${JSON.stringify(f)},`).join('\n')}
];
`;
writeFileSync(join(RAIZ, 'apps', 'servidor', 'src', 'tabuladorGuayana.ts'), cuerpo);
console.log(
  `listo: ${filas.filter((f) => f.lat != null).length} ubicados y ${filas.filter((f) => f.lat == null).length} para revisar`,
);
