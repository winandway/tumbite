// C-RACHA-DIVOOX (14 dic 2026, orden de Richard por Gerencia): el video de la Racha Divoox y los
// premios de rango, para conductores, en español. Tercera versión. Richard rechazó la primera (muda,
// toda negra) y la segunda (toda blanca, el mismo encuadre de principio a fin y la voz de la Mac). Esta
// sigue el estilo del video «Tu enlace de Divoox», que sí le gustó:
//   · tres tipos de escena que se alternan cada dos o tres segundos: G = el celular GRANDE (la captura
//     a todo lo ancho) con acercamiento y un recuadro sobre el detalle; P = el celular PEQUEÑO a un lado
//     con letras grandes al otro; F = una frase sola y corta. Y L = el cierre con el ícono de Driver;
//   · fondos alternados: el azul oscuro de la marca (#1F4D69, el de Driver), blanco y verde suave;
//     nunca todo negro ni todo blanco;
//   · voz en off de ElevenLabs («Paul», multilingual v2), la voz que eligió Richard, a -16 LUFS; música
//     suave por debajo, a unos -28 LUFS; subtítulos en una franja fija abajo.
// Se dibuja a 1080×1920 y sale vertical de 720×1280 (el formato de Docs), H.264 + AAC con arranque rápido, una sola versión de menos de 12 MB.
//
// Las pantallas y la caja de cada cosa salen de `capturas-racha.mjs` en modo solo video:
//   PUERTO_RACHA=8843 SOLO_VIDEO=1 node scripts/recorrido/capturas-racha.mjs   (→ .recorrido/video-racha)
// Uso:
//   CUADROS=1 node scripts/recorrido/video-racha.mjs   → un cuadro de cada tipo de escena, sin voz,
//     en ~/Documents/Entregas/Divoox/racha-divoox/cuadros-de-muestra (para revisar antes de armar)
//   node scripts/recorrido/video-racha.mjs             → el video entero (pide la voz a ElevenLabs)
//     → ~/Documents/Entregas/Divoox/racha-divoox/video-racha-y-rangos-divoox.mp4
// La clave de ElevenLabs se lee solo en memoria (ELEVENLABS_CLAVE_ARCHIVO, por defecto la cuenta de
// Richard en ~/.config/motor-escenia/elevenlabs-agents); nunca se imprime ni se guarda. Cada frase se
// guarda en .recorrido/video-racha-voz por su texto: rehacer el video no vuelve a cobrar lo que no cambió.
// Música: MUSICA_RACHA=<archivo> o ~/Divoox-privado/musica/cha-cha-cha-1950s-flute-violins-playful.mp3.
/* eslint-disable security/detect-non-literal-fs-filename, security/detect-object-injection -- guion local: rutas fijas del repositorio y de Entregas, escenas por su índice */
/* global document -- los evaluate() corren dentro del navegador */
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';

const RAIZ = join(import.meta.dirname, '..', '..');
const TOMAS = join(RAIZ, '.recorrido', 'video-racha');
const VOCES = join(RAIZ, '.recorrido', 'video-racha-voz');
const TRABAJO = join(RAIZ, '.recorrido', 'video-racha-trabajo');
const ENTREGAS = join(homedir(), 'Documents', 'Entregas', 'Divoox', 'racha-divoox');
const MUESTRAS = join(ENTREGAS, 'cuadros-de-muestra');
const SALIDA = join(ENTREGAS, 'video-racha-y-rangos-divoox.mp4');
const MUSICA =
  process.env.MUSICA_RACHA ??
  join(homedir(), 'Divoox-privado', 'musica', 'cha-cha-cha-1950s-flute-violins-playful.mp3');
const CLAVE_ARCHIVO =
  process.env.ELEVENLABS_CLAVE_ARCHIVO ??
  join(homedir(), '.config', 'motor-escenia', 'elevenlabs-agents');
const VOZ_ID = 'wF7p6L9pwDvZVDoqbRiE'; // «Paul», la voz que eligió Richard
const SOLO_CUADROS = process.env.CUADROS === '1';
const W = 1080;
const H = 1920;
const FRANJA = 330; // la franja fija del subtítulo
const ALTO_UTIL = H - FRANJA;
const AZUL = '#1F4D69';
const VERDE_SUAVE = '#E7F6EC';
const BLANCO = '#FFFFFF';
const FPS = 30;

