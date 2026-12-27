// C-PANICO-PREGUNTA (16 dic 2026): las capturas de la guía interna «Un pánico: qué hacer, paso a paso»
// sobre las pantallas REALES del panel del Gerente (la misma tarjeta del superadmin), con datos
// neutros fijos (C-DOCS-SIN-DATOS-REALES): «Ciudad de ejemplo» en español, «Novi, Michigan» en inglés,
// personas de ejemplo y celulares de la serie 555. Las respuestas del servidor se simulan en el
// navegador: nada toca una base.
//
// Uso:
//   (en apps/panel) DATOS_URL=http://localhost:8790 npx vite --port 5187
//   PANEL=http://localhost:5187 node scripts/docs/capturas-panico-caso.mjs
//   Después: node scripts/docs/subir-ayuda-interna.mjs
// Salida: la carpeta privada de la ayuda interna (panico-caso-<paso>-<es|en>.webp), y copias para
// revisar a 375 y 1280 en .recorrido/capturas-panico-caso (y en ENTREGA si se pide).
/* global document -- los evaluate() corren dentro del navegador */
import fs from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { chromium } from 'playwright';
import { CAPTURAS_PRIVADAS, ORIGINALES_PRIVADAS } from './ayudaPrivada.mjs';

const RAIZ = process.cwd();
const PANEL = process.env.PANEL ?? 'http://localhost:5187';
if (!/^http:\/\/localhost:\d+$/.test(PANEL))
  throw new Error('Este guion solo corre contra el panel local.');
const REVISAR = join(RAIZ, '.recorrido', 'capturas-panico-caso');
const ENTREGA = process.env.ENTREGA ?? '';
for (const d of [ORIGINALES_PRIVADAS, CAPTURAS_PRIVADAS, REVISAR, ...(ENTREGA ? [ENTREGA] : [])])
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpetas fijas de este guion
  fs.mkdirSync(d, { recursive: true });
const errores = [];
const afirmar = (ok, que) => {
  if (!ok) throw new Error(`NO se cumplió: ${que}`);
  console.log('  bien:', que);
};
const hace = (min) =>
  new Date(Date.now() - min * 60_000).toISOString().slice(0, 19).replace('T', ' ');

