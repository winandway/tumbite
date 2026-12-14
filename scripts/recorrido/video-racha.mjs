// C-RACHA-DIVOOX (14 dic 2026, orden de Richard por Gerencia): el video de la Racha Divoox y los
// premios de rango, para conductores, en español. Segunda versión, después de que Richard rechazó la
// primera («otra vez el video mudo… mucho negro… muy pocas capturas… arranca de una vez»):
//   · voz en off de principio a fin (la voz neural de la Mac, «Paulina (Enhanced)», sin costo), música
//     suave por debajo (la pista de chachachá de las cortinas libres de Richard) y subtítulos grandes;
//   · arranca en el primer cuadro con la pantalla real de la racha y la pregunta del gancho;
//   · casi todo son las capturas REALES de Divoox Driver a pantalla completa, con zoom suave y un
//     círculo verde sobre lo que nombra la voz;
//   · fondo claro, verde para lo que se gana y el rojo de Divoox solo de acento; cortinillas claras de
//     un segundo; cierre con el ícono de Driver.
// Vertical de 720×1280, H.264 + AAC con arranque rápido, una sola versión de menos de 12 MB.
//
// Las pantallas y la caja de cada cosa salen de `capturas-racha.mjs` en modo solo video:
//   PUERTO_RACHA=8843 SOLO_VIDEO=1 node scripts/recorrido/capturas-racha.mjs   (→ .recorrido/video-racha)
// Uso: node scripts/recorrido/video-racha.mjs
//   → ~/Documents/Entregas/Divoox/racha-divoox/video-racha-y-rangos-divoox.mp4
//   → apps/panel/public/docs/video-streak-and-rank-rewards-es.webp (la portada de Docs)
//   Los cuadros quedan en .recorrido/video-racha-trabajo/cuadros para revisarlos uno por uno.
// Música: MUSICA_RACHA=<archivo> o ~/Divoox-privado/musica/cha-cha-cha-1950s-flute-violins-playful.mp3.
/* eslint-disable security/detect-non-literal-fs-filename, security/detect-object-injection -- guion local: rutas fijas del repositorio y de Entregas, escenas por su índice */
/* global document, window -- los evaluate() corren dentro del navegador */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { chromium } from 'playwright';

const RAIZ = join(import.meta.dirname, '..', '..');
const TOMAS = join(RAIZ, '.recorrido', 'video-racha');
const TRABAJO = join(RAIZ, '.recorrido', 'video-racha-trabajo');
const CUADROS = join(TRABAJO, 'cuadros');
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
const MUSICA =
  process.env.MUSICA_RACHA ??
  join(homedir(), 'Divoox-privado', 'musica', 'cha-cha-cha-1950s-flute-violins-playful.mp3');
const VOZ = 'Paulina (Enhanced)';
const RITMO = '188';
const FPS = 30;
const NOMBRES = ['tarjeta', 'regresiva', 'historial', 'historial-abajo', 'rangos', 'rangos-abajo'];

rmSync(TRABAJO, { recursive: true, force: true });
mkdirSync(CUADROS, { recursive: true });
mkdirSync(ENTREGAS, { recursive: true });

