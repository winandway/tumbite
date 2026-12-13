// C-OPERACIONES-BIENVENIDA (12 dic 2026, fallo real: Fernando en Valencia): las capturas de Docs de
// «Aún no ha entrado», la bienvenida por WhatsApp y «¿Quisiste decir …?» en el panel del Gerente de
// Zona, a 375 px, en español (ciudad de habla hispana) y en inglés (Estados Unidos). Datos de ejemplo
// neutros (C-DOCS-SIN-DATOS-REALES); el servidor va simulado: solo hace falta el panel LOCAL.
//
// Uso:
//   (en apps/panel) npx vite --port 5187
//   PANEL=http://localhost:5187 node scripts/docs/capturas-bienvenida-operador.mjs
// Salida: apps/panel/public/docs/gerente-bienvenida-<aviso|quisiste>-<es|en>.webp
//   (originales en docs/capturas/gerente-bienvenida/).
/* global document -- los evaluate() corren dentro del navegador */
import fs from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { chromium } from 'playwright';

const RAIZ = process.cwd();
const PANEL = process.env.PANEL ?? 'http://localhost:5187';
if (!/^http:\/\/localhost:\d+$/.test(PANEL))
  throw new Error('Este guion solo corre contra el panel local.');
const PUBLICAS = join(RAIZ, 'apps', 'panel', 'public', 'docs');
const ORIGINALES = join(RAIZ, 'docs', 'capturas', 'gerente-bienvenida');
fs.mkdirSync(ORIGINALES, { recursive: true });
const errores = [];

// Cada idioma con sus ejemplos: en español, una ciudad de habla hispana; en inglés, Estados Unidos.
const EJEMPLO = {
  es: {
    ciudad: 'Ciudad de ejemplo',
    pais: 'VE',
    gerente: 'Gerente Ejemplo',
    nombre: 'Carlos Ramírez',
    corto: 'Carlos R.',
    guardado: '+584125550142',
    escrito: '0412-5550142',
    sugerido: '+584225550142',
  },
  en: {
    ciudad: 'Sample City',
    pais: 'US',
    gerente: 'Sample Manager',
    nombre: 'Mike Smith',
    corto: 'Mike S.',
    guardado: '+12485550142',
    escrito: '(248) 555-0142',
    sugerido: '+19475550142',
  },
};

function me(e) {
  return {
    nombre: e.gerente,
    ciudad: e.ciudad,
    servicioActivo: true,
    moneda: 'USD',
    pagaEn: 'USD',
    tasa: null,
    fondo: 35_000,
    fondoBajo: false,
    deuda: 0,
    pagadoHoy: 4_500,
    vendidoHoy: 6_000,
    topePago: 10_000,
    topeDia: 50_000,
    topeVenta: 10_000,
    ventaMinima: 100,
    topeDeuda: 50_000,
    pagosBloqueados: false,
    tienePin: true,
    pais: e.pais,
    zona: 'EJ',
    zonas: [{ id: 'EJ', nombre: e.ciudad }],
    permisos: { kyc: true, 'registros.ver': false, 'registros.contacto': false },
  };
}
const equipo = (e) => ({
  esGerente: true,
  zona: {
    id: 'EJ',
    nombre: e.ciudad,
    pais: e.pais,
    tituloOpcional: false,
    recibeConductores: true,
  },
  equipo: {
    codigo: 'EJEMPLO01',
    contadores: {
      registrados: 18,
      aprobados: 18,
      listos: 18,
      conectados: 7,
      trabajando: 3,
      directos: 18,
      lesFalta: 0,
      solicitudes: 0,
      activos: 7,
      carreras: 40,
    },
    personas: [],
  },
});
function operaciones(e, idioma) {
  const mensaje =
    idioma === 'en'
      ? `Hi ${e.nombre.split(' ')[0]} 👋 ${e.gerente.split(' ')[0]} added you as a Divoox Operations Manager in ${e.ciudad}.`
      : `Hola ${e.nombre.split(' ')[0]} 👋 ${e.gerente.split(' ')[0]} te agregó como Gerente de Operaciones de Divoox en ${e.ciudad}.`;
  const persona = {
    id: 'op1',
    nombre: e.nombre,
    nombreCorto: e.corto,
    telefonoFinal: '0142',
    estado: 'activo',
    bloqueado: false,
    conPin: false,
    parteBp: 0,
    vehiculo: 'moto',
    topeVentaDia: null,
    topePagoDia: null,
    hoy: { vendido: 0, pagado: 0 },
    efectivoEnMano: 0,
    parteSemana: 0,
    conectado: false,
    ultimaVez: null,
    perfil: {
      hechos: 0,
      total: 5,
      faltan: ['foto', 'documento', 'correo', 'direccion', 'horario'],
    },
    creadoEn: '2026-12-10 09:00:00',
    bienvenida: { estado: 'fallido', motivo: 'fallido', en: '2026-12-10 09:00:00' },
    nuncaEntro: true,
    sinEntrarAviso: true,
    telefonoRevisar: e.guardado,
    whatsapp: `https://wa.me/${e.guardado.slice(1)}?text=${encodeURIComponent(mensaje)}`,
  };
  return {
    sinEntrar: [{ id: 'op1', nombre: e.corto, telefonoRevisar: e.guardado }],
    ciudades: [{ id: 'EJ', nombre: e.ciudad }],
    moneda: 'USD',
    gananciasSemana: 18_250,
    partesSemana: 0,
    maximo: 5,
    personas: [persona],
  };
}
const responder = (r, cuerpo, status = 200) =>
  r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(cuerpo) });