function datosDeEjemplo(en, conPermiso) {
  const ciudad = en ? 'Novi, Michigan' : 'Ciudad de ejemplo';
  // C-CAPTURAS-POR-IDIOMA: en inglés el mapa y los celulares son de Novi, Michigan.
  const [lat, lng] = en ? [42.4806, -83.4755] : [10.16, -68.0];
  const cel = (fin) => `${en ? '+1 248 555' : '+1 305 555'} ${fin}`;
  const n = en
    ? ['Alex Carter', 'Jamie Brooks', 'Taylor Reed', 'Morgan Hayes']
    : ['Ana Pérez', 'Luis Gómez', 'María Torres', 'José Rivas'];
  const viaje = (i, extra) => ({
    id: `panico-${i}`,
    operacion_id: `viaje-${i}`,
    rol: 'pasajero',
    lat,
    lng,
    creado_en: hace(3 + i * 4),
    zona: ciudad,
    toques: 1,
    respuesta: null,
    escalada_en: null,
    nombre: n.at(i),
    cliente_nombre: n.at(i),
    cliente_telefono: cel(`01${40 + i}`),
    conductor_nombre: n[3],
    conductor_telefono: cel('0150'),
    ...extra,
  });
  const casos = [
    viaje(0, { escalada_en: hace(1), toques: 2 }),
    viaje(1, { respuesta: 'bien', respondida_en: hace(5) }),
    viaje(2, {}),
    // Pidió ayuda y después tocó «sin querer», en un viaje pedido para otra persona.
    viaje(3, {
      nombre: n[0],
      cliente_nombre: n[0],
      cliente_telefono: cel('0140'),
      viajero_nombre: n[2],
      viajero_telefono: cel('0144'),
      respuesta: 'ayuda',
      respondida_en: hace(11),
      bien_despues_en: hace(9),
      en_curso: 1,
      ubicacion_en: hace(12),
      conductor_lat: lat + 0.011,
      conductor_lng: lng + 0.008,
      conductor_ubicacion_en: hace(1),
    }),
  ];
  // C-EMERGENCIA-CONDUCTOR-SE-ATIENDE: la que está pasando, un toque sin nada en curso y una de antes.
  const deConductor = (id, extra) => ({
    id,
    repartidor_id: `cond-${id}`,
    rol: 'repartidor',
    nombre: n[3],
    codigo: 'DVX-0001',
    conductor_nombre: n[3],
    conductor_telefono: cel('0150'),
    zona: ciudad,
    pais: en ? 'US' : 'VE',
    lat,
    lng,
    toques: 1,
    anterior: 0,
    plegada: 0,
    en_curso: 1,
    ...extra,
  });
  const conductores = [
    deConductor('vivo', { creado_en: hace(4), ubicacion_en: hace(4), toques: 2 }),
    deConductor('sin-curso', {
      creado_en: hace(8),
      ubicacion_en: hace(20),
      en_curso: 0,
      nombre: n[1],
      conductor_nombre: n[1],
    }),
    deConductor('antes', {
      creado_en: hace(60 * 24 * 30),
      ubicacion_en: null,
      anterior: 1,
      plegada: 1,
      en_curso: null,
    }),
  ];
  const mensajes = [
    {
      id: 'm1',
      autor: 'equipo',
      texto: en
        ? 'We got your Divoox alert. Are you OK? Reply here: if it was an accident, write “I’m OK”. If you need help, write “help” and we’ll call you right away.'
        : 'Recibimos tu alerta de Divoox. ¿Estás bien? Respóndenos aquí: si fue sin querer, escribe «estoy bien». Si necesitas ayuda, escribe «ayuda» y te llamamos ya.',
      fecha: hace(2),
    },
    {
      id: 'm2',
      autor: 'equipo',
      texto: en ? 'Where are you right now?' : '¿Dónde estás ahora?',
      fecha: hace(1),
    },
  ];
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
    permisos: { kyc: true, 'panico.zona': conPermiso },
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
        lesFalta: 0,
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
    tareas: [],
    reporte: [],
    contactoPanico: { nombre: me.nombre, esMio: true },
    miNumeroFinal: '0142',
  };
  return { me, team, tareas, casos, conductores, mensajes };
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
  const [d, fuera] = await p.evaluate(() => {
    const ancho = document.documentElement.clientWidth;
    const salen = [...document.querySelectorAll('body *')]
      .filter((e) => e.getBoundingClientRect().right > ancho + 1)
      .slice(0, 5)
      .map(
        (e) =>
          `${e.tagName.toLowerCase()}.${String(e.className)} ${Math.round(e.getBoundingClientRect().left)}-${Math.round(e.getBoundingClientRect().right)} ${e.outerHTML.slice(0, 160)}`,
      );
    return [document.documentElement.scrollWidth - ancho, salen];
  });
  afirmar(d <= 1, `${que}: nada se sale de la pantalla a lo ancho ${fuera.join(' ')}`);
};

/** El WebP no admite más de 16383 puntos de alto: la lista entera del celular los pasa. */
const ALTO_WEBP = 16_000;
/** `alto` (en puntos de la página): la captura de la guía se queda con lo de arriba; el PNG va entero. */
async function guardar(buffer, nombre, idioma, ancho, alto = Infinity) {
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpeta fija del guion
  fs.writeFileSync(join(REVISAR, `${nombre}-${idioma}-${ancho}.png`), buffer);
  if (ENTREGA)
    // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpeta de entrega pedida
    fs.writeFileSync(join(ENTREGA, `${nombre}-${idioma}-${ancho}.png`), buffer);
  if (ancho !== 375) return;
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpetas fijas del guion
  fs.writeFileSync(join(ORIGINALES_PRIVADAS, `panico-caso-${nombre}-${idioma}.png`), buffer);
  const { width, height } = await sharp(buffer).metadata();
  const webp = await sharp(buffer)
    .extract({
      left: 0,
      top: 0,
      width,
      height: Math.min(height, ALTO_WEBP, Math.round(alto * 2)),
    })
    .webp({ quality: 82 })
    .toBuffer();
  // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpetas fijas del guion
  fs.writeFileSync(join(CAPTURAS_PRIVADAS, `panico-caso-${nombre}-${idioma}.webp`), webp);
  console.log('captura privada:', `panico-caso-${nombre}-${idioma}.webp`);
}

