// C-TIMBRE-BIENVENIDA (18 dic 2026) — MAQUETAS fieles de las pantallas de la prueba de timbre de Driver
// para la guía pública de Docs, hasta que la app nueva esté en la tienda y se tomen las REALES
// (capturas-driver-*.mjs contra Driver web). Mismos colores y medidas que la app; datos neutros.
// Uso: node scripts/recorrido/maquetas-timbre-bienvenida.mjs
//   → apps/panel/public/docs/recorrido-timbre-bienvenida-<nombre>-<es|en>.webp (540×960)
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import sharp from 'sharp';

const RAIZ = join(import.meta.dirname, '..', '..');
const SALIDA = join(RAIZ, 'apps', 'panel', 'public', 'docs');
mkdirSync(SALIDA, { recursive: true });

const T = {
  es: {
    falta: 'Estás conectado',
    tarjetaTitulo: 'Vamos a probar que te lleguen los viajes',
    tarjetaCuerpo:
      'Te mandamos una oferta de prueba, sin costo ni consecuencias. Así sabes que el aviso y el sonido funcionan antes de tu primer viaje.',
    hacer: 'Hacer la prueba',
    ahoraNo: 'Ahora no',
    conectado: 'Conectado',
    conectadoCuerpo: 'Recibiendo ofertas de Moto y Carro.',
    hoy: 'Hoy',
    entregas: 'Entregas',
    linea: 'En línea',
    prepTitulo: 'Prueba de timbre',
    prepCuerpo:
      'Te mandamos una oferta de prueba en 20 segundos. Deja la app abierta y el volumen alto.',
    prepNota: 'No es un viaje: no cobras ni pagas nada.',
    empezar: 'Empezar la cuenta',
    cancelar: 'Cancelar',
    cuentaTitulo: 'Prepárate…',
    cuentaCuerpo:
      'Te mandamos una oferta de prueba en 3 segundos. Deja la app abierta y el volumen alto.',
    okTitulo: '¡Te llegó!',
    okCuerpo: 'Respondiste en 4 segundos. Así te van a llegar los viajes.',
    listo: 'Listo',
    falloTitulo: 'No te llegó bien',
    falloPorque: 'El aviso llegó, pero la oferta no apareció en la app.',
    pasos: [
      'Sube el volumen y quita el modo silencio o «No molestar».',
      'Deja Divoox Driver «sin restricciones» en la batería del celular.',
      'Comprueba que tienes internet.',
    ],
    otraVez: 'Probar otra vez',
    cerrar: 'Cerrar',
    tabs: ['Inicio', 'Pedidos', 'Ganancias', 'Perfil'],
    ofertaTitulo: 'PRUEBA DE TIMBRE',
    ofertaCuerpo: 'Toca Aceptar para confirmar que te llegó.',
    aceptar: 'Aceptar',
    rechazar: 'Rechazar',
  },
  en: {
    falta: 'You are online',
    tarjetaTitulo: 'Let’s test that trips reach you',
    tarjetaCuerpo:
      'We send you a test offer, at no cost and with no consequences. That way you know the alert and the sound work before your first trip.',
    hacer: 'Do the test',
    ahoraNo: 'Not now',
    conectado: 'Online',
    conectadoCuerpo: 'Receiving Moto and Car offers.',
    hoy: 'Today',
    entregas: 'Deliveries',
    linea: 'Online',
    prepTitulo: 'Ring test',
    prepCuerpo: 'We send you a test offer in 20 seconds. Keep the app open and the volume up.',
    prepNota: 'It is not a trip: you are not paid or charged.',
    empezar: 'Start the countdown',
    cancelar: 'Cancel',
    cuentaTitulo: 'Get ready…',
    cuentaCuerpo: 'We send you a test offer in 3 seconds. Keep the app open and the volume up.',
    okTitulo: 'It reached you!',
    okCuerpo: 'You answered in 4 seconds. This is how trips will reach you.',
    listo: 'Done',
    falloTitulo: 'It did not reach you well',
    falloPorque: 'The notification arrived, but the offer did not show in the app.',
    pasos: [
      'Turn the volume up and turn off silent mode or “Do not disturb”.',
      'Set Divoox Driver to “Unrestricted” in your phone’s battery settings.',
      'Check that you have internet.',
    ],
    otraVez: 'Try again',
    cerrar: 'Close',
    tabs: ['Home', 'Orders', 'Earnings', 'Profile'],
    ofertaTitulo: 'RING TEST',
    ofertaCuerpo: 'Tap Accept to confirm it reached you.',
    aceptar: 'Accept',
    rechazar: 'Decline',
  },
};

