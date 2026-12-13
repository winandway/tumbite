/* global window -- lo que corre dentro del navegador (evaluate) */
// C-SOPORTE-GERENTE (13 dic 2026): las capturas de la guía «Tu panel de gerente: qué es automático y
// qué atiendes tú», sobre las pantallas REALES del panel con datos neutros fijos (C-DOCS-SIN-DATOS-
// REALES): «Ciudad de ejemplo» en español, «Sample City» en inglés, personas de ejemplo. Las respuestas
// del servidor se simulan en el navegador: nada toca una base.
//
// Uso:
//   (en apps/panel) PUERTO_PANEL=5187 DATOS_URL=http://localhost:8790 npx vite --port 5187
//   PANEL=http://localhost:5187 node scripts/docs/capturas-soporte-gerente.mjs
// Salida: apps/panel/public/docs/gerente-soporte-<paso>-<es|en>.webp (originales en
// docs/capturas/gerente-soporte/), y una copia para revisar a 375 y 1280 en .recorrido/capturas-soporte.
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
const ORIGINALES = join(RAIZ, 'docs', 'capturas', 'gerente-soporte');
const REVISAR = join(RAIZ, '.recorrido', 'capturas-soporte');
const ENTREGA = process.env.ENTREGA ?? '';
for (const d of [ORIGINALES, REVISAR, ...(ENTREGA ? [ENTREGA] : [])])
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpetas fijas de este guion
  fs.mkdirSync(d, { recursive: true });
const errores = [];
const afirmar = (ok, que) => {
  if (!ok) throw new Error(`NO se cumplió: ${que}`);
  console.log('  bien:', que);
};

const hace = (min) =>
  new Date(Date.now() - min * 60_000).toISOString().slice(0, 19).replace('T', ' ');

function datosDeEjemplo(en) {
  const ciudad = en ? 'Sample City' : 'Ciudad de ejemplo';
  const nombres = en
    ? ['Alex Carter', 'Jamie Brooks', 'Taylor Reed']
    : ['Ana Pérez', 'Luis Gómez', 'María Torres'];
  const conversaciones = [
    {
      id: 'p1',
      nombre: nombres[0],
      canal: 'whatsapp',
      ciudad,
      actualizado: hace(200),
      resumen: en ? 'Cannot sign in to the Driver app' : 'No puede entrar a la app Driver',
      ultimo: en
        ? 'I already tried twice and the code does not arrive.'
        : 'Ya lo intenté dos veces y no me llega el código.',
      ultimoAutor: 'persona',
      esperando: true,
      esperaDesde: hace(200),
      casoAbierto: true,
      subioADivoox: true,
      tomada: false,
    },
    {
      id: 'p2',
      nombre: nombres[1],
      canal: 'web',
      ciudad,
      actualizado: hace(35),
      resumen: en ? 'Asks about a ride charged twice' : 'Pregunta por un viaje cobrado dos veces',
      ultimo: en
        ? 'Can someone check my ride from yesterday?'
        : '¿Alguien puede revisar mi viaje de ayer?',
      ultimoAutor: 'persona',
      esperando: true,
      esperaDesde: hace(35),
      casoAbierto: true,
      subioADivoox: false,
      tomada: false,
    },
    {
      id: 'p3',
      nombre: nombres[2],
      canal: 'correo',
      ciudad,
      actualizado: hace(15),
      resumen: en ? 'Wants to change the car on file' : 'Quiere cambiar el carro registrado',
      ultimo: en ? 'Done, I will send you the photos today.' : 'Listo, hoy te mando las fotos.',
      ultimoAutor: 'equipo',
      esperando: false,
      esperaDesde: null,
      casoAbierto: true,
      subioADivoox: false,
      tomada: true,
    },
  ];
  const hilo = {
    persona: {
      id: 'p2',
      nombre: nombres[1],
      canal: 'web',
      idioma: en ? 'en' : 'es',
      tomada: false,
    },
    mensajes: [
      {
        id: 'm1',
        canal: 'web',
        autor: 'persona',
        texto: en
          ? 'Hi, I was charged twice for my ride yesterday.'
          : 'Hola, me cobraron dos veces el viaje de ayer.',
        fecha: hace(40),
        adjunto: false,
      },
      {
        id: 'm2',
        canal: 'web',
        autor: 'camila',
        texto: en
          ? 'Thanks for letting us know. I am passing your case to the team so a person can check the charge.'
          : 'Gracias por avisarnos. Le paso tu caso al equipo para que una persona revise el cobro.',
        fecha: hace(39),
        adjunto: false,
      },
      {
        id: 'm3',
        canal: 'web',
        autor: 'persona',
        texto: en
          ? 'Can someone check my ride from yesterday?'
          : '¿Alguien puede revisar mi viaje de ayer?',
        fecha: hace(35),
        adjunto: false,
      },
    ],
    casos: [
      {
        id: 'k1',
        resumen: en ? 'Asks about a ride charged twice' : 'Pregunta por un viaje cobrado dos veces',
        motivo: 'ayuda',
        fecha: hace(39),
      },
    ],
  };
  const me = {
    nombre: en ? 'Sample Manager' : 'Gerente Ejemplo',
    ciudad,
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
    pais: en ? 'US' : 'VE',
    zona: 'EJ',
    zonas: [{ id: 'EJ', nombre: ciudad }],
    permisos: {
      kyc: true,
      'registros.ver': true,
      'registros.contacto': false,
      'soporte.ver': true,
    },
  };
  const team = {
    esGerente: true,
    puedeKyc: true,
    zona: { id: 'EJ', nombre: ciudad, pais: 'US', tituloOpcional: false, recibeConductores: true },
    equipo: {
      codigo: 'EJEMPLO01',
      contadores: {
        registrados: 18,
        aprobados: 16,
        listos: 16,
        conectados: 7,
        trabajando: 3,
        directos: 18,
        lesFalta: 2,
        solicitudes: 0,
        activos: 7,
        carreras: 40,
      },
      personas: [],
    },
  };
  const tareas = {
    zona: { id: 'EJ', nombre: ciudad },
    plazoHoras: 24,
    tareas: [
      {
        tipo: 'verificacion_por_completar',
        horas: 3,
        cuantos: 2,
        conductores: [
          { id: 'c1', nombre: en ? 'Morgan Hayes' : 'José Rivas', que: 'foto_pedida', horas: 3 },
          { id: 'c2', nombre: en ? 'Casey Lane' : 'Carla Díaz', que: 'identidad', horas: 1 },
        ],
      },
    ],
    reporte: [],
    contactoPanico: null,
    miNumeroFinal: '0142',
  };
  return {
    me,
    team,
    tareas,
    bandeja: { zonas: me.zonas, horasSube: 3, esperando: 2, conversaciones },
    hilo,
  };
}

