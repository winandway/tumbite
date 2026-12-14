// C-RACHA-DIVOOX (14 dic 2026, orden de Richard por Gerencia): el video de la Racha Divoox y los
// premios de rango, para conductores, en español. Vertical de 720×1280 (el formato de los videos de
// Docs, que también sirve para WhatsApp y las redes), H.264 con arranque rápido y pista de sonido
// AAC (muda: cada red le pone su música). Una sola versión, de menos de 12 MB.
//
// Sale de las pantallas REALES de Divoox Driver que toma `capturas-racha.mjs` (recortes de cada
// pieza, sin la pantalla de una cuenta sin activar) y de la regla real: la racha de fábrica
// (`RACHA_FABRICA`) y la escalera de rangos (`HITOS_PUNTOS`). Si cambia una regla, se corre de nuevo.
//
// Uso: node scripts/recorrido/video-racha.mjs
//   → ~/Documents/Entregas/Divoox/racha-divoox/video-racha-y-rangos-divoox.mp4
//   → apps/panel/public/docs/video-streak-and-rank-rewards-es.webp (la portada de Docs)
/* eslint-disable security/detect-non-literal-fs-filename, security/detect-object-injection -- guion local: rutas fijas del repositorio y de Entregas, escenas por su índice */
/* global document -- los evaluate() corren dentro del navegador */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, statSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { HITOS_PUNTOS } from '../../packages/compartido/src/niveles.ts';
import { RACHA_FABRICA } from '../../packages/compartido/src/racha.ts';

const RAIZ = join(import.meta.dirname, '..', '..');
const CAPTURAS = join(RAIZ, 'docs', 'capturas', 'funciones');
const ENTREGAS = join(homedir(), 'Documents', 'Entregas', 'Divoox', 'racha-divoox');
const SALIDA = join(ENTREGAS, 'video-racha-y-rangos-divoox.mp4');
const PORTADA = join(
  RAIZ,
  'apps',
  'panel',
  'public',
  'docs',
  'video-streak-and-rank-rewards-es.webp',
);
const TRABAJO = join(tmpdir(), `video-racha-${process.pid}`);
const FUNDIDO = 0.5;

const base64 = (ruta) => readFileSync(ruta).toString('base64');
const fuente = (paquete, archivo) =>
  `data:font/ttf;base64,${base64(join(RAIZ, 'node_modules', '@expo-google-fonts', paquete, archivo))}`;
const png = (nombre) => `data:image/png;base64,${base64(join(CAPTURAS, `racha-${nombre}-es.png`))}`;
const svg = (nombre) =>
  `data:image/svg+xml;base64,${base64(join(RAIZ, 'identidad-divoox', 'Divoox_Vectoriales', nombre))}`;

const LOGO = svg('02_Logo_Completo_Fondo_Oscuro.svg');
const miles = (n) => n.toLocaleString('es-VE');
const coma = (n) => String(n).replace('.', ',');
const R = RACHA_FABRICA;

const CSS = `
@font-face { font-family: P; font-weight: 800; src: url(${fuente('poppins', '800ExtraBold/Poppins_800ExtraBold.ttf')}); }
@font-face { font-family: P; font-weight: 700; src: url(${fuente('poppins', '700Bold/Poppins_700Bold.ttf')}); }
@font-face { font-family: M; font-weight: 600; src: url(${fuente('montserrat', '600SemiBold/Montserrat_600SemiBold.ttf')}); }
* { box-sizing: border-box; margin: 0; }
body { width: 720px; height: 1280px; overflow: hidden; background: #101010; color: #fff;
  font-family: P; display: flex; flex-direction: column; align-items: center; justify-content: center;
  padding: 120px 0 90px; }
.marca { position: absolute; top: 64px; height: 44px; }
.logo { height: 44px; }
.titulo { margin: 0 48px; font-weight: 800; font-size: 56px; line-height: 1.08; text-align: center; }
.sub { margin: 22px 56px 0; font-family: M; font-weight: 600; font-size: 29px; line-height: 1.3; color: #D4D6DA; text-align: center; }
.rojo { color: #F20D20; }
.foto { margin-top: 44px; width: 600px; border-radius: 28px; overflow: hidden; background: #fff; border: 1px solid #2a2a2a; }
.foto img { display: block; width: 100%; }
.grande { width: 660px; margin-top: 70px; }
.alto { height: 640px; } .alto img { object-fit: cover; object-position: top; height: 100%; }
.cortina { background: #F20D20; justify-content: center; }
.cortina .num { font-size: 230px; font-weight: 800; line-height: 1; }
.cortina .titulo { margin-top: 10px; font-size: 74px; }
.cortina .sub { color: #fff; font-size: 36px; margin-top: 28px; }
.rejilla { margin-top: 56px; display: grid; grid-template-columns: 1fr 1fr; gap: 20px; width: 624px; }
.ficha { border: 1px solid #3a3a3a; border-radius: 24px; padding: 26px 22px; text-align: center; }
.ficha b { display: block; font-size: 76px; font-weight: 800; color: #F20D20; line-height: 1; }
.ficha span { display: block; margin-top: 10px; font-family: M; font-weight: 600; font-size: 26px; color: #D4D6DA; }
.lista { margin-top: 44px; width: 624px; }
.fila { display: flex; justify-content: space-between; align-items: baseline; padding: 15px 6px; border-bottom: 1px solid #2f2f2f; }
.fila .n { font-size: 36px; font-weight: 700; }
.fila .p { font-family: M; font-weight: 600; font-size: 22px; color: #A9ACB2; margin-left: 12px; }
.fila .u { font-size: 38px; font-weight: 800; color: #F20D20; }
.cierre { justify-content: center; }
.cierre .logo { margin: 0 0 70px; height: 78px; }
.boton { margin-top: 48px; background: #F20D20; border-radius: 999px; padding: 26px 56px; font-size: 44px; font-weight: 800; }
`;