async function capturas(idioma, ancho) {
  const en = idioma === 'en';
  // ANTES: el Gerente no tenía nada de pánico en su panel (solo para el informe a Richard).
  {
    const d = datosDeEjemplo(en, false);
    const { ctx, p } = await pagina(idioma, ancho);
    await p.route(
      (u) => u.pathname.startsWith('/datos/'),
      (r) => {
        const ruta = new URL(r.request().url()).pathname;
        if (ruta === '/datos/agent/me') return responder(r, { agente: d.me });
        if (ruta === '/datos/agent/team') return responder(r, d.team);
        if (ruta === '/datos/agent/zone-tasks') return responder(r, d.tareas);
        return responder(r, { error: 'no' }, 404);
      },
    );
    await p.goto(`${PANEL}${en ? '/manager' : '/es/gerente'}`, { waitUntil: 'networkidle' });
    await p.waitForTimeout(600);
    afirmar(
      (await p.getByRole('button', { name: en ? 'Panic' : 'Pánico', exact: true }).count()) === 0,
      `${idioma}: sin el permiso no hay pestaña de pánico`,
    );
    if (ENTREGA)
      // eslint-disable-next-line security/detect-non-literal-fs-filename -- carpeta de entrega pedida
      fs.writeFileSync(
        join(ENTREGA, `antes-gerente-sin-panico-${idioma}-${ancho}.png`),
        await p.screenshot({ fullPage: false }),
      );
    await ctx.close();
  }

  const d = datosDeEjemplo(en, true);
  // C-PANICO-ALERTAS-ZONA: tiene el permiso y todavía no activó sus alertas; nadie de la ciudad las tiene.
  const alertas = {
    tienePermiso: true,
    activo: false,
    correo: en ? 'manager@example.com' : 'gerente@ejemplo.com',
    celular: true,
    zonaCubierta: false,
    equipo: [
      { tipo: 'gerente', nombre: d.me.nombre, activo: false },
      {
        tipo: 'operaciones',
        nombre: en ? 'Operations Sample' : 'Operaciones De Ejemplo',
        activo: false,
      },
    ],
    panicos: { abiertos: d.casos.length, enRojo: 1, ultimo: null },
  };
  const avisos = [
    {
      nombre: en ? 'Operations Sample' : 'Operaciones De Ejemplo',
      canal: 'panel',
      estado: 'enviado',
      motivo: null,
    },
    {
      nombre: en ? 'Operations Sample' : 'Operaciones De Ejemplo',
      canal: 'whatsapp',
      estado: 'omitido',
      motivo: 'plantilla_no_aprobada',
    },
    {
      nombre: en ? 'Operations Sample' : 'Operaciones De Ejemplo',
      canal: 'sms',
      estado: 'entregado',
      motivo: null,
    },
    {
      nombre: en ? 'Operations Sample' : 'Operaciones De Ejemplo',
      canal: 'correo',
      estado: 'enviado',
      motivo: null,
    },
  ];
  const { ctx, p } = await pagina(idioma, ancho);
  await p.route(
    (u) => u.pathname.startsWith('/datos/'),
    (r) => {
      const ruta = new URL(r.request().url()).pathname;
      if (ruta === '/datos/agent/me') return responder(r, { agente: d.me });
      if (ruta === '/datos/agent/team') return responder(r, d.team);
      if (ruta === '/datos/agent/zone-tasks') return responder(r, d.tareas);
      if (ruta === '/datos/agent/panic/alerts') {
        if (r.request().method() === 'PUT') return responder(r, { ok: true, activo: true });
        return responder(r, alertas);
      }
      if (ruta === '/datos/agent/panic')
        return responder(r, {
          casos: d.casos.map((c, i) => (i === 0 ? { ...c, avisos: JSON.stringify(avisos) } : c)),
          conductores: d.conductores,
        });
      if (/^\/datos\/agent\/panic\/(drivers\/)?[^/]+\/chat$/.test(ruta)) {
        if (r.request().method() === 'POST') return responder(r, { ok: true });
        return responder(r, { mensajes: d.mensajes });
      }
      return responder(r, { error: 'no' }, 404);
    },
  );
  await p.goto(`${PANEL}${en ? '/manager' : '/es/gerente'}`, { waitUntil: 'networkidle' });
  // 0) Al entrar: el aviso de que nadie de la ciudad recibe las alertas y el interruptor.
  const aviso = p.getByTestId('aviso-alertas-panico');
  await aviso.waitFor();
  afirmar(
    (await aviso.textContent()).includes(en ? 'Nobody on your team' : 'Nadie de tu equipo'),
    `${idioma}: al entrar, el aviso de que nadie de la ciudad recibe las alertas`,
  );
  await sinDesborde(p, 'aviso de alertas');
  await guardar(await aviso.screenshot(), 'alertas-aviso', idioma, ancho);
  await p
    .getByRole('button', { name: en ? /^Panic/ : /^Pánico/ })
    .first()
    .click();
  const interruptor = p.getByTestId('alertas-panico');
  await interruptor.waitFor();
  await interruptor
    .getByRole('button', { name: en ? 'Turn on my alerts' : 'Activar mis alertas' })
    .click();
  afirmar(
    (await interruptor.textContent()).includes(en ? 'I agree to get' : 'Acepto recibir'),
    `${idioma}: encender pide confirmar`,
  );
  await guardar(await interruptor.screenshot(), 'alertas-confirmar', idioma, ancho);
  const lista = p.getByTestId('panico-zona');
  await lista.waitFor();
  const rojo = p.getByTestId('caso-panico-panico-0');
  await rojo.waitFor();
  afirmar(
    (await rojo.textContent()).includes(en ? 'CALL NOW' : 'LLAMAR YA'),
    `${idioma}: el caso sin respuesta sale en rojo «Llamar ya»`,
  );
  afirmar(
    (await rojo.textContent()).includes(en ? 'Pressed 2 times' : 'Tocó 2 veces'),
    `${idioma}: dos toques son un caso que dice cuántas veces`,
  );
  await sinDesborde(p, 'pestaña de pánico');
  await p.waitForTimeout(500);
  // 1) La guía de arriba y el primer caso, en rojo, con el chat abierto.
  const arriba = await lista.boundingBox();
  const primero = await rojo.boundingBox();
  await guardar(
    await lista.screenshot(),
    'lista',
    idioma,
    ancho,
    primero.y + primero.height - arriba.y,
  );
  await guardar(await rojo.screenshot(), 'rojo', idioma, ancho);
  // C-PANICO-ALERTAS-ZONA: «A quién se avisó», abierto.
  const avisados = rojo.getByTestId('caso-panico-avisos');
  await avisados.locator('summary').click();
  afirmar(
    (await avisados.textContent()).includes(en ? 'Who was alerted' : 'A quién se avisó'),
    `${idioma}: el caso dice a quién se avisó`,
  );
  await guardar(await avisados.screenshot(), 'avisados', idioma, ancho);
  // 2) El caso verde: dijo que fue sin querer; se cierra con un toque.
  const verde = p.getByTestId('caso-panico-panico-1');
  afirmar(
    (await verde.textContent()).includes(
      en ? 'Said it was an accident' : 'Dijo que fue sin querer',
    ),
    `${idioma}: el caso «sin querer» sale en verde`,
  );
  await verde.scrollIntoViewIfNeeded();
  await guardar(await verde.screenshot(), 'verde', idioma, ancho);
  // 3) El cierre con opciones en el caso que espera respuesta.
  const ambar = p.getByTestId('caso-panico-panico-2');
  await ambar.scrollIntoViewIfNeeded();
  await ambar.locator('.caso-panico-cierre').scrollIntoViewIfNeeded();
  await guardar(await ambar.screenshot(), 'cierre', idioma, ancho);
  // 4) Viaje para otra persona: quién va y quién lo pidió; y la nota «Después tocó: fue sin querer».
  const otra = p.getByTestId('caso-panico-panico-3');
  const textoOtra = await otra.textContent();
  for (const x of en
    ? ['On the ride: Taylor Reed', 'Requested by: Alex Carter', 'Then pressed: it was an accident']
    : ['Va en el viaje: María Torres', 'Lo pidió: Ana Pérez', 'Después tocó: fue sin querer'])
    afirmar(textoOtra.includes(x), `${idioma}: la tarjeta dice «${x}»`);
  await otra.scrollIntoViewIfNeeded();
  await guardar(await otra.screenshot(), 'otra-persona', idioma, ancho);
  // 5) Las emergencias de conductores: la que está pasando, la de sin viaje y las de antes, abiertas.
  const deConductores = p.getByTestId('emergencias-conductores');
  await deConductores.getByTestId('emergencias-anteriores').locator('summary').first().click();
  afirmar(
    !(await p.getByTestId('caso-panico-antes').textContent()).includes(
      en ? 'CALL NOW' : 'LLAMAR YA',
    ),
    `${idioma}: una de antes no dice «Llamar ya»`,
  );
  await sinDesborde(p, 'emergencias de conductores');
  await guardar(await deConductores.screenshot(), 'conductores', idioma, ancho);
  await guardar(
    await p.getByTestId('caso-panico-vivo').screenshot(),
    'conductor-tarjeta',
    idioma,
    ancho,
  );
  await ctx.close();
}

for (const idioma of ['es', 'en']) for (const ancho of [375, 1280]) await capturas(idioma, ancho);
await navegador.close();
if (errores.length) {
  console.error(errores.join('\n'));
  process.exit(1);
}
console.log('listo');