async function guardar(buffer, nombre, idioma) {
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpeta fija de este guion
  fs.writeFileSync(join(ORIGINALES, `gerente-bienvenida-${nombre}-${idioma}.png`), buffer);
  const webp = await sharp(buffer)
    .resize({ width: 480 })
    .webp({ quality: 55, effort: 6 })
    .toBuffer();
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpeta fija de este guion
  fs.writeFileSync(join(PUBLICAS, `gerente-bienvenida-${nombre}-${idioma}.webp`), webp);
  console.log('captura:', `gerente-bienvenida-${nombre}-${idioma}.webp`);
}

async function sinDesborde(p, que) {
  const ancho = await p.evaluate(() => document.documentElement.scrollWidth);
  if (ancho > 376) errores.push(`${que}: la página se sale de lado (${ancho} px)`);
}

const navegador = await chromium.launch();
for (const idioma of ['es', 'en']) {
  const e = idioma === 'es' ? EJEMPLO.es : EJEMPLO.en;
  const ctx = await navegador.newContext({
    viewport: { width: 375, height: 812 },
    deviceScaleFactor: 2,
    locale: idioma === 'es' ? 'es-US' : 'en-US',
  });
  await ctx.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
  const p = await ctx.newPage();
  p.on('pageerror', (x) => errores.push(`${idioma}: ${x.message}`));
  await p.route(
    (u) => u.pathname.startsWith('/datos/'),
    (r) => {
      const ruta = new URL(r.request().url()).pathname;
      if (ruta === '/datos/agent/me') return responder(r, { agente: me(e) });
      if (ruta === '/datos/agent/team') return responder(r, equipo(e));
      if (ruta === '/datos/agent/operations') return responder(r, operaciones(e, idioma));
      if (ruta === '/datos/agent/operations/activity')
        return responder(r, { personas: [{ id: 'op1', nombreCorto: e.corto }], actividad: [] });
      if (ruta === '/datos/agent/operations/phone-check')
        return responder(r, { sugerencia: e.sugerido });
      return responder(r, { error: 'no' }, 404);
    },
  );
  await p.goto(`${PANEL}${idioma === 'en' ? '/manager' : '/es/gerente'}`, {
    waitUntil: 'networkidle',
  });
  const pestana = p
    .locator('.agente-pestanas')
    .getByRole('button', { name: idioma === 'en' ? 'Operations' : 'Operaciones' });
  await pestana.waitFor();
  await pestana.click();
  await p.getByTestId('op-sin-entrar').waitFor();
  await p.getByTestId('op-sin-entrar').scrollIntoViewIfNeeded();
  await p.waitForTimeout(400);
  await guardar(await p.screenshot(), 'aviso', idioma);
  await sinDesborde(p, `aviso (${idioma})`);
  await p.getByTestId('agente-op-agregar').click();
  await p.getByTestId('agente-op-formulario').waitFor();
  await p
    .getByLabel(idioma === 'en' ? /WhatsApp/ : /WhatsApp/)
    .first()
    .fill(e.escrito);
  await p.getByTestId('op-quisiste').waitFor();
  await p.evaluate(() => document.activeElement?.blur());
  await p.getByTestId('op-quisiste').scrollIntoViewIfNeeded();
  await p.waitForTimeout(400);
  await guardar(await p.screenshot(), 'quisiste', idioma);
  await sinDesborde(p, `quisiste (${idioma})`);
  await ctx.close();
}
await navegador.close();
if (errores.length) {
  console.error(errores.join('\n'));
  process.exit(1);
}
console.log('listo');