function registrosDeEjemplo(en) {
  const ciudad = en ? 'Sample City' : 'Ciudad de ejemplo';
  const hoy = new Date();
  const dia = (n) => new Date(hoy.getTime() - n * 86_400_000).toISOString().slice(0, 10);
  const porDia = Array.from({ length: 30 }, (_, i) => ({
    dia: dia(29 - i),
    clientes: 6 + ((i * 7) % 13),
    conductores: 1 + ((i * 3) % 5),
    comercios: i % 6 === 0 ? 1 : 0,
  }));
  const c = (hoyN, ayer, d7, d30, total, cel) => ({
    hoy: hoyN,
    ayer,
    dias7: d7,
    dias30: d30,
    total,
    celular: cel,
  });
  const totales = {
    clientes: c(14, 19, 96, 371, 1_284, 1_102),
    conductores: { ...c(3, 5, 22, 88, 196, 181), aprobados: 143 },
    comercios: c(0, 1, 2, 5, 27, 24),
  };
  return {
    alcance: 'zonas',
    zonas: [{ id: 'EJ', nombre: ciudad }],
    hoy: dia(0),
    totales,
    porCiudad: [],
    porDia,
    conContacto: false,
    recientes: [],
  };
}

const navegador = await chromium.launch();
async function pagina(idioma, ancho) {
  const ctx = await navegador.newContext({
    viewport: { width: ancho, height: ancho < 500 ? 812 : 900 },
    deviceScaleFactor: 2,
    locale: idioma === 'es' ? 'es-US' : 'en-US',
  });
  await ctx.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errores.push(`${idioma}/${ancho}: ${e.message}`));
  p.on('console', (m) => {
    if (m.type() === 'error' && !/favicon|401|403|404|502|503/.test(m.text()))
      errores.push(`${idioma}/${ancho} consola: ${m.text()}`);
  });
  return { ctx, p };
}
const responder = (r, cuerpo, status = 200) =>
  r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(cuerpo) });
const sinDesborde = async (p, que) => {
  const d = await p.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  afirmar(d <= 1, `${que}: nada se sale de la pantalla a lo ancho`);
};

async function guardar(buffer, nombre, idioma, ancho, publica = true) {
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpeta fija del guion
  fs.writeFileSync(join(REVISAR, `${nombre}-${idioma}-${ancho}.png`), buffer);
  if (ENTREGA)
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpeta de entrega pedida
    fs.writeFileSync(join(ENTREGA, `${nombre}-${idioma}-${ancho}.png`), buffer);
  if (ancho !== 375 || !publica) return;
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpetas fijas del guion
  fs.writeFileSync(join(ORIGINALES, `gerente-soporte-${nombre}-${idioma}.png`), buffer);
  const webp = await sharp(buffer)
    .resize({ width: 480 })
    .webp({ quality: 55, effort: 6 })
    .toBuffer();
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpetas fijas del guion
  fs.writeFileSync(join(PUBLICAS, `gerente-soporte-${nombre}-${idioma}.webp`), webp);
  console.log('captura pública:', `gerente-soporte-${nombre}-${idioma}.webp`);
}