const conLogo = (cuerpo) => `<img class="marca" src="${LOGO}">${cuerpo}`;

/** Las escenas, en orden: [segundos, clase del cuerpo, html]. */
const ESCENAS = [
  [
    4.6,
    'cierre',
    `<img class="logo" src="${LOGO}"><p class="titulo">Divoox Driver te premia <span class="rojo">dos veces</span></p>
     <p class="sub">Por las horas que te conectas y por cada viaje que haces.</p>`,
  ],
  [
    3.8,
    'cortina',
    `<p class="num">1</p><p class="titulo">Tu racha</p><p class="sub">Mientras más te conectas, menos comisión pagas.</p>`,
  ],
  [
    7,
    '',
    conLogo(`<p class="titulo">Cada hora conectado: <span class="rojo">${R.centavosHora} centavo</span> de descuento</p>
     <p class="sub">En la comisión de Divoox de tus próximos viajes. Se cuenta por minutos, dentro de tu ciudad.</p>
     <div class="foto"><img src="${png('tarjeta')}"></div>`),
  ],
  [
    6.6,
    '',
    conLogo(`<p class="titulo"><span class="rojo">${R.horasDia} horas</span> y el día cuenta</p>
     <p class="sub">Los días seguidos suben tu multiplicador.</p>
     <div class="rejilla">${R.multiplicadores
       .map((m, i, t) => {
         const hasta = t[i + 1] ? t[i + 1].desde - 1 : null;
         const dias =
           hasta === null
             ? `desde el día ${m.desde}`
             : hasta === m.desde
               ? `día ${m.desde}`
               : `días ${m.desde}${hasta === m.desde + 1 ? ' y ' : ' a '}${hasta}`;
         return `<div class="ficha"><b>×${coma(m.milesimas / 1000)}</b><span>${dias}</span></div>`;
       })
       .join('')}</div>
     <p class="sub">Bonos de ${R.bonos
       .map((x) => x.centavos)
       .join(', ')
       .replace(/, (?=[^,]*$)/, ' y ')} centavos a los ${R.bonos
       .map((x) => x.dias)
       .join(', ')
       .replace(/, (?=[^,]*$)/, ' y ')} días.</p>`),
  ],
  [
    6.6,
    '',
    conLogo(`<p class="titulo">¿Te desconectas? Tienes <span class="rojo">${R.minutosGracia} minutos</span> para volver</p>
     <p class="sub">A los ${R.minutosAviso} minutos te avisamos. Si se cae la señal, no pierdes nada.</p>
     <div class="foto grande"><img src="${png('cuenta-regresiva')}"></div>`),
  ],
  [
    6.4,
    '',
    conLogo(`<p class="titulo">Paga hasta el <span class="rojo">${R.canjePct} %</span> de la comisión de cada viaje</p>
     <p class="sub">Se usa solo. No es efectivo ni se retira, y vence a los ${R.venceDias} días.</p>
     <div class="foto alto"><img src="${png('historial')}"></div>`),
  ],
  [
    3.8,
    'cortina',
    `<p class="num">2</p><p class="titulo">Tu rango</p><p class="sub">Mientras más viajas, más premios en dólares.</p>`,
  ],
  [
    7,
    '',
    conLogo(`<p class="titulo">Cada viaje suma <span class="rojo">puntos de rango</span></p>
     <p class="sub">Un punto por cada 0,10 US$ que gana Divoox en tu viaje.</p>
     <div class="foto alto"><img src="${png('rangos')}"></div>`),
  ],
  [
    7.4,
    '',
    conLogo(`<p class="titulo">De Bronce a Corona</p>
     <div class="lista">${HITOS_PUNTOS.map(
       (h) =>
         `<div class="fila"><span><span class="n">${h.es}</span><span class="p">${miles(h.puntos)} puntos</span></span><span class="u">${miles(h.premioCentavos / 100)} US$</span></div>`,
     ).join('')}</div>
     <p class="sub">Cada premio llega a tu billetera.</p>`),
  ],
  [
    6,
    'cierre',
    `<img class="logo" src="${LOGO}"><p class="titulo">Tu racha baja tu comisión. Tu rango te da premios.</p>
     <p class="boton">Actualiza Divoox Driver</p>`,
  ],
];

