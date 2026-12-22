#!/usr/bin/env node
// C-FLEX-COMPRADOR (21 dic 2026): capturas ORIGINALES de la app Divoox para la guía «Sigue tu paquete
// con Divoox». Corre contra el sitio local del recorrido (node scripts/recorrido/preparar.mjs y
// wrangler dev; URL_RECORRIDO, por defecto el puerto 8790). Arma una empresa de ejemplo con datos
// neutros, una compradora con el celular confirmado, un paquete que viene de afuera con todas sus
// etapas, una ruta en la calle con su conductor cerca y un mensaje del conductor, y fotografía la
// lista, la ficha, el conductor en el mapa, el chat, el recorrido y la página web del seguimiento.
// C-CAPTURAS-POR-IDIOMA: español con El Vigía (Venezuela); inglés con Novi, Michigan (Estados Unidos).
// Salida: docs/capturas/flex/comprador-<pantalla>-<es|en>.png y su WebP en docs/capturas-almacen.
// Uso: URL_RECORRIDO=http://localhost:8797 FOTO_PRODUCTO_ES=<jpg> FOTO_PRODUCTO_EN=<jpg> \
//      node scripts/flex/capturas-comprador.mjs
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const raiz = join(import.meta.dirname, '..', '..');
const DATOS = JSON.parse(readFileSync(join(raiz, '.recorrido', 'datos.json'), 'utf8'));
const URL = process.env.URL_RECORRIDO ?? 'http://localhost:8790';
const salida = join(raiz, 'docs', 'capturas', 'flex');
// C-CAPTURAS-ALMACEN: van fuera del paquete del sitio; se suben con scripts/docs/subir-capturas-almacen.mjs.
const docs = join(raiz, 'docs', 'capturas-almacen');
mkdirSync(salida, { recursive: true });
const corrida = Date.now().toString(36);
const clave = `Flex-${corrida}-Clave1`;
let ip = 0;

const LUGARES = [
  {
    idioma: 'es',
    pais: 'VE',
    locale: 'es-VE',
    zona: 'America/Caracas',
    dueno: 'Ana Gomez',
    empresa: 'Importadora Ejemplo',
    centro: {
      nombre: 'Centro El Vigía',
      direccion: 'Av. Bolívar, El Vigía',
      ciudad: 'El Vigía',
      lat: 8.6219,
      lng: -71.6506,
    },
    lugar: {
      pais: 'VE',
      estado: 'L',
      municipio: 'Alberto Adriani',
      ciudad: 'El Vigía',
      lugarId: 'gn:3830307',
      lat: 8.6219,
      lng: -71.6506,
    },
    compradora: { nombre: 'Maria Perez', telefono: '04140000031' },
    envio: {
      referenciaExterna: 'ORD-2001',
      destinatarioNombre: 'María Pérez',
      destinatarioTelefono: '0414-000.00.31',
      direccion: 'Calle 5, Urb. Buenos Aires, El Vigía',
      referencias: 'Casa azul con reja blanca',
      lat: 8.6262,
      lng: -71.646,
    },
    producto: 'Casco de moto',
    conductor: 'Carlos Rojas',
    cerca: { lat: 8.6238, lng: -71.6489 },
    origen: 'Shenzhen, China',
    mensaje: 'Hola, voy en camino. Llego en unos minutos.',
    foto: process.env.FOTO_PRODUCTO_ES,
  },
  {
    idioma: 'en',
    pais: 'US',
    locale: 'en-US',
    zona: 'America/Detroit',
    dueno: 'Taylor Brooks',
    empresa: 'Example Imports',
    centro: {
      nombre: 'Novi Hub',
      direccion: '39500 Orchard Hill Pl, Novi, MI 48375',
      ciudad: 'Novi',
      lat: 42.4862,
      lng: -83.4703,
    },
    lugar: {
      pais: 'US',
      estado: 'MI',
      municipio: 'Oakland County',
      ciudad: 'Novi',
      lugarId: 'gn:5004005',
      lat: 42.4806,
      lng: -83.4755,
    },
    compradora: { nombre: 'Jamie Lee', telefono: '2485550131' },
    envio: {
      referenciaExterna: 'ORD-2001',
      destinatarioNombre: 'Jamie Lee',
      destinatarioTelefono: '(248) 555-0131',
      direccion: '24600 Taft Rd, Novi, MI 48375',
      referencias: 'Gray house, side door',
      lat: 42.4733,
      lng: -83.4855,
    },
    producto: 'Wireless headphones',
    conductor: 'Alex Carter',
    cerca: { lat: 42.4771, lng: -83.4802 },
    origen: 'Shenzhen, China',
    mensaje: 'Hi, I’m on my way. I’ll be there in a few minutes.',
    foto: process.env.FOTO_PRODUCTO_EN,
  },
];

