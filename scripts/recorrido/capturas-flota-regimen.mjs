// C-FLOTA-REGIMEN (16 dic 2026): capturas REALES de «Agregar conductores» (superadmin), del interruptor
// «Cobro semanal de las flotas» (Configuración) y del dinero de la semana en «Mi flota» (el socio).
// Contra un servidor LOCAL propio (nunca el sitio de pruebas ni producción), con el panel compilado.
// Datos neutros (C-DOCS-SIN-DATOS-REALES): «Ciudad de ejemplo» / «Sample City», nombres con inicial y
// códigos imposibles. Cada idioma con su pasada (C-CAPTURAS-POR-IDIOMA): en inglés, Estados Unidos.
// Las capturas del superadmin no van a Docs públicos (C-DOCS-SIN-INTERNO): van a ENTREGA.
// Antes: DIVOOX_ESTADO_SIN_RED=1 npm run build -w @tumbite/panel
// Uso: ENTREGA=<carpeta> PUERTO_CAMPANA=8797 node scripts/recorrido/capturas-flota-regimen.mjs
/* eslint-disable security/detect-non-literal-fs-filename, security/detect-object-injection -- guion local: carpetas fijas y la de entregas elegida por quien lo corre; claves es/en propias */
import { execSync, spawn } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

const RAIZ = join(import.meta.dirname, '..', '..');
const PUERTO = process.env.PUERTO_CAMPANA ?? '8797';
const DIR = join(RAIZ, '.recorrido');
const ENTREGA = process.env.ENTREGA ?? join(DIR, 'capturas-flota-regimen');
execSync('node scripts/recorrido/preparar.mjs', {
  cwd: RAIZ,
  stdio: 'inherit',
  env: { ...process.env, SOLO_SERVIDOR: '1', PUERTO_RECORRIDO: PUERTO },
});
cpSync(join(RAIZ, 'apps/panel/dist'), join(DIR, 'sitio'), { recursive: true });
const DATOS = JSON.parse(readFileSync(join(DIR, 'datos.json'), 'utf8'));
const URL = DATOS.url;
mkdirSync(ENTREGA, { recursive: true });

let servidor = null;
const encender = () => {
  servidor = spawn(
    'npx',
    [
      'wrangler',
      'dev',
      '-c',
      '.recorrido/wrangler.jsonc',
      '--port',
      PUERTO,
      '--persist-to',
      '.recorrido/estado',
    ],
    { cwd: RAIZ, stdio: 'ignore', detached: true },
  );
};
const apagar = () => {
  try {
    if (servidor) process.kill(-servidor.pid);
  } catch {
    /* ya estaba apagado */
  }
};
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
async function esperarServidor() {
  for (let i = 0; ; i++) {
    const ok = await fetch(`${URL}/datos/salud`)
      .then((r) => r.ok)
      .catch(() => false);
    if (ok) return;
    if (i > 90) throw new Error('el servidor local no encendió');
    await espera(2000);
  }
}

let ip = 0;
async function pedir(metodo, ruta, cuerpo, token, extra = {}) {
  const r = await fetch(`${URL}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': 'application/json',
      'cf-connecting-ip': `10.93.${Math.floor(++ip / 250)}.${ip % 250}`,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...extra,
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${metodo} ${ruta}: ${r.status} ${d.error ?? ''}`);
  return d;
}
const sql = (s) =>
  pedir('POST', '/datos/interno/diagnostico/sql', { sql: s }, undefined, {
    'x-reloj-secreto': DATOS.relojSecreto,
  });