async function capturas(idioma, ancho) {
  const en = idioma === 'en';
  const d = datosDeEjemplo(en);
  const { ctx, p } = await pagina(idioma, ancho);
  let respondido = false;
  await p.route(
    (u) => u.pathname.startsWith('/datos/'),
    (r) => {
      const ruta = new URL(r.request().url()).pathname;
      if (ruta === '/datos/agent/me') return responder(r, { agente: d.me });
      if (ruta === '/datos/agent/team') return responder(r, d.team);
      if (ruta === '/datos/agent/zone-tasks') return responder(r, d.tareas);
      if (ruta === '/datos/agent/support')
        return responder(
          r,
          respondido
            ? {
                ...d.bandeja,
                esperando: 1,
                conversaciones: d.bandeja.conversaciones.map((c) =>
                  c.id === 'p2'
                    ? { ...c, esperando: false, tomada: true, ultimoAutor: 'equipo' }
                    : c,
                ),
              }
            : d.bandeja,
        );
      if (ruta === '/datos/agent/support/p2') return responder(r, d.hilo);
      if (ruta === '/datos/agent/support/p2/reply') {
        respondido = true;
        return responder(r, { ok: true, enviado: true, motivo: null });
      }
      if (ruta === '/datos/agent/signups') return responder(r, registrosDeEjemplo(en));
      if (ruta === '/datos/agent/promo')
        return responder(r, {
          disponible: 0,
          moneda: 'USD',
          soloConductores: false,
          movimientos: [],
        });
      if (ruta === '/datos/agent/withdrawals')
        return responder(r, {
          horas: 24,
          tasa: null,
          retiros: [],
          caja: { enMano: 0, enRevision: 0 },
        });
      return responder(r, { error: 'no' }, 404);
    },
  );
  await p.goto(`${PANEL}${en ? '/manager' : '/es/gerente'}`, { waitUntil: 'networkidle' });
  // 1. El inicio con la tarea de verificación y su franja de lo automático.
  const franjaKyc = p.getByTestId('tareas-zona').getByTestId('franja-automatica');
  await franjaKyc.waitFor();
  await p.getByTestId('tareas-zona').scrollIntoViewIfNeeded();
  await p.waitForTimeout(300);
  await sinDesborde(p, `inicio ${idioma} ${ancho}`);
  await guardar(await p.screenshot(), 'verificacion', idioma, ancho);
  // 2. La pestaña «Soporte» con su número y la bandeja.
  const pestana = p
    .locator('.agente-pestanas')
    .getByRole('button', { name: en ? /Support/ : /Soporte/ });
  await pestana.waitFor();
  afirmar((await pestana.textContent())?.includes('2'), `${idioma} ${ancho}: la pestaña dice 2`);
  await pestana.click();
  await p.getByTestId('soporte-esperan').waitFor();
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.waitForTimeout(300);
  await sinDesborde(p, `bandeja ${idioma} ${ancho}`);
  await guardar(await p.screenshot(), 'bandeja', idioma, ancho);
  // 3. La conversación y la respuesta.
  await p.getByTestId('soporte-conversacion').nth(1).click();
  await p.getByTestId('soporte-hilo').waitFor();
  await p
    .getByTestId('soporte-texto')
    .fill(
      en
        ? 'Hi, I checked your ride: the second charge was released and you will see it back in your account within 24 hours.'
        : 'Hola, revisé tu viaje: el segundo cobro quedó liberado y lo ves de vuelta en tu cuenta en 24 horas.',
    );
  await p.getByTestId('soporte-texto').scrollIntoViewIfNeeded();
  await p.waitForTimeout(300);
  await sinDesborde(p, `conversación ${idioma} ${ancho}`);
  await guardar(await p.screenshot(), 'responder', idioma, ancho);
  await p.getByTestId('soporte-enviar').click();
  await p.getByTestId('soporte-ok').waitFor();
  await p.getByTestId('soporte-resolver').scrollIntoViewIfNeeded();
  await p.waitForTimeout(300);
  await guardar(await p.screenshot(), 'enviado', idioma, ancho);
  afirmar(true, `${idioma} ${ancho}: la respuesta se envió desde la pantalla`);
  // 4. «Registros» con el total de su ciudad (solo para revisar: la guía de Registros tiene las suyas).
  await p
    .locator('.agente-pestanas')
    .getByRole('button', { name: en ? 'Sign-ups' : 'Registros' })
    .click();
  await p.getByTestId('registros-en-total').waitFor();
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.waitForTimeout(300);
  await sinDesborde(p, `registros ${idioma} ${ancho}`);
  await guardar(await p.screenshot(), 'registros', idioma, ancho, false);
  await ctx.close();
}

try {
  for (const idioma of ['es', 'en']) for (const ancho of [375, 1280]) await capturas(idioma, ancho);
} finally {
  await navegador.close();
}
if (errores.length) {
  console.error('Errores de consola o de página:\n' + errores.join('\n'));
  process.exit(1);
}
console.log('Todo bien: sin errores de consola.');
