// C-WHATSAPP-PEDIDOS (30 nov 2026): CREA en Meta las plantillas de los avisos (viajes, envíos, comida,
// logística, saldo cargado, llamado a conectarse y bono por meta), en español e inglés, tal como
// están en apps/servidor/src/whatsappPlantillasAvisos.ts. No manda ningún mensaje a nadie. Si una ya
// existe con ese nombre e idioma, no la duplica: dice su estado.
//
// Las que llevan foto arriba necesitan una imagen de muestra subida a Meta (la API de subidas de la
// app «meta-app-id»): se sube una sola vez por corrida y su identificador va en cada una. Las que
// llevan un PDF arriba (el recibo de viaje), igual, con un PDF de muestra.
//
// Uso (desde la raíz del repositorio):
//   node scripts/whatsapp/enviar-avisos-a-meta.mjs           → muestra lo que mandaría, sin llamar a Meta
//   node scripts/whatsapp/enviar-avisos-a-meta.mjs --enviar  → las crea en Meta
//   node scripts/whatsapp/enviar-avisos-a-meta.mjs --estado  → solo dice el estado de cada una en Meta
//   … --solo divoox_verificar_celular                        → solo esa plantilla (es y en_US)
/* eslint-disable security/detect-non-literal-fs-filename -- archivos fijos de ~/.config y del repositorio */
import { execFileSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  PLANTILLAS_AVISOS as TODAS,
  creacionAvisoEnMeta,
} from '../../apps/servidor/src/whatsappPlantillasAvisos.ts';
import { palabrasProhibidasEn } from '../../apps/servidor/src/plantillaPalabras.ts';
import { VERSION_META, credenciales, errorEnPalabras, meta } from './meta-comun.mjs';

const enviar = process.argv.includes('--enviar');
// C-CODIGO-LLEGA: --solo <nombre> limita la corrida a una plantilla (sus dos idiomas).
const iSolo = process.argv.indexOf('--solo');
const solo = iSolo > -1 ? process.argv[iSolo + 1] : null;
const PLANTILLAS_AVISOS = solo ? TODAS.filter((p) => p.nombre === solo) : TODAS;
if (solo && !PLANTILLAS_AVISOS.length) {
  console.error(`No hay ninguna plantilla llamada «${solo}».`);
  process.exit(1);
}
const soloEstado = process.argv.includes('--estado');

if (!enviar && !soloEstado) {
  for (const p of PLANTILLAS_AVISOS) {
    console.log(
      `«${p.nombre}» (${p.idioma}${p.imagen ? ', con foto' : ''}${p.documento ? ', con PDF' : ''}):`,
    );
    console.log(JSON.stringify(creacionAvisoEnMeta(p, 'MUESTRA'), null, 2));
  }
  console.log(
    `\n${PLANTILLAS_AVISOS.length} plantillas. No se llamó a Meta. Para crearlas, agrega --enviar.`,
  );
  process.exit(0);
}

const { token, waba } = credenciales();

/** Estado actual en Meta de cada una (una sola lectura de la lista). */
async function listaEnMeta() {
  const r = await meta(
    `${waba}/message_templates?fields=name,language,status,category,rejected_reason&limit=200`,
    { token },
  );
  if (!r.ok) {
    console.error(errorEnPalabras(r));
    process.exit(1);
  }
  return r.datos?.data ?? [];
}

if (soloEstado) {
  const lista = await listaEnMeta();
  for (const p of PLANTILLAS_AVISOS) {
    const t = lista.find((x) => x.name === p.nombre && x.language === p.idioma);
    console.log(
      `${p.nombre} (${p.idioma}): ${t ? `${t.status} · ${t.category}${t.rejected_reason && t.rejected_reason !== 'NONE' ? ` · ${t.rejected_reason}` : ''}` : 'sin crear'}`,
    );
  }
  process.exit(0);
}

/** Sube la muestra a Meta (foto o PDF) y devuelve su identificador para las plantillas que la llevan. */
async function subirMuestra(formato) {
  const appId = readFileSync(join(homedir(), '.config', 'tumbite', 'meta-app-id'), 'utf8').trim();
  if (!/^\d{5,25}$/.test(appId)) throw new Error('meta-app-id no tiene forma de número');
  // La tarjeta de Divoox (og.png), pasada a JPEG o a PDF con la herramienta de la Mac.
  const extension = formato === 'pdf' ? 'pdf' : 'jpg';
  const tipo = formato === 'pdf' ? 'application/pdf' : 'image/jpeg';
  const archivo = join(tmpdir(), `divoox-muestra-aviso.${extension}`);
  execFileSync('sips', [
    '-s',
    'format',
    formato,
    join(import.meta.dirname, '..', '..', 'apps', 'panel', 'public', 'og.png'),
    '--out',
    archivo,
  ]);
  const bytes = readFileSync(archivo);
  const sesion = await fetch(
    `https://graph.facebook.com/${VERSION_META}/${appId}/uploads?file_name=muestra.${extension}&file_length=${statSync(archivo).size}&file_type=${tipo}`,
    { method: 'POST', headers: { authorization: `Bearer ${token}` } },
  ).then((r) => r.json());
  if (!sesion?.id)
    throw new Error(`no se abrió la subida: ${JSON.stringify(sesion?.error ?? sesion)}`);
  const subida = await fetch(`https://graph.facebook.com/${VERSION_META}/${sesion.id}`, {
    method: 'POST',
    headers: { authorization: `OAuth ${token}`, file_offset: '0' },
    body: bytes,
  }).then((r) => r.json());
  if (!subida?.h)
    throw new Error(`no se subió la muestra: ${JSON.stringify(subida?.error ?? subida)}`);
  return subida.h;
}

const lista = await listaEnMeta();
const muestras = new Map();
let fallas = 0;
for (const p of PLANTILLAS_AVISOS) {
  const ya = lista.find((x) => x.name === p.nombre && x.language === p.idioma);
  if (ya) {
    console.log(
      `«${p.nombre}» (${p.idioma}) ya existe: ${ya.status}, ${ya.category}. No se duplica.`,
    );
    continue;
  }
  // C-PLANTILLA-UTILITY: una plantilla con palabra de promoción («regalo», «bono»…) nunca va a Meta.
  const prohibidas = palabrasProhibidasEn(`${p.cuerpo} ${p.boton?.texto ?? ''}`);
  if (prohibidas.length) {
    fallas++;
    console.error(`NO se manda «${p.nombre}» (${p.idioma}): lleva ${prohibidas.join(', ')}.`);
    continue;
  }
  const formato = p.documento ? 'pdf' : p.imagen ? 'jpeg' : null;
  if (formato && !muestras.has(formato)) muestras.set(formato, await subirMuestra(formato));
  const r = await meta(`${waba}/message_templates`, {
    token,
    metodo: 'POST',
    cuerpo: creacionAvisoEnMeta(p, muestras.get(formato)),
  });
  if (!r.ok) {
    fallas++;
    console.error(`No se pudo crear «${p.nombre}» (${p.idioma}).\n${errorEnPalabras(r)}`);
    continue;
  }
  console.log(
    `Creada «${p.nombre}» (${p.idioma}): estado ${r.datos?.status}, categoría ${r.datos?.category}.`,
  );
}
process.exit(fallas ? 1 : 0);