/** Cada idioma, su país, su ciudad neutra, sus nombres con inicial. Tope de la flota: dólares. */
const PASADAS = {
  es: {
    locale: 'es-US',
    zona: 'VE-EJ-FLOTAR',
    ciudad: 'Ciudad de ejemplo',
    pais: 'VE',
    hora: 'America/Caracas',
    lat: 10.16,
    lng: -68.0,
    socio: 'Ramón V.',
    otroSocio: 'Socio Norte',
    codigo: 'EJEMPLO08',
    otroCodigo: 'EJEMPLO09',
    telefono: (i) => `+58414777${String(1000 + i).slice(-4)}`,
    // [nombre, placa, regalo (centavos), recarga propia, en flota antes, comisión de la semana, viajes]
    conductores: [
      ['Ana R.', 'EJ101AA', 500, 0, false, 0, 0],
      ['Ana R.', 'EJ202BB', 0, 0, false, 0, 0],
      ['Carlos M.', 'EJ303CC', 500, 300, false, 0, 0],
      ['Luis G.', 'EJ404DD', 0, 0, 'otro', 0, 0],
      ['María L.', 'EJ505EE', 0, 0, true, 1250, 9],
      ['José P.', 'EJ606FF', 0, 0, true, 4200, 23],
      ['Pedro S.', 'EJ707GG', 0, 0, true, 5000, 31],
    ],
    lista: 'Ana R.\nCarlos M.\nLuis G.\nRoberto Q.',
    agregar: 'Agregar conductores',
    agregarA: 'Agregar a la flota',
    pegar: 'Pega la lista de nombres (uno por línea)',
    buscarLista: 'Buscar la lista',
  },
  en: {
    locale: 'en-US',
    zona: 'US-EJ-FLOTAR',
    ciudad: 'Sample City',
    pais: 'US',
    hora: 'America/Detroit',
    lat: 42.48,
    lng: -83.47,
    socio: 'Robert M.',
    otroSocio: 'North Partner',
    codigo: 'SAMPLE08',
    otroCodigo: 'SAMPLE09',
    telefono: (i) => `+1248201${String(2000 + i).slice(-4)}`,
    conductores: [
      ['Emily T.', 'SMP101', 500, 0, false, 0, 0],
      ['Emily T.', 'SMP202', 0, 0, false, 0, 0],
      ['Michael B.', 'SMP303', 500, 300, false, 0, 0],
      ['David W.', 'SMP404', 0, 0, 'otro', 0, 0],
      ['Sarah K.', 'SMP505', 0, 0, true, 1250, 9],
      ['James H.', 'SMP606', 0, 0, true, 4200, 23],
      ['Laura P.', 'SMP707', 0, 0, true, 5000, 31],
    ],
    lista: 'Emily T.\nMichael B.\nDavid W.\nRobert Q.',
    agregar: 'Add drivers',
    agregarA: 'Add to the fleet',
    pegar: 'Paste the list of names (one per line)',
    buscarLista: 'Search the list',
  },
};

const fallos = [];
let navegador;
let n = 0;
async function libro(id, pais, monto, concepto) {
  n++;
  await sql(
    `INSERT INTO libro (id, cuenta_id, bolsillo, pais, moneda, monto, concepto, referencia, creado_en)
     VALUES ('zz-lf-${n}', '${id}', 'prepago', '${pais}', 'USD', ${monto}, '${concepto}', 'captura-flota:${n}', datetime('now', '-2 hours'))`,
  );
}