const b64 = (ruta) => readFileSync(ruta).toString('base64');
const fuente = (paquete, archivo) =>
  `url(data:font/ttf;base64,${b64(join(RAIZ, 'node_modules', '@expo-google-fonts', paquete, archivo))})`;
const sh = (cmd, args) => execFileSync(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] }).toString();
const duracion = (f) =>
  Number(sh('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]));

const NOMBRES = ['tarjeta', 'regresiva', 'historial', 'historial-abajo', 'rangos', 'rangos-abajo'];
for (const n of NOMBRES)
  if (!existsSync(join(TOMAS, `${n}.png`)))
    throw new Error(`falta la toma ${n}: corre capturas-racha.mjs con SOLO_VIDEO=1`);
const TOMA = Object.fromEntries(
  NOMBRES.map((n) => [
    n,
    {
      png: join(TOMAS, `${n}.png`),
      cajas: JSON.parse(readFileSync(join(TOMAS, `${n}.json`), 'utf8')),
    },
  ]),
);
const ANCHO_TOMA = 750;

// ── El guion: una escena cada dos o tres segundos ──
// G: toma, marca (cajas que encierra el recuadro), color del recuadro y `arriba` (lo que no se muestra
//    por encima: en el inicio, los contadores del día, que no son de la racha).
// P: toma, fondo, título grande y texto al lado. F: fondo, frase grande y texto. L: el cierre.
// voz: lo que dice Paul; sub: el subtítulo (<b> rojo de acento, <b class="v"> verde de lo que se gana).
// Las cifras son las de la regla de fábrica (RACHA_FABRICA) y la escalera de rangos (HITOS_PUNTOS).
const ESCENAS = [
  {
    t: 'G',
    toma: 'tarjeta',
    marca: ['dias', 'semana', 'mult'],
    color: 'verde',
    arriba: 470,
    voz: '¿Sabías que conectarte en Divoox te baja la comisión?',
    sub: '¿Sabías que conectarte en Divoox <b class="v">te baja la comisión</b>?',
  },
  {
    t: 'F',
    fondo: AZUL,
    grande: '1 · Tu racha',
    texto: 'Más te conectas,<br><b class="v">menos comisión</b>',
    voz: 'Primero, tu racha.',
  },
  {
    t: 'G',
    toma: 'tarjeta',
    marca: ['hoy'],
    color: 'verde',
    arriba: 470,
    voz: 'Cada hora conectado te da un centavo de descuento.',
    sub: 'Cada hora conectado: <b class="v">1 centavo de descuento</b>.',
  },
  {
    t: 'P',
    toma: 'tarjeta',
    fondo: BLANCO,
    titulo: '4 horas',
    texto: 'conectado y el día <b class="v">cuenta para tu racha</b>',
    voz: 'Con cuatro horas conectado, el día cuenta.',
    sub: 'Con <b class="v">4 horas</b> conectado, el día cuenta.',
  },
  {
    t: 'F',
    fondo: VERDE_SUAVE,
    grande: '<span class="v">×2</span>',
    texto: 'desde el día 7<br>de racha seguida',
    voz: 'Y mientras más días seguidos, más sube tu multiplicador: hasta el doble.',
  },
  {
    t: 'G',
    toma: 'regresiva',
    marca: ['aviso'],
    color: 'rojo',
    arriba: 380,
    voz: '¿Te desconectas? Tienes veinticinco minutos para volver.',
    sub: '¿Te desconectas? Tienes <b>25 minutos</b> para volver.',
  },
  {
    t: 'F',
    fondo: BLANCO,
    grande: '¿Sin señal?',
    texto: '<b class="v">No pierdes nada.</b>',
    voz: 'Y si se cae la señal, no pierdes nada.',
  },
  {
    t: 'P',
    toma: 'historial',
    fondo: AZUL,
    titulo: 'Se guarda',
    texto: 'y te <b class="v">baja la comisión</b> de tus próximos viajes',
    voz: 'Lo que juntas se guarda, y te baja la comisión de tus próximos viajes.',
    sub: 'Lo que juntas se guarda y <b class="v">baja tu comisión</b>.',
  },
  {
    t: 'G',
    toma: 'historial-abajo',
    marca: ['bonos'],
    color: 'verde',
    voz: 'Y ganas bonos a los tres, a los siete y a los treinta días.',
    sub: 'Y ganas <b class="v">bonos</b> a los 3, 7 y 30 días.',
  },
  {
    t: 'F',
    fondo: AZUL,
    grande: '2 · Tu rango',
    texto: 'Más viajas,<br><b class="v">más premios en dólares</b>',
    voz: 'Segundo, tu rango.',
  },
  {
    t: 'G',
    toma: 'rangos',
    marca: ['puntos'],
    color: 'verde',
    voz: 'Cada viaje te suma puntos de rango.',
    sub: 'Cada viaje te suma <b class="v">puntos de rango</b>.',
  },
  {
    t: 'P',
    toma: 'rangos',
    fondo: VERDE_SUAVE,
    titulo: 'Bronce: ganado',
    texto: 'y la barra de <b class="v">Plata</b> ya se va llenando',
    voz: 'Llegas a Bronce y ganas tu premio. Y Plata ya se va llenando.',
    sub: 'Llegas a Bronce y <b class="v">ganas tu premio</b>.',
  },
  {
    t: 'G',
    toma: 'rangos-abajo',
    marca: ['corona'],
    color: 'verde',
    voz: 'Cada rango trae su premio en dólares.',
    sub: 'Cada rango trae su <b class="v">premio en dólares</b>.',
  },
  {
    t: 'F',
    fondo: BLANCO,
    grande: 'Hasta <span class="v">1.000 US$</span>',
    texto: 'con Corona',
    voz: 'Desde veinte, hasta mil dólares con Corona.',
  },
  {
    t: 'L',
    voz: 'Actualiza Divoox Driver, y empieza tu racha hoy.',
  },
];

const CSS = `
@font-face{font-family:P;font-weight:800;src:${fuente('poppins', '800ExtraBold/Poppins_800ExtraBold.ttf')};}
@font-face{font-family:P;font-weight:700;src:${fuente('poppins', '700Bold/Poppins_700Bold.ttf')};}
@font-face{font-family:M;src:${fuente('montserrat', '500Medium/Montserrat_500Medium.ttf')};}
*{margin:0;box-sizing:border-box}
body{width:${W}px;height:${H}px;overflow:hidden;font-family:M;color:#101010;background:transparent}
.full{position:absolute;inset:0}
.cap{position:absolute;left:0;top:0;width:${W}px;height:${ALTO_UTIL}px;overflow:hidden;background:#F4F5F6}
.cap img{position:absolute}
.marca{position:absolute;border-radius:28px}
.rojo{border:10px solid #F20D20}
.verde{border:10px solid #0D7A3A}
.sombra{box-shadow:0 0 0 9999px rgba(16,16,16,.14)}
.franja{position:absolute;left:0;bottom:0;width:${W}px;height:${FRANJA}px;background:#F4F5F6;border-top:1px solid #e3e5e8;display:flex;align-items:center;justify-content:center;padding:0 64px;text-align:center}
.franja p{font-family:P;font-weight:700;font-size:56px;line-height:1.22}
b{color:#F20D20}
.v,b.v{color:#0D7A3A}
.oscuro .v,.oscuro b.v{color:#5EDC8C}
.oscuro b{color:#FF6B76}
.tel{position:absolute;border:3px solid #2a2a2a;border-radius:46px;overflow:hidden;background:#fff;box-shadow:0 26px 60px rgba(0,0,0,.24)}
.tel img{position:absolute;left:0}
.lado{position:absolute;left:560px;right:56px;top:0;bottom:${FRANJA}px;display:flex;flex-direction:column;justify-content:center}
.lado h2{font-family:P;font-weight:800;font-size:84px;line-height:1.05}
.lado p{font-size:52px;line-height:1.28;margin-top:30px}
.frase{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:0 80px}
.frase h1{font-family:P;font-weight:800;font-size:150px;line-height:1.02}
.frase p{font-size:68px;line-height:1.25;margin-top:44px}
.oscuro{color:#fff}
.icono{width:360px;height:360px;border-radius:82px;box-shadow:0 22px 60px rgba(0,0,0,.35)}
.boton{margin-top:56px;background:#0D7A3A;color:#fff;border-radius:999px;padding:30px 70px;font-family:P;font-weight:800;font-size:54px}
.logo{position:absolute;bottom:150px;left:50%;transform:translateX(-50%);width:420px}
.logo svg{width:100%;height:auto}
`;

const ICONO = `data:image/png;base64,${b64(join(RAIZ, 'apps', 'repartidor', 'assets', 'icon.png'))}`;
const LOGO = readFileSync(
  join(RAIZ, 'identidad-divoox', 'Divoox_Vectoriales', '02_Logo_Completo_Fondo_Oscuro.svg'),
  'utf8',
);
const imagen = (toma) => `data:image/png;base64,${b64(TOMA[toma].png)}`;
const union = (toma, claves) => {
  const cajas = claves.map((c) => TOMA[toma].cajas[c]);
  const x0 = Math.min(...cajas.map((c) => c[0]));
  const y0 = Math.min(...cajas.map((c) => c[1]));
  const x1 = Math.max(...cajas.map((c) => c[0] + c[2]));
  const y1 = Math.max(...cajas.map((c) => c[1] + c[3]));
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
};

// Devuelve el cuerpo de la escena (lo que se acerca), la franja (fija) y el punto hacia donde se acerca.
function escena(e) {
  const oscuro = e.fondo === AZUL ? 'oscuro' : '';
  const franja = e.sub ? `<div class="franja"><p>${e.sub}</p></div>` : '';
  if (e.t === 'G') {
    const m = union(e.toma, e.marca);
    // Acercado para que el detalle ocupe casi todo el ancho, al medio del espacio útil. Lo de arriba de
    // `arriba` no se muestra (queda fondo claro) y la foto nunca deja hueco a los lados.
    const f = Math.max(W / ANCHO_TOMA, Math.min(2.2, (W - 80) / (m.w + 60)));
    const ancho = ANCHO_TOMA * f;
    const left = Math.max(W - ancho, Math.min(0, W / 2 - (m.x + m.w / 2) * f));
    // Sin franjas vacías: el borde de `arriba` queda pegado arriba y la foto llega hasta la franja.
    let top = ALTO_UTIL * 0.46 - (m.y + m.h / 2) * f;
    if (e.arriba) top = Math.min(top, 60 - e.arriba * f);
    top = Math.max(top, ALTO_UTIL - 1624 * f);
    const mx = m.x * f + left;
    const my = m.y * f + top;
    const recorte = e.arriba ? `clip-path:inset(${e.arriba * f}px 0 0 0);` : '';
    return {
      foco: [mx + (m.w * f) / 2, my + (m.h * f) / 2],
      cuerpo: `<div class="cap"><img style="left:${left}px;top:${top}px;width:${ancho}px;${recorte}" src="${imagen(e.toma)}"><div class="marca sombra ${e.color}" style="left:${mx - 16}px;top:${my - 16}px;width:${m.w * f + 32}px;height:${m.h * f + 32}px"></div></div>`,
      franja,
    };
  }
  if (e.t === 'P') {
    const tw = 460;
    const th = 1000;
    return {
      foco: [W / 2, ALTO_UTIL / 2],
      cuerpo: `<div class="full ${oscuro}" style="background:${e.fondo}"><div class="tel" style="left:56px;top:${(ALTO_UTIL - th) / 2}px;width:${tw}px;height:${th}px"><img style="top:0;width:${tw}px" src="${imagen(e.toma)}"></div><div class="lado"><h2>${e.titulo}</h2><p>${e.texto}</p></div></div>`,
      franja,
    };
  }
  if (e.t === 'F')
    return {
      foco: [W / 2, H / 2],
      cuerpo: `<div class="full ${oscuro}" style="background:${e.fondo}"><div class="frase"><h1>${e.grande}</h1><p>${e.texto}</p></div></div>`,
      franja: '',
    };
  return {
    foco: [W / 2, H / 2 - 120],
    cuerpo: `<div class="full oscuro" style="background:${AZUL}"><div class="frase" style="padding-bottom:200px"><img class="icono" src="${ICONO}"><h1 style="font-size:96px;margin-top:70px">Actualiza<br>Divoox Driver</h1><div class="boton">Empieza tu racha hoy</div></div><div class="logo">${LOGO}</div></div>`,
    franja: '',
  };
}

// ── La voz de Paul (ElevenLabs), guardada por su texto ──
async function hablar(texto) {
  mkdirSync(VOCES, { recursive: true });
  const huella = createHash('sha256').update(`${VOZ_ID}|${texto}`).digest('hex').slice(0, 16);
  const archivo = join(VOCES, `${huella}.mp3`);
  if (existsSync(archivo)) return archivo;
  const clave = readFileSync(CLAVE_ARCHIVO, 'utf8').trim();
  const r = await fetch(
    `https://api.elevenlabs.io/v1/text-to-speech/${VOZ_ID}?output_format=mp3_44100_128`,
    {
      method: 'POST',
      headers: { 'xi-api-key': clave, 'content-type': 'application/json', accept: 'audio/mpeg' },
      body: JSON.stringify({
        text: texto,
        model_id: 'eleven_multilingual_v2',
        voice_settings: {
          stability: 0.45,
          similarity_boost: 0.8,
          style: 0.25,
          use_speaker_boost: true,
        },
      }),
    },
  );
  if (!r.ok) throw new Error(`ElevenLabs respondió ${r.status}: ${(await r.text()).slice(0, 200)}`);
  writeFileSync(archivo, Buffer.from(await r.arrayBuffer()));
  return archivo;
}

const navegador = await chromium.launch();
const pagina = await navegador.newPage({
  viewport: { width: W, height: H },
  deviceScaleFactor: 2,
});
const pintar = async (html, ruta, transparente = false) => {
  await pagina.setContent(`<html><head><style>${CSS}</style></head><body>${html}</body></html>`);
  await pagina.evaluate(() => document.fonts.ready);
  await pagina.evaluate(() => Promise.all([...document.images].map((i) => i.decode())));
  await pagina.screenshot({ path: ruta, omitBackground: transparente });
};

if (SOLO_CUADROS) {
  // Un cuadro de cada tipo de escena, tal como sale (la escena y su franja juntas), para revisar.
  rmSync(MUESTRAS, { recursive: true, force: true });
  mkdirSync(MUESTRAS, { recursive: true });
  const muestra = [
    ['1-celular-grande', 0],
    ['1b-celular-grande-aviso', 5],
    ['1c-celular-grande-corona', 12],
    ['2-celular-pequeno-con-texto', 3],
    ['3-frase-sola-azul', 1],
    ['4-frase-sola-verde', 4],
    ['5-frase-sola-blanco', 6],
    ['6-cierre', ESCENAS.length - 1],
  ];
  for (const [nombre, i] of muestra) {
    const { cuerpo, franja } = escena(ESCENAS[i]);
    const grande = join(MUESTRAS, `${nombre}-2x.png`);
    const png = join(MUESTRAS, `${nombre}.png`);
    await pintar(cuerpo + franja, grande);
    sh('ffmpeg', ['-loglevel', 'error', '-y', '-i', grande, '-vf', `scale=${W}:${H}`, png]);
    rmSync(grande);
    console.log(`cuadro: ${png}`);
  }
  await navegador.close();
  process.exit(0);
}

if (!existsSync(MUSICA)) throw new Error(`falta la música: ${MUSICA}`);
rmSync(TRABAJO, { recursive: true, force: true });
mkdirSync(TRABAJO, { recursive: true });
const piezas = [];
try {
  for (const [i, e] of ESCENAS.entries()) {
    const voz = await hablar(e.voz);
    const d = duracion(voz) + (e.t === 'L' ? 1.6 : 0.35);
    const { foco, cuerpo, franja } = escena(e);
    const fondo = join(TRABAJO, `c${i}.png`);
    const capa = join(TRABAJO, `s${i}.png`);
    await pintar(cuerpo, fondo);
    await pintar(franja, capa, true);
    const n = Math.round(d * FPS);
    const zmax = e.t === 'G' ? 1.16 : e.t === 'P' ? 1.06 : 1.08;
    const [cx, cy] = foco;
    const zx = `max(0,min(iw-iw/zoom,${cx * 2}-iw/zoom/2))`;
    const zy = `max(0,min(ih-ih/zoom,${cy * 2}-ih/zoom/2))`;
    const mp4 = join(TRABAJO, `e${i}.mp4`);
    sh('ffmpeg', [
      '-v',
      'error',
      '-y',
      '-loop',
      '1',
      '-framerate',
      String(FPS),
      '-t',
      String(d),
      '-i',
      fondo,
      '-loop',
      '1',
      '-framerate',
      String(FPS),
      '-t',
      String(d),
      '-i',
      capa,
      '-i',
      voz,
      '-filter_complex',
      `[0:v]zoompan=z='1+${(zmax - 1).toFixed(3)}*(1-cos(PI*min(on/${n},1)))/2':x='${zx}':y='${zy}':d=1:s=${W}x${H}:fps=${FPS}[c];` +
        `[1:v]scale=${W}:${H},format=rgba[s];[c][s]overlay=0:0,format=yuv420p,setsar=1[v];` +
        `[2:a]aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo,adelay=120|120,apad=whole_dur=${d}[a]`,
      '-map',
      '[v]',
      '-map',
      '[a]',
      '-t',
      String(d),
      '-c:v',
      'libx264',
      '-preset',
      'medium',
      '-crf',
      '20',
      '-c:a',
      'aac',
      '-b:a',
      '160k',
      mp4,
    ]);
    piezas.push([mp4, d]);
    console.log(`escena ${i} (${e.t}): ${d.toFixed(1)} s`);
  }
} finally {
  await navegador.close();
}

const total = piezas.reduce((s, [, d]) => s + d, 0);
console.log(`duración: ${total.toFixed(1)} s`);
if (total < 40 || total > 56) throw new Error(`el video dura ${total.toFixed(1)} s (40 a 55)`);
const lista = join(TRABAJO, 'lista.txt');
writeFileSync(lista, piezas.map(([p]) => `file '${p}'`).join('\n'));
const unido = join(TRABAJO, 'unido.mp4');
sh('ffmpeg', ['-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', lista, '-c', 'copy', unido]);

// Voz a -16 LUFS; música a -28 LUFS por debajo, que se agacha un poco cuando habla la voz.
const musica = join(TRABAJO, 'musica.wav');
sh('ffmpeg', [
  '-v',
  'error',
  '-y',
  '-stream_loop',
  '-1',
  '-i',
  MUSICA,
  '-t',
  total.toFixed(3),
  '-af',
  `loudnorm=I=-28:TP=-6:LRA=7,afade=t=in:d=0.8,afade=t=out:st=${(total - 2).toFixed(2)}:d=2`,
  '-ar',
  '44100',
  '-ac',
  '2',
  musica,
]);
const armar = (crf) =>
  sh('ffmpeg', [
    '-v',
    'error',
    '-y',
    '-i',
    unido,
    '-i',
    musica,
    '-filter_complex',
    '[0:a]loudnorm=I=-16:TP=-1.5:LRA=9,aresample=44100,asplit=2[vz][det];[1:a]aresample=44100[m];' +
      '[m][det]sidechaincompress=threshold=0.05:ratio=2.5:attack=30:release=500[md];' +
      '[vz][md]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.89[a]',
    // Una sola versión: la de Docs (720×1280), que también sirve para WhatsApp y las redes.
    '-vf',
    'scale=720:1280:flags=lanczos',
    '-map',
    '0:v',
    '-map',
    '[a]',
    '-c:v',
    'libx264',
    '-preset',
    'slow',
    '-crf',
    String(crf),
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-b:a',
    '160k',
    '-ar',
    '44100',
    '-movflags',
    '+faststart',
    SALIDA,
  ]);
armar(24);
if (statSync(SALIDA).size > 11.5 * 1024 * 1024) armar(28);
const mb = statSync(SALIDA).size / 1024 / 1024;
if (mb > 12) throw new Error(`el video pesa ${mb.toFixed(1)} MB (máximo 12)`);
// Sin voz audible no se entrega (Richard: «¿por qué sigue mudo?»): el promedio tiene que pasar de -30 dB.
const medida =
  spawnSync('ffmpeg', ['-hide_banner', '-i', SALIDA, '-af', 'volumedetect', '-f', 'null', '-'], {
    encoding: 'utf8',
  }).stderr ?? '';
const promedio = Number(/mean_volume: (-?[\d.]+) dB/.exec(medida)?.[1] ?? '-99');
if (!(promedio > -30)) throw new Error(`el sonido está muy bajo o no hay voz (${promedio} dB)`);
console.log(
  `video: ${SALIDA} · ${total.toFixed(1)} s · ${mb.toFixed(1)} MB · volumen medio ${promedio} dB`,
);
