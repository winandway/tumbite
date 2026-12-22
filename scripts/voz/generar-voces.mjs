// C-VOZ-BIENVENIDA (22 dic 2026, Richard): genera UNA sola vez, sin conexión, los audios de la voz de
// bienvenida y despedida de Driver con ElevenLabs. Nunca se llama a ElevenLabs desde la app ni desde
// el servidor: la app toca estos archivos.
//
//   node scripts/voz/generar-voces.mjs            → solo calcula el costo de lo que falta (no gasta)
//   node scripts/voz/generar-voces.mjs --generar  → genera lo que falta (frena si pasa de 10 USD)
//   … --generar --aprobado                        → pasa el tope (solo con el sí escrito de Gerencia)
//
// - Las frases (pocas) van empaquetadas en la app: apps/repartidor/assets/voz/<idioma>/.
// - Los nombres (muchos) quedan fuera del repo, en ~/Divoox-privado/voz-nombres/<idioma>/, y los sube
//   al almacén del sitio scripts/voz/subir-voces-almacen.mjs. La app los pide a /datos/voz/….
// - La llave vive en ~/.config/tumbite/elevenlabs (fuera de repos). Nunca en el código.
// - Solo genera lo que falta o lo que cambió de texto (huella por archivo): repetir no gasta.
/* eslint-disable security/detect-non-literal-fs-filename, security/detect-object-injection -- guion local sobre carpetas fijas */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { claveNombre } from '../../apps/repartidor/src/voz/claveNombre.ts';

const raiz = join(import.meta.dirname, '..', '..');
const conf = JSON.parse(readFileSync(join(raiz, 'apps/repartidor/src/voz/frases.json'), 'utf8'));
const listas = JSON.parse(
  readFileSync(join(import.meta.dirname, 'nombres-frecuentes.json'), 'utf8'),
);
const carpetaFrases = join(raiz, 'apps/repartidor/assets/voz');
const carpetaNombres = join(homedir(), 'Divoox-privado', 'voz-nombres');
const generar = process.argv.includes('--generar');
const aprobado = process.argv.includes('--aprobado');
const TOPE_USD = 10;
// Plan Creator de ElevenLabs: 22 USD por 100 000 créditos; eleven_multilingual_v2 gasta 1 crédito por letra.
const USD_POR_CREDITO = 22 / 100_000;
const IDIOMAS = ['es', 'en'];

/** Todo lo que hay que tener: ruta, texto y voz. */
function encargos() {
  const lista = [];
  for (const idioma of IDIOMAS) {
    const f = conf.frases[idioma];
    const voz = conf.voces[idioma].id;
    const dir = join(carpetaFrases, idioma);
    lista.push({ idioma, voz, ruta: join(dir, 'saludo.mp3'), texto: f.saludo });
    lista.push({ idioma, voz, ruta: join(dir, 'despedida.mp3'), texto: f.despedida });
    f.inicio.forEach((t, i) =>
      lista.push({ idioma, voz, ruta: join(dir, `inicio-${i + 1}.mp3`), texto: t }),
    );
    f.fin.forEach((t, i) =>
      lista.push({ idioma, voz, ruta: join(dir, `fin-${i + 1}.mp3`), texto: t }),
    );
    const vistos = new Set();
    for (const nombre of listas[idioma]) {
      const clave = claveNombre(nombre);
      if (!clave || vistos.has(clave)) continue;
      vistos.add(clave);
      const dn = join(carpetaNombres, idioma);
      for (const momento of ['saludo', 'despedida']) {
        const texto = conf.conNombre[idioma][momento].replace('{n}', nombre);
        lista.push({ idioma, voz, ruta: join(dn, `${clave}-${momento}.mp3`), texto, clave });
      }
    }
  }
  return lista;
}

const huella = (e) =>
  createHash('sha256')
    .update(JSON.stringify([e.texto, e.voz, conf.modelo, conf.formato, conf.ajustes]))
    .digest('hex')
    .slice(0, 16);
const archivoHuellas = (carpeta) => join(carpeta, 'huellas.json');
const leerHuellas = (carpeta) =>
  existsSync(archivoHuellas(carpeta))
    ? JSON.parse(readFileSync(archivoHuellas(carpeta), 'utf8'))
    : {};
const huellas = { frases: leerHuellas(carpetaFrases), nombres: leerHuellas(carpetaNombres) };
const grupo = (e) => (e.clave ? 'nombres' : 'frases');
const base = (e) => (e.clave ? carpetaNombres : carpetaFrases);
const relativo = (e) => e.ruta.slice(base(e).length + 1);
const falta = (e) => !existsSync(e.ruta) || huellas[grupo(e)][relativo(e)] !== huella(e);