async function api(metodo, ruta, cuerpo, token, idioma = 'es') {
  ip++;
  const r = await fetch(`${URL}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': 'application/json',
      'x-idioma': idioma,
      'cf-connecting-ip': `10.67.${Math.floor(ip / 250) % 250}.${ip % 250}`,
      'idempotency-key': `comp-${corrida}-${ip}`,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${metodo} ${ruta}: ${r.status} ${d.error ?? JSON.stringify(d)}`);
  return d;
}
async function sql(q) {
  const r = await fetch(`${URL}/datos/interno/diagnostico/sql`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-reloj-secreto': DATOS.relojSecreto },
    body: JSON.stringify({ sql: q }),
  }).then((x) => x.json());
  if (r.error) throw new Error(`sql: ${r.error} · ${q.slice(0, 120)}`);
  return r.results ?? [];
}
const txt = (s) => `'${String(s).replace(/'/g, "''")}'`;

async function cuenta(nombre, rol, telefono = '', idioma = 'es') {
  const slug = nombre.toLowerCase().replace(/[^a-z]+/g, '.');
  const correo = `${slug}.${corrida}@example.com`;
  if (telefono)
    await sql(
      `UPDATE usuarios SET telefono = NULL, telefono_canonico = NULL WHERE telefono_canonico LIKE ${txt(`%${telefono.slice(-7)}`)}`,
    );
  const r = await api('POST', '/datos/cuentas/registro', { nombre, correo, clave, rol, telefono });
  await sql(
    `UPDATE usuarios SET correo_confirmado_en = datetime('now'), idioma = ${txt(idioma)},
       fecha_nacimiento = '1990-05-10'${telefono ? ", telefono_verificado_en = datetime('now')" : ''}
      WHERE id = ${txt(r.usuario.id)}`,
  );
  if (rol === 'repartidor')
    await api(
      'POST',
      '/datos/conductor/aviso-ia',
      { acepto: true, plataforma: 'web', desde: 'aviso' },
      r.token,
    );
  return { token: r.token, id: r.usuario.id, correo };
}

/** Un evento del paquete con su hora (horas antes de ahora), como los escribe la carga de afuera. */
async function evento(paquete, empresaId, tipo, horasAntes, meta = null) {
  await sql(
    `INSERT INTO paquete_eventos (paquete_id, empresa_id, tipo, actor_tipo, idempotencia, metadatos_json, creado_en)
     VALUES (${txt(paquete)}, ${txt(empresaId)}, ${txt(tipo)}, 'sistema', ${txt(`cap-${corrida}-${paquete}-${tipo}`)},
       ${txt(JSON.stringify(meta))}, datetime('now', ${txt(`-${Math.round(horasAntes * 60)} minutes`)}))`,
  );
}

function subirFoto(claveR2, archivo) {
  execFileSync(
    'npx',
    [
      'wrangler',
      'r2',
      'object',
      'put',
      `tumbite-local/${claveR2}`,
      '--file',
      archivo,
      '--content-type',
      'image/jpeg',
      '--local',
      '--persist-to',
      '.recorrido/estado',
      '-c',
      '.recorrido/wrangler.jsonc',
    ],
    { cwd: raiz, stdio: 'inherit' },
  );
}

const aWebp = (png, webp) =>
  execFileSync('cwebp', ['-quiet', '-q', '82', '-resize', '540', '0', png, '-o', webp]);