async function armar(idioma, admin) {
  const P = PASADAS[idioma];
  const marca = Date.now().toString(36);
  await sql(
    `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
     VALUES ('${P.zona}', '${P.ciudad}', '${P.pais}', 'USD', '${P.hora}', ${P.lat}, ${P.lng}, 30, 1)`,
  );
  await sql(`INSERT OR IGNORE INTO servicios_zona (servicio_id, zona_id, estado)
     SELECT id, '${P.zona}', 'activo' FROM servicios`);
  const cuenta = await pedir('POST', '/datos/cuentas/registro', {
    nombre: `${P.socio.split(' ')[0]} Ejemplo`,
    correo: `socio-r-${idioma}-${marca}@recorrido.test`,
    clave: DATOS.clave,
    rol: 'cliente',
  });
  // Su cuenta ya tiene ciudad (como cualquier persona que entró antes al panel).
  await sql(
    `UPDATE usuarios SET nombre = '${P.socio}', zona_id = '${P.zona}', lugar_pais = '${P.pais}', lugar_estado = 'EJ',
       lugar_ciudad = '${P.ciudad}', lugar_id = '${P.zona.toLowerCase()}', lugar_lat = ${P.lat},
       lugar_lng = ${P.lng}, lugar_en = datetime('now') WHERE id = '${cuenta.usuario.id}'`,
  );
  const socioId = `zz-socio-r-${idioma}`;
  const otroId = `zz-socio-o-${idioma}`;
  await sql(
    `INSERT INTO socios_flota (id, nombre, zona_id, codigo, usuario_id) VALUES
       ('${socioId}', '${P.socio}', '${P.zona}', '${P.codigo}', '${cuenta.usuario.id}'),
       ('${otroId}', '${P.otroSocio}', '${P.zona}', '${P.otroCodigo}', NULL)`,
  );
  const cliente = (
    await pedir('POST', '/datos/cuentas/registro', {
      nombre: 'Cliente Ejemplo',
      correo: `cliente-r-${idioma}-${marca}@recorrido.test`,
      clave: DATOS.clave,
      rol: 'cliente',
    })
  ).usuario.id;
  let i = 0;
  for (const [nombre, placa, regalo, propio, enFlota, comision, viajes] of P.conductores) {
    i++;
    const r = await pedir('POST', '/datos/cuentas/registro', {
      nombre: `${nombre.split(' ')[0]} Ejemplo`,
      correo: `flota-r-${idioma}-${i}-${marca}@recorrido.test`,
      clave: DATOS.clave,
      rol: 'repartidor',
      telefono: P.telefono(i),
    });
    const id = r.usuario.id;
    await sql(`UPDATE usuarios SET nombre = '${nombre}', zona_id = '${P.zona}' WHERE id = '${id}'`);
    await sql(
      `INSERT INTO repartidores (usuario_id, zona_id) VALUES ('${id}', '${P.zona}')
       ON CONFLICT(usuario_id) DO UPDATE SET zona_id = excluded.zona_id`,
    );
    await sql(
      `INSERT INTO repartidor_datos (usuario_id, placa) VALUES ('${id}', '${placa}')
       ON CONFLICT(usuario_id) DO UPDATE SET placa = excluded.placa`,
    );
    // Cada conductor con su carro de muestra (la placa de su ficha) y aprobado, menos la segunda
    // persona con nombre repetido, que todavía espera su verificación.
    await sql(
      `INSERT INTO vehiculos (id, conductor_id, tipo, carroceria, marca, modelo, color, placa, placa_estado, estado)
       VALUES ('zz-vr-${idioma}-${i}-${marca}', '${id}', 'carro', 'auto', 'Marca', 'Modelo', 'Blanco', '${placa}', 'ZZ', 'registrado')`,
    );
    if (i !== 2)
      await sql(
        `INSERT INTO habilitaciones (conductor_id, servicio_id, estado, aprobado_por, aprobado_en)
         VALUES ('${id}', 'comida', 'aprobada', NULL, datetime('now'))
         ON CONFLICT(conductor_id, servicio_id) DO UPDATE SET estado = 'aprobada'`,
      );
    if (regalo) await libro(id, P.pais, regalo, 'carga_regalo_nuevo');
    if (propio) await libro(id, P.pais, propio, 'recarga_agente');
    if (enFlota === 'otro')
      await pedir(
        'POST',
        `/datos/admin/socios-flota/${otroId}/conductores`,
        { usuarioId: id },
        admin,
      );
    else if (enFlota) {
      await pedir(
        'POST',
        `/datos/admin/socios-flota/${socioId}/conductores`,
        { usuarioId: id },
        admin,
      );
      // La semana trabajada: sus viajes terminados y la comisión que quedó como deuda.
      for (let v = 0; v < viajes; v++) {
        const op = `zz-op-${idioma}-${i}-${v}`;
        await sql(
          `INSERT INTO operaciones (id, servicio_id, tipo_operacion, cliente_id, conductor_id, zona_id, estado_general, creado_en)
           VALUES ('${op}', 'carro', 'viaje_pasajero', '${cliente}', '${id}', '${P.zona}', 'terminada', datetime('now', '-3 hours'))`,
        );
        await sql(
          `INSERT INTO viajes (operacion_id, estado, ultimo_actor, ultima_clave, origen_lat, origen_lng, origen_direccion,
             destino_lat, destino_lng, destino_direccion, pin_recogida, total_final_centavos, terminado_en)
           VALUES ('${op}', 'terminado', 'conductor', 'k', ${P.lat}, ${P.lng}, 'Origen', ${P.lat}, ${P.lng}, 'Destino', '1234',
             ${Math.round((comision / viajes) * (100 / 15))}, datetime('now', '-2 hours'))`,
        );
      }
      if (comision) await libro(id, P.pais, -comision, 'comision_conductor:captura');
    }
  }
  const sesionSocio = (
    await pedir('POST', '/datos/cuentas/entrar', {
      correo: `socio-r-${idioma}-${marca}@recorrido.test`,
      clave: DATOS.clave,
    })
  ).token;
  return { P, socioId, sesionSocio };
}

async function contexto(P, token, idioma, alto = 1000) {
  const ctx = await navegador.newContext({
    baseURL: URL,
    viewport: { width: 1440, height: alto },
    deviceScaleFactor: 1,
    locale: P.locale,
  });
  await ctx.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
  await ctx.addCookies([
    { name: 'tumbite_sesion', value: token, domain: 'localhost', path: '/', httpOnly: true },
  ]);
  const p = await ctx.newPage();
  p.on('console', (m) => {
    if (m.type() === 'error' && !/Failed to load resource/.test(m.text()))
      fallos.push(`${idioma} consola: ${m.text()}`);
  });
  p.on('pageerror', (e) => fallos.push(`${idioma} página: ${e.message}`));
  return { ctx, p };
}

const foto = (nombre, idioma) => join(ENTREGA, `flota-${nombre}-${idioma}.png`);