const sh = (cmd, args) => execFileSync(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] }).toString();
const duracion = (f) =>
  Number(sh('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]));
const base64 = (ruta) => readFileSync(ruta).toString('base64');
const fuente = (paquete, archivo) =>
  `data:font/ttf;base64,${base64(join(RAIZ, 'node_modules', '@expo-google-fonts', paquete, archivo))}`;

for (const n of NOMBRES)
  if (!existsSync(join(TOMAS, `${n}.png`)))
    throw new Error(`falta la toma ${n}: corre capturas-racha.mjs con SOLO_VIDEO=1`);
if (!existsSync(MUSICA)) throw new Error(`falta la música: ${MUSICA}`);

const TOMA = Object.fromEntries(
  NOMBRES.map((n) => [
    n,
    {
      src: `data:image/png;base64,${base64(join(TOMAS, `${n}.png`))}`,
      cajas: JSON.parse(readFileSync(join(TOMAS, `${n}.json`), 'utf8')),
      medida: [750, 1624],
    },
  ]),
);

// ── El guion ──
// voz: lo que se lee (Divoox se escribe «Dívox» para que la voz lo diga bien); sub: el subtítulo
// (*así* va en verde). foco: las cajas que el encuadre muestra; marcas: el círculo y en qué parte de la
// frase aparece; arriba: el borde de arriba que el encuadre no pasa (deja fuera lo que no es de la
// racha). Las cifras son las de la regla de fábrica (RACHA_FABRICA) y la escalera (HITOS_PUNTOS).
const ESCENAS = [
  {
    toma: 'tarjeta',
    seccion: 1,
    voz: '¿Sabías que conectarte en Dívox te baja la comisión?',
    sub: '¿Sabías que conectarte en Divoox *te baja la comisión*?',
    foco: ['dias', 'mult', 'semana'],
    marcas: [
      ['dias', 0],
      ['mult', 0.55],
    ],
    arriba: 470,
  },
  {
    cortina: 1,
    voz: 'Primero: tu racha.',
    titulo: 'Tu racha',
    lema: ['Más te conectas, ', 'menos comisión'],
  },
  {
    toma: 'tarjeta',
    seccion: 1,
    voz: 'Cada hora conectado te da un centavo de descuento.',
    sub: 'Cada hora conectado: *1 centavo de descuento*',
    foco: ['hoy'],
    marcas: [['hoy', 0.15]],
    arriba: 470,
  },
  {
    toma: 'tarjeta',
    seccion: 1,
    voz: 'Con cuatro horas conectado, el día cuenta para tu racha.',
    sub: 'Con *4 horas* conectado, el día cuenta para tu racha',
    foco: ['horas', 'barra'],
    marcas: [['barra', 0.1]],
    arriba: 470,
  },
  {
    toma: 'tarjeta',
    seccion: 1,
    voz: 'Y mientras más días seguidos, más sube tu multiplicador: hasta el doble, desde el día siete.',
    sub: 'Más días seguidos, más sube tu multiplicador: *hasta ×2 desde el día 7*',
    foco: ['semana', 'mult'],
    marcas: [
      ['semana', 0],
      ['mult', 0.5],
    ],
    arriba: 470,
  },
  {
    toma: 'regresiva',
    seccion: 1,
    voz: 'Si te desconectas, tienes veinticinco minutos para volver. Y si se cae la señal, no pierdes nada.',
    sub: 'Si te desconectas, tienes *25 minutos* para volver. Si se cae la señal, *no pierdes nada*',
    foco: ['aviso'],
    marcas: [['aviso', 0.1]],
    arriba: 740,
  },
  {
    toma: 'historial',
    seccion: 1,
    voz: 'Lo que juntas se guarda, y te baja la comisión de tus próximos viajes.',
    sub: 'Lo que juntas se guarda y *baja la comisión* de tus próximos viajes',
    foco: ['saldo', 'mejor'],
    marcas: [['saldo', 0.2]],
  },
  {
    toma: 'historial-abajo',
    seccion: 1,
    voz: 'Además, ganas bonos a los tres, a los siete y a los treinta días.',
    sub: 'Además, *bonos* a los 3, a los 7 y a los 30 días',
    foco: ['bonos'],
    marcas: [['bonos', 0.15]],
  },
  {
    cortina: 2,
    voz: 'Segundo: tu rango.',
    titulo: 'Tu rango',
    lema: ['Más viajas, ', 'más premios en dólares'],
  },
  {
    toma: 'rangos',
    seccion: 2,
    voz: 'Cada viaje te suma puntos de rango.',
    sub: 'Cada viaje te suma *puntos de rango*',
    foco: ['puntos'],
    marcas: [['puntos', 0.2]],
  },
  {
    toma: 'rangos',
    seccion: 2,
    voz: 'Llegas a Bronce y ganas tu premio. Y la barra de Plata ya se va llenando.',
    sub: 'Llegas a Bronce y *ganas tu premio*. La barra de Plata ya se va llenando',
    foco: ['bronce', 'plata', 'oro'],
    marcas: [
      ['bronce', 0],
      ['plata', 0.55],
    ],
  },
  {
    toma: 'rangos-abajo',
    seccion: 2,
    voz: 'Cada rango trae su premio en dólares: desde veinte, hasta mil dólares con Corona.',
    sub: 'Cada rango trae su premio: *de 20 hasta 1.000 dólares* con Corona',
    foco: ['leyenda', 'corona'],
    marcas: [['corona', 0.45]],
  },
  { cierre: true, voz: 'Actualiza Dívox Driver, y empieza tu racha hoy.' },
];

// Un subtítulo largo va en dos tramos, cortado en su primer punto o dos puntos.
const partir = (texto) => {
  if (texto.length <= 56) return [texto];
  const m = /^(.+?[.:])\s+(.+)$/.exec(texto);
  return m ? [m[1], m[2]] : [texto];
};
for (const e of ESCENAS) if (e.sub) e.trozos = partir(e.sub);

// ── La voz: un bloque por escena, con su duración real ──
let reloj = 0;
const ENTRADA = 0.12; // la voz entra un poco después del corte
for (const [i, e] of ESCENAS.entries()) {
  const aiff = join(TRABAJO, `voz-${i}.aiff`);
  const wav = join(TRABAJO, `voz-${i}.wav`);
  sh('say', ['-v', VOZ, '-r', RITMO, '-o', aiff, e.voz]);
  sh('ffmpeg', ['-loglevel', 'error', '-y', '-i', aiff, '-ar', '48000', '-ac', '1', wav]);
  e.wav = wav;
  e.dur = duracion(wav);
  e.inicio = reloj;
  e.vozEn = i === 0 ? 0.02 : reloj + ENTRADA;
  const cola = e.cortina ? 0.15 : e.cierre ? 1.6 : 0.3;
  e.fin = e.vozEn + e.dur + cola;
  reloj = e.fin;
}
const TOTAL = ESCENAS.at(-1).fin;
console.log(`duración: ${TOTAL.toFixed(1)} s`);
if (TOTAL < 40 || TOTAL > 56) throw new Error(`el video dura ${TOTAL.toFixed(1)} s (40 a 55)`);
writeFileSync(
  join(TRABAJO, 'tiempos.json'),
  JSON.stringify(
    ESCENAS.map((e) => ({ voz: e.voz, inicio: e.inicio, vozEn: e.vozEn, fin: e.fin })),
    null,
    1,
  ),
);

// ── El sonido: voz a -15 LUFS; la música muy por debajo, y se agacha cuando habla la voz ──
const pistaVoz = join(TRABAJO, 'voz.wav');
sh('ffmpeg', [
  '-loglevel',
  'error',
  '-y',
  ...ESCENAS.flatMap((e) => ['-i', e.wav]),
  '-filter_complex',
  `${ESCENAS.map((e, i) => `[${i}]adelay=${Math.round(e.vozEn * 1000)}:all=1[v${i}]`).join(';')};${ESCENAS.map((_, i) => `[v${i}]`).join('')}amix=inputs=${ESCENAS.length}:normalize=0,apad,atrim=0:${TOTAL.toFixed(3)},acompressor=threshold=0.1:ratio=3:attack=5:release=80,loudnorm=I=-15:TP=-1.5:LRA=7[s]`,
  '-map',
  '[s]',
  '-ar',
  '48000',
  pistaVoz,
]);
const pistaMusica = join(TRABAJO, 'musica.wav');
sh('ffmpeg', [
  '-loglevel',
  'error',
  '-y',
  '-stream_loop',
  '-1',
  '-i',
  MUSICA,
  '-t',
  TOTAL.toFixed(3),
  '-af',
  `loudnorm=I=-20:TP=-2,afade=t=in:d=0.4,afade=t=out:st=${(TOTAL - 1.4).toFixed(3)}:d=1.4`,
  '-ar',
  '48000',
  '-ac',
  '2',
  pistaMusica,
]);
const pistaFinal = join(TRABAJO, 'sonido.m4a');
sh('ffmpeg', [
  '-loglevel',
  'error',
  '-y',
  '-i',
  pistaVoz,
  '-i',
  pistaMusica,
  '-filter_complex',
  // La música suave por debajo y, mientras habla la voz, más abajo; todo a -14 LUFS (lo de las redes).
  '[0]asplit=2[voz][llave];[1]volume=0.3[m];[m][llave]sidechaincompress=threshold=0.03:ratio=4:attack=30:release=400[mb];[voz]pan=stereo|c0=c0|c1=c0[vs];[vs][mb]amix=inputs=2:normalize=0,loudnorm=I=-14:TP=-1.5:LRA=9[s]',
  '-map',
  '[s]',
  '-ar',
  '48000',
  '-c:a',
  'aac',
  '-b:a',
  '128k',
  pistaFinal,
]);

// ── La imagen: una página que pinta el cuadro del segundo que se le pida ──
const ICONO = `data:image/png;base64,${base64(join(RAIZ, 'apps', 'repartidor', 'assets', 'icon.png'))}`;
const LOGO = `data:image/svg+xml;base64,${base64(join(RAIZ, 'identidad-divoox', 'Divoox_Vectoriales', '01_Logo_Completo_Fondo_Claro.svg'))}`;
const VERDE = '#0D7A3A';
const ROJO = '#F20D20';
const CSS = `
@font-face { font-family: P; font-weight: 800; src: url(${fuente('poppins', '800ExtraBold/Poppins_800ExtraBold.ttf')}); }
@font-face { font-family: P; font-weight: 700; src: url(${fuente('poppins', '700Bold/Poppins_700Bold.ttf')}); }
@font-face { font-family: M; font-weight: 600; src: url(${fuente('montserrat', '600SemiBold/Montserrat_600SemiBold.ttf')}); }
* { box-sizing: border-box; margin: 0; }
body { width: 720px; height: 1280px; overflow: hidden; background: #F4F6F5; font-family: P; color: #101010; }
.capa { position: absolute; inset: 0; overflow: hidden; background: #F4F6F5; }
.capa img.toma { position: absolute; left: 0; top: 0; transform-origin: 0 0; }
.capa svg { position: absolute; inset: 0; }
.seccion { position: absolute; top: 46px; left: 50%; transform: translateX(-50%); background: #fff;
  border-radius: 999px; padding: 12px 28px; font-size: 28px; font-weight: 800; white-space: nowrap;
  box-shadow: 0 6px 24px rgba(0,0,0,.16); display: flex; align-items: center; gap: 14px; }
.seccion b { background: ${VERDE}; color: #fff; width: 42px; height: 42px; border-radius: 50%;
  display: inline-flex; align-items: center; justify-content: center; font-size: 26px; }
.velo { position: absolute; left: 0; right: 0; top: 800px; bottom: 0;
  background: linear-gradient(to bottom, rgba(244,246,245,0), rgba(244,246,245,.97) 90px, #F4F6F5 150px); }
.sub { position: absolute; left: 36px; right: 36px; top: 905px; text-align: center; }
.sub span { display: inline; background: #fff; box-decoration-break: clone; -webkit-box-decoration-break: clone;
  padding: 6px 16px; border-radius: 14px; font-size: 48px; line-height: 1.42; font-weight: 800;
  box-shadow: 0 6px 22px rgba(0,0,0,.18); }
.sub i { font-style: normal; color: ${VERDE}; }
.cortina { background: #fff; display: flex; flex-direction: column; align-items: center; justify-content: center; }
.cortina .num { width: 220px; height: 220px; border-radius: 50%; background: ${VERDE}; color: #fff;
  display: flex; align-items: center; justify-content: center; font-size: 140px; font-weight: 800; }
.cortina h1 { margin-top: 34px; font-size: 104px; font-weight: 800; line-height: 1; }
.cortina p { margin: 30px 60px 0; font-family: M; font-weight: 600; font-size: 40px; text-align: center; line-height: 1.3; }
.cortina p i { font-style: normal; color: ${VERDE}; font-family: P; font-weight: 800; }
.cortina .raya { margin-top: 36px; width: 120px; height: 10px; border-radius: 5px; background: ${ROJO}; }
.cierre { background: #fff; display: flex; flex-direction: column; align-items: center; justify-content: center; }
.cierre .icono { width: 280px; height: 280px; border-radius: 64px; box-shadow: 0 18px 50px rgba(31,77,105,.28); }
.cierre h1 { margin: 56px 50px 0; font-size: 76px; font-weight: 800; line-height: 1.05; text-align: center; }
.cierre .boton { margin-top: 44px; background: ${VERDE}; color: #fff; border-radius: 999px; padding: 24px 56px;
  font-size: 40px; font-weight: 800; }
.cierre .logo { position: absolute; bottom: 120px; height: 58px; }
`;

const navegador = await chromium.launch();
try {
  const p = await navegador.newPage({
    viewport: { width: 720, height: 1280 },
    deviceScaleFactor: 1,
  });
  await p.setContent(
    `<!doctype html><html><head><meta charset="utf-8"><style>${CSS}</style></head><body></body></html>`,
  );
  await p.evaluate(
    ({ escenas, tomas, icono, logo, verde }) => {
      const ANCHO = 720;
      const ALTO = 1280;
      const RAZON = ANCHO / ALTO;
      const suave = (x) => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
      const mezcla = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
      // El encuadre: lo importante, lo más grande que quepa entre el rótulo de arriba (130 px) y los
      // subtítulos (860 px), con su centro a 500 px; la foto llena siempre el ancho. Lo que queda fuera
      // de la foto (arriba del borde que no se muestra, o debajo de ella) es fondo claro.
      const MEDIO = 500 / ALTO;
      const encuadre = (toma, e, holgura) => {
        const [W] = toma.medida;
        const cajas = e.foco.map((c) => toma.cajas[c]);
        const x0 = Math.min(...cajas.map((c) => c[0]));
        const y0 = Math.min(...cajas.map((c) => c[1]));
        const x1 = Math.max(...cajas.map((c) => c[0] + c[2]));
        const y1 = Math.max(...cajas.map((c) => c[1] + c[3]));
        const k = Math.max(
          ANCHO / W,
          Math.min((ANCHO - 60) / (x1 - x0 + holgura), 700 / (y1 - y0 + holgura), 1.55),
        );
        const w = ANCHO / k;
        const h = w / RAZON;
        const x = Math.max(0, Math.min(W - w, (x0 + x1) / 2 - w / 2));
        // Sin hueco vacío arriba: lo primero que se ve de la foto entra a lo más a 140 px del borde.
        const y = Math.max((y0 + y1) / 2 - h * MEDIO, (e.arriba ?? 0) - 140 / k);
        return [x, y, w, h];
      };
      for (const e of escenas) {
        const capa = document.createElement('div');
        capa.className = 'capa';
        capa.style.opacity = '0';
        if (e.toma) {
          const toma = tomas[e.toma];
          const img = document.createElement('img');
          img.className = 'toma';
          img.src = toma.src;
          if (e.arriba) img.style.clipPath = `inset(${e.arriba}px 0 0 0)`;
          capa.append(img);
          const ns = 'http://www.w3.org/2000/svg';
          const svg = document.createElementNS(ns, 'svg');
          svg.setAttribute('viewBox', `0 0 ${ANCHO} ${ALTO}`);
          e.elipses = e.marcas.map(() => {
            const el = document.createElementNS(ns, 'ellipse');
            el.setAttribute('fill', 'none');
            el.setAttribute('stroke', verde);
            el.setAttribute('stroke-width', '9');
            el.setAttribute('stroke-linecap', 'round');
            el.setAttribute('pathLength', '100');
            el.setAttribute('stroke-dasharray', '100');
            svg.append(el);
            return el;
          });
          capa.append(svg);
          const sec = document.createElement('div');
          sec.className = 'seccion';
          sec.innerHTML =
            e.seccion === 1 ? '<b>1</b>Tu Racha Divoox' : '<b>2</b>Tu rango y sus premios';
          capa.append(sec);
          const velo = document.createElement('div');
          velo.className = 'velo';
          capa.append(velo);
          e.subs = e.trozos.map((trozo) => {
            const sub = document.createElement('div');
            sub.className = 'sub';
            sub.innerHTML = `<span>${trozo.replace(/\*([^*]+)\*/g, '<i>$1</i>')}</span>`;
            capa.append(sub);
            return sub;
          });
          e.img = img;
          e.final = encuadre(toma, e, 60);
          e.ancho = encuadre(toma, e, 260);
        } else if (e.cortina) {
          capa.classList.add('cortina');
          capa.innerHTML = `<div class="num">${e.cortina}</div><h1>${e.titulo}</h1><p>${e.lema[0]}<i>${e.lema[1]}</i></p><div class="raya"></div>`;
        } else {
          capa.classList.add('cierre');
          capa.innerHTML = `<img class="icono" src="${icono}"><h1>Actualiza Divoox Driver</h1><div class="boton">Empieza tu racha hoy</div><img class="logo" src="${logo}">`;
        }
        e.capa = capa;
        document.body.append(capa);
      }
      // Si la escena anterior es la misma pantalla, la cámara viaja desde donde quedó (sin fundido).
      escenas.forEach((e, i) => {
        const prev = escenas[i - 1];
        e.continua = Boolean(e.toma && prev?.toma === e.toma);
        e.desde = e.continua ? prev.final : e.toma ? e.ancho : null;
      });
      window.pintar = (t) => {
        const i = escenas.findIndex((e) => t >= e.inicio && t < e.fin);
        const actual = i < 0 ? escenas.length - 1 : i;
        const e = escenas[actual];
        const entra = t - e.inicio;
        escenas.forEach((x, j) => {
          const debajo = j === actual - 1 && !e.continua && entra < 0.22;
          x.capa.style.opacity = j === actual || debajo ? '1' : '0';
          x.capa.style.zIndex = String(j);
        });
        if (!e.continua && actual > 0) e.capa.style.opacity = String(suave(entra / 0.22));
        if (e.toma) {
          // Llega a su encuadre en 0,7 s y después se sigue acercando muy despacio.
          const llegada = suave(entra / 0.7);
          const largo = Math.max(0.1, e.fin - e.inicio - 0.7);
          const empuje = 1 - 0.035 * suave((entra - 0.7) / largo);
          let [x, y, w, h] = mezcla(e.desde, e.final, llegada);
          const cx = x + w / 2;
          const cy = y + h * MEDIO;
          w *= empuje;
          h *= empuje;
          x = cx - w / 2;
          y = cy - h * MEDIO;
          const k = ANCHO / w;
          // Cada tramo del subtítulo, cuando la voz llega a él (por la cantidad de letras).
          const avance = (t - e.vozEn) / e.dur;
          let letras = 0;
          const total = e.trozos.join('').length;
          e.subs.forEach((sub, n) => {
            const desde = letras / total;
            letras += e.trozos[n].length;
            const hasta = n === e.subs.length - 1 ? 9 : letras / total;
            sub.style.opacity = (n === 0 ? avance < hasta : avance >= desde && avance < hasta)
              ? '1'
              : '0';
          });
          e.img.style.transform = `scale(${k}) translate(${-x}px, ${-y}px)`;
          e.marcas.forEach(([caja, cuando], n) => {
            const [bx, by, bw, bh] = tomas[e.toma].cajas[caja];
            const el = e.elipses[n];
            el.setAttribute('cx', String((bx + bw / 2 - x) * k));
            el.setAttribute('cy', String((by + bh / 2 - y) * k));
            el.setAttribute('rx', String((bw / 2 + 22) * k));
            el.setAttribute('ry', String((bh / 2 + 18) * k));
            const desde = e.vozEn - e.inicio + Math.max(0.35, cuando * e.dur);
            const trazo = suave((entra - desde) / 0.45);
            el.setAttribute('stroke-dashoffset', String(100 - 100 * trazo));
            el.style.visibility = trazo > 0 ? 'visible' : 'hidden';
          });
        } else if (e.cortina) {
          e.capa.firstElementChild.style.transform = `scale(${0.86 + 0.14 * suave(entra / 0.3)})`;
        } else {
          e.capa.querySelector('.icono').style.transform =
            `scale(${0.82 + 0.18 * suave(entra / 0.4)})`;
        }
      };
    },
    {
      escenas: ESCENAS.map((e) => ({ ...e, wav: undefined })),
      tomas: TOMA,
      icono: ICONO,
      logo: LOGO,
      verde: VERDE,
    },
  );
  await p.evaluate(() => document.fonts.ready);
  await p.evaluate(() => Promise.all([...document.images].map((i) => i.decode())));
  const cuadros = Math.ceil(TOTAL * FPS);
  for (let n = 0; n < cuadros; n++) {
    await p.evaluate((s) => window.pintar(s), n / FPS);
    await p.screenshot({
      path: join(CUADROS, `${String(n).padStart(5, '0')}.jpg`),
      type: 'jpeg',
      quality: 92,
    });
  }
} finally {
  await navegador.close();
}

const armar = (crf) =>
  sh('ffmpeg', [
    '-loglevel',
    'error',
    '-y',
    '-framerate',
    String(FPS),
    '-i',
    join(CUADROS, '%05d.jpg'),
    '-i',
    pistaFinal,
    '-c:v',
    'libx264',
    '-preset',
    'slow',
    '-crf',
    String(crf),
    // Los cuadros son JPEG (rango completo): se pasan al rango de video normal que piden Docs y las redes.
    '-vf',
    'scale=in_range=pc:out_range=tv,format=yuv420p',
    '-color_range',
    'tv',
    '-c:a',
    'copy',
    '-shortest',
    '-movflags',
    '+faststart',
    SALIDA,
  ]);
armar(21);
if (statSync(SALIDA).size > 11.5 * 1024 * 1024) armar(25);
const mb = statSync(SALIDA).size / 1024 / 1024;
if (mb > 12) throw new Error(`el video pesa ${mb.toFixed(1)} MB (máximo 12)`);

// Portada de Docs: el gancho con su círculo ya dibujado.
const cuadroPortada = join(CUADROS, `${String(Math.round(1.6 * FPS)).padStart(5, '0')}.jpg`);
sh('cwebp', ['-quiet', '-q', '82', '-resize', '540', '960', cuadroPortada, '-o', PORTADA]);
console.log(`video: ${SALIDA} · ${TOTAL.toFixed(1)} s · ${mb.toFixed(1)} MB`);