const CSS = `
*{box-sizing:border-box;margin:0}
body{width:360px;height:640px;font-family:Poppins,Montserrat,'Helvetica Neue',Arial,sans-serif;color:#101010;background:#F6F6F6;position:relative;overflow:hidden}
.bar{height:62px;background:#fff;border-bottom:1px solid #E2E4E8;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:20px;letter-spacing:-.5px}
.bar b{color:#F20D20}
.cont{padding:14px 16px;display:flex;flex-direction:column;gap:12px}
.card{background:#fff;border:1px solid #2A2A2A;border-radius:14px;padding:14px;display:flex;flex-direction:column;gap:10px}
.card h2{font-size:18px;line-height:24px;font-weight:700}
.card p{font-size:14px;line-height:20px;color:#666B73;font-family:Montserrat,Arial,sans-serif}
.rojo{background:#F20D20;color:#fff;border-radius:999px;padding:13px;text-align:center;font-weight:700;font-size:16px}
.borde{border:1px solid #101010;color:#101010;border-radius:999px;padding:12px;text-align:center;font-weight:700;font-size:16px}
.link{text-align:center;color:#666B73;font-size:15px;padding:2px}
.negro{background:#101010;color:#fff;border-radius:18px;padding:16px}
.negro h3{font-size:20px}.negro p{font-size:14px;color:#C9CCD1;margin-top:4px}
.fila{display:flex;background:#fff;border:1px solid #E2E4E8;border-radius:14px}
.fila div{flex:1;text-align:center;padding:10px 0;font-size:12px;color:#666B73}
.fila b{display:block;font-size:18px;color:#101010}
.tabs{position:absolute;left:0;right:0;bottom:0;height:56px;background:#fff;border-top:1px solid #E2E4E8;display:flex}
.tabs div{flex:1;text-align:center;font-size:11px;padding-top:30px;color:#666B73}
.tabs div:first-child{color:#F20D20;font-weight:700}
.vel{position:absolute;inset:0;background:rgba(16,16,16,.5)}
.hoja{position:absolute;left:0;right:0;bottom:0;background:#fff;border-radius:20px 20px 0 0;padding:20px 20px 28px;display:flex;flex-direction:column;gap:12px}
.hoja h1{font-size:20px}.hoja p{font-size:16px;line-height:22px;font-family:Montserrat,Arial,sans-serif}
.hoja .nota{font-size:14px;color:#666B73}
.num{font-size:88px;line-height:96px;font-weight:800;color:#F20D20;text-align:center}
.ok{color:#0D7A3A}.mal{color:#F20D20}
.paso{font-size:15px;line-height:21px;color:#666B73;font-family:Montserrat,Arial,sans-serif}
.oferta{background:#fff;border-radius:20px 20px 0 0;position:absolute;left:0;right:0;bottom:0;padding:22px;display:flex;flex-direction:column;gap:12px}
.oferta .tag{display:inline-block;background:#FFF4DC;color:#8A5A00;font-weight:700;font-size:13px;padding:4px 10px;border-radius:999px;align-self:flex-start}
`;
const base = (t, cuerpo) =>
  `<style>${CSS}</style><div class="bar">Divoo<b>X</b>&nbsp;Driver</div><div class="cont">${cuerpo}</div><div class="tabs">${t.tabs.map((x) => `<div>${x}</div>`).join('')}</div>`;
const inicio = (t, tarjeta) =>
  `${tarjeta}<div class="negro"><h3>${t.conectado}</h3><p>${t.conectadoCuerpo}</p></div><div class="fila"><div><b>$0.00</b>${t.hoy}</div><div><b>0</b>${t.entregas}</div><div><b>0h 4m</b>${t.linea}</div></div>`;
const tarjeta = (t) =>
  `<div class="card"><h2>${t.tarjetaTitulo}</h2><p>${t.tarjetaCuerpo}</p><div class="rojo">${t.hacer}</div><div class="link">${t.ahoraNo}</div></div>`;
const hoja = (cuerpo) => `<div class="vel"></div><div class="hoja">${cuerpo}</div>`;
const PANTALLAS = {
  tarjeta: (t) => base(t, inicio(t, tarjeta(t))),
  cuenta: (t) =>
    base(t, inicio(t, tarjeta(t))) +
    hoja(
      `<div style="text-align:center;display:flex;flex-direction:column;gap:6px"><h1>${t.cuentaTitulo}</h1><div class="num">3</div><p class="nota" style="font-size:15px">${t.cuentaCuerpo}</p></div>`,
    ),
  oferta: (t) =>
    base(t, inicio(t, '')) +
    `<div class="vel"></div><div class="oferta"><span class="tag">${t.ofertaTitulo}</span><p style="font-size:16px;font-family:Montserrat,Arial,sans-serif">${t.ofertaCuerpo}</p><div class="rojo">${t.aceptar}</div><div class="borde">${t.rechazar}</div></div>`,
  ok: (t) =>
    base(t, inicio(t, '')) +
    hoja(
      `<h1 class="ok" style="font-size:22px">${t.okTitulo}</h1><p>${t.okCuerpo}</p><div class="rojo">${t.listo}</div>`,
    ),
  fallo: (t) =>
    base(t, inicio(t, '')) +
    hoja(
      `<h1 class="mal" style="font-size:22px">${t.falloTitulo}</h1><p>${t.falloPorque}</p>${t.pasos.map((p, i) => `<div class="paso">${i + 1}. ${p}</div>`).join('')}<div class="rojo">${t.otraVez}</div><div class="borde">${t.cerrar}</div>`,
    ),
};

const nav = await chromium.launch();
const pag = await nav.newPage({ viewport: { width: 360, height: 640 }, deviceScaleFactor: 1.5 });
for (const [idioma, t] of Object.entries(T)) {
  for (const [nombre, f] of Object.entries(PANTALLAS)) {
    await pag.setContent(`<html><body>${f(t)}</body></html>`);
    const png = await pag.screenshot();
    await sharp(png)
      .resize(540, 960)
      .webp({ quality: 88 })
      .toFile(join(SALIDA, `recorrido-timbre-bienvenida-${nombre}-${idioma}.webp`));
  }
}
await nav.close();
console.log('listo');