try {
  encender();
  await esperarServidor();
  const reg = await pedir('POST', '/datos/cuentas/registro', {
    nombre: 'Soporte Divoox',
    correo: DATOS.correoEquipo,
    clave: DATOS.clave,
    rol: 'cliente',
    idioma: 'es',
  }).catch(() => null);
  if (reg) await pedir('POST', '/datos/cuentas/hacer-admin', { semilla: DATOS.semilla }, reg.token);
  const admin = (
    await pedir('POST', '/datos/cuentas/entrar', { correo: DATOS.correoEquipo, clave: DATOS.clave })
  ).token;
  const ruta = (await pedir('GET', '/datos/admin/ruta', undefined, admin)).ruta;
  navegador = await chromium.launch(process.env.CANAL ? { channel: process.env.CANAL } : {});

  for (const idioma of ['es', 'en']) {
    const { P, sesionSocio } = await armar(idioma, admin);

    // ───────── Superadmin: la ficha del socio → «Agregar conductores» → la lista pegada.
    // Ventana alta: la tarjeta entera cabe sin desplazar y la barra de arriba no la tapa.
    const { ctx, p } = await contexto(P, admin, idioma, 2400);
    await p.goto(`/panel/${ruta}/referrals`);
    const fila = p.getByTestId('socios-flota-tabla').locator('tr', { hasText: P.socio });
    await fila.waitFor({ timeout: 60_000 });
    await fila.getByRole('button').click();
    await p.getByRole('button', { name: P.agregar }).click();
    const caja = p.getByTestId('flota-agregar');
    await caja.getByLabel(P.pegar).fill(P.lista);
    await caja.getByRole('button', { name: P.buscarLista }).click();
    await caja.getByTestId('flota-linea-3').waitFor({ timeout: 30_000 });
    // Cada línea deja de decir «Buscando…» cuando llega su respuesta.
    await p.waitForFunction(
      () =>
        [...globalThis.document.querySelectorAll('[data-testid^="flota-linea-"]')].every(
          (l) => !l.textContent?.includes('…'),
        ),
      undefined,
      { timeout: 30_000 },
    );
    await espera(800);
    await caja.scrollIntoViewIfNeeded();
    await caja.screenshot({ path: foto('agregar-lista', idioma) });
    // Elige a la segunda persona de la lista (la que no estaba en ninguna flota) y la agrega.
    await caja.getByTestId('flota-linea-1').getByRole('button', { name: P.agregarA }).click();
    await caja.getByRole('status').waitFor({ timeout: 30_000 });
    await espera(800);
    await caja.screenshot({ path: foto('agregado', idioma) });
    if (!/5[.,]00/.test((await caja.getByRole('status').textContent()) ?? ''))
      fallos.push(`${idioma}: el aviso del alta no dice el regalo que quedó en cero`);

    // ───────── Configuración: el interruptor nace apagado.
    await p.goto(`/panel/${ruta}/configuration`);
    const interruptor = p.getByTestId('flota-cobro-semanal');
    await interruptor.waitFor({ timeout: 60_000 });
    if (await interruptor.getByRole('checkbox').isChecked())
      fallos.push(`${idioma}: el cobro semanal no nació apagado`);
    await interruptor.scrollIntoViewIfNeeded();
    await espera(500);
    await interruptor.screenshot({ path: foto('cobro-semanal', idioma) });
    await ctx.close();

    // ───────── El socio: «Mi flota» con el dinero de la semana (interruptor apagado y encendido).
    for (const encendido of [false, true]) {
      await pedir('PUT', '/datos/admin/flota-cobro-semanal', { encendido }, admin);
      const s = await contexto(P, sesionSocio, idioma);
      await s.p.route('**/datos/socio-flota/mi-flota', async (r) => {
        const resp = await r.fetch();
        const cuerpo = await resp.json();
        cuerpo.socio.enlace = `https://divoox.com/join/${cuerpo.socio.codigo}`;
        await r.fulfill({ response: resp, json: cuerpo });
      });
      await s.p.goto('/panel/fleet');
      await s.p
        .getByTestId('mi-flota-tabla')
        .waitFor({ timeout: 60_000 })
        .catch(async (x) => {
          await s.p.screenshot({ path: join(DIR, `fallo-flota-regimen-${idioma}.png`) });
          throw x;
        });
      await espera(1_200);
      const tabla = (await s.p.getByTestId('mi-flota-tabla').textContent()) ?? '';
      if (!/50[.,]00/.test(tabla)) fallos.push(`${idioma}: «Mi flota» no muestra el tope`);
      await s.p.screenshot({
        path: foto(encendido ? 'mi-flota-cobro-encendido' : 'mi-flota', idioma),
        fullPage: true,
      });
      await s.ctx.close();
    }
    await pedir('PUT', '/datos/admin/flota-cobro-semanal', { encendido: false }, admin);
  }
} finally {
  await navegador?.close();
  apagar();
}
if (fallos.length) {
  console.error(`capturas-flota-regimen: ${fallos.length} fallo(s):\n- ${fallos.join('\n- ')}`);
  process.exit(1);
}
console.log(`capturas de la flota listas en ${ENTREGA}`);