mkdirSync(TRABAJO, { recursive: true });
mkdirSync(ENTREGAS, { recursive: true });
const navegador = await chromium.launch();
const pagina = await navegador.newPage({
  viewport: { width: 720, height: 1280 },
  deviceScaleFactor: 1.5,
});
const imagenes = [];
for (const [i, [, clase, html]] of ESCENAS.entries()) {
  await pagina.setContent(
    `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body class="${clase}">${html}</body></html>`,
  );
  await pagina.evaluate(() => document.fonts.ready);
  // Nada se sale de la pantalla: si el texto crece, el guion se niega.
  const sale = await pagina.evaluate(
    () => document.body.scrollHeight > 1280 || document.body.scrollWidth > 720,
  );
  if (sale) throw new Error(`La escena ${i + 1} se sale de la pantalla.`);
  const ruta = join(TRABAJO, `escena-${String(i + 1).padStart(2, '0')}.png`);
  await pagina.screenshot({ path: ruta });
  imagenes.push(ruta);
}
await navegador.close();

// Cada escena con un acercamiento suave (del 100 % al 104 %) y fundidos de medio segundo.
const entradas = ESCENAS.flatMap(([seg], i) => [
  '-loop',
  '1',
  '-framerate',
  '30',
  '-t',
  String(seg),
  '-i',
  imagenes[i],
]);
const filtros = ESCENAS.map(
  ([seg], i) =>
    `[${i}:v]scale=1440:2560,zoompan=z='1+0.04*on/${Math.round(seg * 30)}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=720x1280:fps=30,setsar=1[e${i}]`,
);
let previo = 'e0';
let fin = ESCENAS[0][0];
for (let i = 1; i < ESCENAS.length; i++) {
  const salida = i === ESCENAS.length - 1 ? 'v' : `x${i}`;
  filtros.push(
    `[${previo}][e${i}]xfade=transition=fade:duration=${FUNDIDO}:offset=${(fin - FUNDIDO).toFixed(2)}[${salida}]`,
  );
  fin = fin - FUNDIDO + ESCENAS[i][0];
  previo = salida;
}
execFileSync(
  'ffmpeg',
  [
    '-y',
    '-loglevel',
    'error',
    ...entradas,
    '-f',
    'lavfi',
    '-t',
    fin.toFixed(2),
    '-i',
    'anullsrc=channel_layout=stereo:sample_rate=44100',
    '-filter_complex',
    filtros.join(';'),
    '-map',
    '[v]',
    '-map',
    `${ESCENAS.length}:a`,
    '-c:v',
    'libx264',
    '-profile:v',
    'high',
    '-preset',
    'slow',
    '-crf',
    '21',
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-b:a',
    '96k',
    '-shortest',
    '-movflags',
    '+faststart',
    SALIDA,
  ],
  { stdio: 'inherit' },
);

// La portada de Docs: la primera escena, liviana.
execFileSync('cwebp', ['-quiet', '-q', '70', '-resize', '540', '960', imagenes[0], '-o', PORTADA]);
const mb = statSync(SALIDA).size / 1024 / 1024;
console.log(`video: ${SALIDA} · ${fin.toFixed(1)} s · ${mb.toFixed(1)} MB`);
if (mb >= 12) throw new Error('El video pasa de 12 MB: Docs no lo acepta.');