const navegador = await chromium.launch();
try {
  for (const L of LUGARES) {
    const { idioma } = L;
    const t = (es, en) => (idioma === 'es' ? es : en);
    const dueno = await cuenta(L.dueno, 'cliente', '', idioma);
    const empresa = (
      await api(
        'POST',
        '/datos/v1/flex/empresas',
        { nombre: L.empresa, pais: L.pais, moneda: 'USD' },
        dueno.token,
      )
    ).empresa;
    const E = `/datos/v1/flex/empresas/${empresa.id}`;
    const centro = (await api('POST', `${E}/centros`, { ...L.centro, pais: L.pais }, dueno.token))
      .centro;
    const compradora = await cuenta(L.compradora.nombre, 'cliente', L.compradora.telefono, idioma);
    await api('PUT', '/datos/cuentas/lugar', { lugar: L.lugar }, compradora.token, idioma);
    await api(
      'POST',
      '/datos/mis-direcciones',
      {
        etiqueta: t('Casa', 'Home'),
        direccion: L.envio.direccion,
        lat: L.envio.lat,
        lng: L.envio.lng,
        instrucciones: L.envio.referencias,
      },
      compradora.token,
      idioma,
    );
    const envio = (
      await api(
        'POST',
        `${E}/envios`,
        { centroId: centro.id, paquetes: [{ descripcion: L.producto, pesoG: 1800 }], ...L.envio },
        dueno.token,
      )
    ).envio;
    const paquete = envio.paquetes[0].id;
    await sql(
      `UPDATE envios SET destinatario_usuario_id = ${txt(compradora.id)}, ubicacion_estado = 'confirmada',
         lat = ${L.envio.lat}, lng = ${L.envio.lng} WHERE id = ${txt(envio.id)}`,
    );
    // La foto del producto (la sube la empresa) y el viaje desde afuera, con sus horas.
    if (L.foto) {
      const claveFoto = `flex/productos/${empresa.id}/${paquete}.jpg`;
      subirFoto(claveFoto, L.foto);
      await evento(paquete, empresa.id, 'foto_producto', 240, { clave: claveFoto });
    }
    await evento(paquete, empresa.id, 'origen_recibido', 216, { ciudad: L.origen });
    await evento(paquete, empresa.id, 'transito_internacional', 200);
    await evento(paquete, empresa.id, 'aduana_entrada', 96);
    await evento(paquete, empresa.id, 'aduana_liberado', 72);
    await evento(paquete, empresa.id, 'llegada_pais', 70);
    // Lo que pasa en el país va por la API, como lo hace la empresa.
    await api(
      'POST',
      `${E}/paquetes/${paquete}/eventos`,
      { tipo: 'registrado_centro' },
      dueno.token,
    );
    await api('POST', `${E}/paquetes/${paquete}/eventos`, { tipo: 'preparado' }, dueno.token);

    // El conductor de la empresa con la ruta en la calle, y la compradora es la próxima parada.
    const conductor = await cuenta(L.conductor, 'repartidor', '', idioma);
    await api(
      'POST',
      `${E}/conductores`,
      { correo: conductor.correo, vinculo: 'propio' },
      dueno.token,
    );
    const ruta = (
      await api(
        'POST',
        `${E}/rutas`,
        {
          nombre: t('Ruta de la mañana', 'Morning route'),
          centroId: centro.id,
          envioIds: [envio.id],
        },
        dueno.token,
      )
    ).ruta;
    await api('POST', `${E}/rutas/${ruta.id}/asignar`, { conductorId: conductor.id }, dueno.token);
    const [parada] = await sql(
      `SELECT id FROM ruta_paradas WHERE ruta_id = ${txt(ruta.id)} AND envio_id = ${txt(envio.id)}`,
    );
    for (const estado of ['cargado', 'en_transito'])
      await sql(`UPDATE paquetes SET estado = ${txt(estado)} WHERE id = ${txt(paquete)}`);
    await evento(paquete, empresa.id, 'cargado', 1.2);
    await evento(paquete, empresa.id, 'en_transito', 0.4);
    // La ruta pasa por sus estados en orden (la base exige cada transición).
    for (const estado of ['aceptada', 'en_carga', 'en_curso'])
      await sql(`UPDATE rutas_flex SET estado = ${txt(estado)} WHERE id = ${txt(ruta.id)}`);
    await sql(
      `UPDATE rutas_flex SET iniciada_en = datetime('now', '-25 minutes'),
         conductor_lat = ${L.cerca.lat}, conductor_lng = ${L.cerca.lng}, conductor_ubicacion_en = datetime('now')
        WHERE id = ${txt(ruta.id)}`,
    );
    await sql(
      `INSERT OR REPLACE INTO rutas_flex_calles (ruta_id, empresa_id, huella_orden, fuente, metros, segundos, tramos_json)
       VALUES (${txt(ruta.id)}, ${txt(empresa.id)}, 'captura', 'estimada', 6200, 2100,
         ${txt(JSON.stringify([{ paradaId: parada.id, metros: 6200, segundos: 2100 }]))})`,
    );
    await sql(`UPDATE envios SET estado = 'en_proceso' WHERE id = ${txt(envio.id)}`);
    // Solo en esta base local de capturas: el envío se registró antes de salir de China, como pasa
    // de verdad (los eventos son inmutables; el disparador se quita y se vuelve a poner aquí).
    await sql('DROP TRIGGER IF EXISTS paquete_eventos_inmutable_update');
    for (const [tipo, horas] of [
      ['creado', 230],
      ['registrado_centro', 20],
      ['preparado', 19],
      ['asignado', 2],
    ])
      await sql(
        `UPDATE paquete_eventos SET creado_en = datetime('now', ${txt(`-${horas} hours`)})
          WHERE paquete_id = ${txt(paquete)} AND tipo = ${txt(tipo)}`,
      );
    await sql(
      "CREATE TRIGGER IF NOT EXISTS paquete_eventos_inmutable_update BEFORE UPDATE ON paquete_eventos BEGIN SELECT RAISE(ABORT, 'evento_inmutable'); END",
    );
    // El conductor le escribe por la app (sin números) y la compradora contesta.
    await api(
      'POST',
      `/datos/v1/flex/comprador/conductor/paradas/${parada.id}/mensajes`,
      { texto: L.mensaje },
      conductor.token,
      idioma,
    );

    const ctx = await navegador.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 2,
      locale: L.locale,
      timezoneId: L.zona,
    });
    await ctx.addInitScript(
      ([tk, i, id]) => {
        localStorage.setItem('tumbite.sesion', tk);
        localStorage.setItem('tumbite.idioma', i);
        localStorage.setItem(`divoox.lugar-preguntado.${id}`, '1');
      },
      [compradora.token, idioma, compradora.id],
    );
    const p = await ctx.newPage();
    const foto = async (nombre) => {
      await p.waitForTimeout(1500);
      const png = join(salida, `comprador-${nombre}-${idioma}.png`);
      await p.screenshot({ path: png });
      aWebp(png, join(docs, `flex-comprador-${nombre}-${idioma}.webp`));
      console.log('captura', nombre, idioma);
    };
    await p.goto(`${URL}/app/packages`);
    await p.waitForTimeout(3000);
    await foto('lista');
    await p.goto(`${URL}/app/package/${envio.id}`);
    await p
      .getByTestId('ficha-paquete-cabecera')
      .waitFor({ timeout: 30_000 })
      .catch(async (e) => {
        if (process.env.DEPURAR) await p.screenshot({ path: process.env.DEPURAR });
        throw e;
      });
    await foto('ficha');
    // Cada parte arriba de la pantalla, como la ve quien baja con el dedo.
    const arriba = (testId) =>
      p.getByTestId(testId).evaluate((e) => e.scrollIntoView({ block: 'start' }));
    await arriba('ficha-paquete-conductor');
    await foto('conductor');
    await p.getByTestId('tarjeta-chat-viaje').click();
    await p.getByText(L.mensaje).last().waitFor({ timeout: 20_000 });
    await arriba('ficha-paquete-contacto');
    await foto('chat');
    await arriba('ficha-paquete-linea');
    await foto('recorrido');
    // «Dónde lo recibes» cabe debajo del recorrido, en la misma captura.
    // La página web del número de seguimiento invita a la app (Android y computadora).
    const w = await ctx.newPage();
    await w.goto(
      `${URL}${idioma === 'es' ? '/es' : ''}/track/${envio.paquetes[0].codigoSeguimiento}`,
    );
    await w.getByTestId('seguimiento-app').waitFor({ timeout: 20_000 });
    await w.getByTestId('seguimiento-app').evaluate((e) => e.scrollIntoView({ block: 'center' }));
    await w.waitForTimeout(1200);
    const png = join(salida, `comprador-web-${idioma}.png`);
    await w.screenshot({ path: png });
    aWebp(png, join(docs, `flex-comprador-web-${idioma}.webp`));
    console.log('captura web', idioma);
    await ctx.close();
  }
} finally {
  await navegador.close();
}