const todos = encargos();
const pendientes = todos.filter(falta);
const creditos = pendientes.reduce((s, e) => s + e.texto.length, 0);
const usd = creditos * USD_POR_CREDITO;
const nombresEs = new Set(todos.filter((e) => e.clave && e.idioma === 'es').map((e) => e.clave))
  .size;
const nombresEn = new Set(todos.filter((e) => e.clave && e.idioma === 'en').map((e) => e.clave))
  .size;
console.log(
  `Audios: ${todos.length} en total (${nombresEs} nombres en español, ${nombresEn} en inglés); faltan ${pendientes.length}.`,
);
console.log(
  `Costo de lo que falta: ${creditos} créditos ≈ ${usd.toFixed(2)} USD (tope ${TOPE_USD} USD).`,
);

const llave = readFileSync(join(homedir(), '.config/tumbite/elevenlabs'), 'utf8').trim();
const sub = await fetch('https://api.elevenlabs.io/v1/user/subscription', {
  headers: { 'xi-api-key': llave },
}).then((r) => r.json());
const quedan = Number(sub.character_limit) - Number(sub.character_count);
console.log(`Créditos que quedan en la cuenta: ${quedan}.`);

if (!generar) process.exit(0);
if (usd > TOPE_USD && !aprobado) {
  console.error(
    `Frenado: pasa de ${TOPE_USD} USD. Avisa a Gerencia con la cifra y repite con --aprobado.`,
  );
  process.exit(2);
}
if (creditos > quedan) {
  console.error('Frenado: la cuenta no tiene créditos suficientes (el plan no admite sobregiro).');
  process.exit(2);
}

async function uno(e) {
  const url = `https://api.elevenlabs.io/v1/text-to-speech/${e.voz}?output_format=${conf.formato}`;
  for (let intento = 1; intento <= 4; intento++) {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'xi-api-key': llave, 'content-type': 'application/json', accept: 'audio/mpeg' },
      body: JSON.stringify({
        text: e.texto,
        model_id: conf.modelo,
        voice_settings: conf.ajustes,
        seed: 22122026,
        language_code: e.idioma,
      }),
    }).catch(() => null);
    if (r?.ok) {
      const bytes = Buffer.from(await r.arrayBuffer());
      if (bytes.length < 1500) throw new Error(`Audio vacío para «${e.texto}»`);
      mkdirSync(join(e.ruta, '..'), { recursive: true });
      writeFileSync(e.ruta, bytes);
      huellas[grupo(e)][relativo(e)] = huella(e);
      return;
    }
    const cuerpo = r ? await r.text().catch(() => '') : 'sin conexión';
    if (r && r.status !== 429 && r.status < 500)
      throw new Error(`${r.status} ${cuerpo.slice(0, 200)}`);
    await new Promise((x) => setTimeout(x, 3000 * intento));
  }
  throw new Error(`No se pudo generar «${e.texto}»`);
}

let hechos = 0;
const fila = [...pendientes];
const guardarHuellas = () => {
  for (const [g, carpeta] of [
    ['frases', carpetaFrases],
    ['nombres', carpetaNombres],
  ]) {
    mkdirSync(carpeta, { recursive: true });
    const orden = Object.fromEntries(
      Object.entries(huellas[g]).sort(([a], [b]) => a.localeCompare(b)),
    );
    writeFileSync(archivoHuellas(carpeta), `${JSON.stringify(orden, null, 1)}\n`);
  }
};
// El plan Creator admite 5 pedidos a la vez; se usan 3.
await Promise.all(
  Array.from({ length: 3 }, async () => {
    while (fila.length) {
      const e = fila.shift();
      await uno(e);
      hechos++;
      if (hechos % 50 === 0) {
        guardarHuellas();
        console.log(`  ${hechos} de ${pendientes.length}`);
      }
    }
  }),
);
guardarHuellas();

// La lista de nombres con audio que lee la app (solo claves, sin acentos).
const conAudio = Object.fromEntries(
  IDIOMAS.map((idioma) => [
    idioma,
    [
      ...new Set(
        todos
          .filter((e) => e.clave && e.idioma === idioma && existsSync(e.ruta))
          .map((e) => e.clave),
      ),
    ].sort(),
  ]),
);
writeFileSync(
  join(raiz, 'apps/repartidor/src/voz/nombresConVoz.ts'),
  `// GENERADO por scripts/voz/generar-voces.mjs (C-VOZ-BIENVENIDA). No se edita a mano.\n` +
    `// Las claves de los nombres de pila que tienen audio en el almacén (/datos/voz/<idioma>/<clave>-<momento>.mp3).\n` +
    `export const NOMBRES_CON_VOZ: Record<'es' | 'en', readonly string[]> = ${JSON.stringify(conAudio, null, 2)};\n`,
);
console.log(`Listo: ${hechos} audios nuevos.`);
