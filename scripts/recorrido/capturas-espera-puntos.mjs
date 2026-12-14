// Capturas REALES de «Espera con puntos» (C-ESPERA-PUNTOS, 13 dic 2026) — Venezuela (viajes en
// dólares con «Servicio Divoox»). Contra el servidor LOCAL del recorrido (.recorrido, armado con
// scripts/recorrido/preparar.mjs y encendido con wrangler dev), con la app web real del cliente en un
// teléfono de 375 px de ancho. Toma, en español y en inglés:
//   - puntos-confirmar: la confirmación del viaje con Viaje, Servicio Divoox, «Tus puntos pagan el
//     servicio», Pagas y la tarjeta verde con los puntos que quedan;
//   - puntos-espera: el conductor en camino con el reloj, la tarjeta «Cobra por esperar» y el contador
//     hacia el dólar (decisión final de Richard, 14 dic 2026: lleva 12 minutos y 20 segundos, y había
//     juntado 35 minutos antes: «Llevas 37 minutos = $0.74. Te faltan 13 minutos para tu primer dólar»);
//   - puntos-poco y puntos-agotada: el aviso de que queda poco del monto del mes de la ciudad y la
//     tarjeta de que ya se agotó (C-COBRA-PRESUPUESTO);
//   - puntos-no-te-vayas: la ventana «¡Ya casi! No te vayas» al tocar «Cancelar» con el conductor en camino;
//   - puntos-dolar: la tarjeta «¡Ganaste 1 dólar por esperar!» que sale una vez al abrir la app (C-COBRA-DOLAR).
// El saldo de la persona de prueba se siembra en la base LOCAL con movimientos «ganados»; antes de
// cada pasada se vacía su libro (en la base local se quitan y se vuelven a poner los candados que lo
// hacen inmutable, para que las dos pasadas muestren los mismos números). El viaje que se pide en cada pasada se cancela al
// final: sus puntos vuelven solos.
// C-CAPTURAS-POR-IDIOMA: la pasada en inglés no muestra bolívares (la tasa del día se quita de la
// respuesta de la cotización, como se ve en una ciudad que solo cobra en dólares) ni ciudad.
// C-DOCS-SIN-DATOS-REALES: ciudad y direcciones neutras.
// Guarda las originales en docs/capturas/recorrido/puntos-*-<es|en>.png y las WebP en
// docs/capturas-almacen/recorrido-puntos-*-<es|en>.webp (C-CAPTURAS-ALMACEN; se suben con scripts/docs/subir-capturas-almacen.mjs).
// Uso: node scripts/recorrido/capturas-espera-puntos.mjs
import { createHash, randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { ciudadNeutra } from './neutro.mjs';
import { SQL_TASA_EJEMPLO } from './tasaEjemplo.mjs';

const RAIZ = join(import.meta.dirname, '..', '..');
const DATOS = JSON.parse(readFileSync(join(RAIZ, '.recorrido', 'datos.json'), 'utf8'));
const URL = DATOS.url;
const SECRETO = DATOS.relojSecreto;
const SALIDA = join(RAIZ, 'docs', 'capturas', 'recorrido');
const PUBLICAS = join(RAIZ, 'docs', 'capturas-almacen');
mkdirSync(SALIDA, { recursive: true });
const ZONA = 'VE-MER-ELVIGIA';
const ORIGEN = { lat: 8.6219, lng: -71.6506, direccion: 'Plaza Central' };
const DESTINO = { lat: 8.6105, lng: -71.6672, direccion: 'Avenida Principal 12' };
const IDS = { cliente: 'zz-mtve-c', conductor: 'zz-mtve-k', equipo: 'zz-mtve-a' };
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

let ip = 0;
async function pedir(metodo, ruta, cuerpo, token, extra = {}) {
  const r = await fetch(`${URL}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': 'application/json',
      'cf-connecting-ip': `10.79.${Math.floor(++ip / 250) % 250}.${ip % 250}`,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...extra,
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${metodo} ${ruta}: ${r.status} ${d.error ?? ''}`);
  return d;
}
const sql = (q) =>
  pedir('POST', '/datos/interno/diagnostico/sql', { sql: q }, undefined, {
    'x-reloj-secreto': SECRETO,
  });
const sesion = async (id) => {
  const token = randomBytes(24).toString('hex');
  await sql(
    `INSERT INTO sesiones (id, usuario_id, expira_en) VALUES ('${createHash('sha256').update(token).digest('hex')}', '${id}', datetime('now', '+90 minutes'))`,
  );
  return token;
};

// 1. El guion de punta a punta deja a las cuentas de prueba listas en la ciudad de las fotos.
execFileSync('node', ['scripts/staging/probar-moto-venezuela.mjs'], {
  cwd: RAIZ,
  env: { ...process.env, URL_PRUEBAS: URL, RELOJ_SECRETO: SECRETO, CIUDAD_VE: 'el-vigia' },
  stdio: ['ignore', 'ignore', 'inherit'],
});
const tokens = {
  cliente: await sesion(IDS.cliente),
  equipo: await sesion(IDS.equipo),
  conductor: await sesion(IDS.conductor),
};
await sql(SQL_TASA_EJEMPLO);
await sql(`UPDATE tarifas_viaje SET de_prueba = 0 WHERE zona_id = '${ZONA}' AND activa = 1`);
await sql(
  `UPDATE usuarios SET telefono_verificado_en = datetime('now'), zona_id = '${ZONA}',
     lugar_pais = 'VE', lugar_estado = 'Mérida', lugar_ciudad = 'El Vigía', lugar_id = 've-mer-el-vigia',
     lugar_lat = ${ORIGEN.lat}, lugar_lng = ${ORIGEN.lng}, lugar_en = datetime('now')
   WHERE id = '${IDS.cliente}'`,
);
// El conductor de prueba acepta por la API cuando el guion lo pide (nunca solo).
// Como queda en Venezuela: el Servicio Divoox lo paga el pasajero.
await pedir(
  'PUT',
  '/datos/admin/finanzas/quien-paga',
  { pais: 'VE', valor: 'cliente' },
  tokens.equipo,
);
// C-COBRA-PRESUPUESTO: la ciudad dejó Servicio Divoox en los últimos 30 días (un viaje terminado de
// la ciudad, en la base LOCAL, lleva un servicio grande): así tiene de dónde pagar la espera.
const deLaCiudad = (
  await sql(
    `SELECT v.operacion_id AS id FROM viajes v JOIN cotizaciones_viaje q ON q.id = v.cotizacion_id
      WHERE q.zona_id = '${ZONA}' AND q.moneda = 'USD' AND v.estado = 'terminado'
        AND v.terminado_en >= datetime('now', '-30 days') LIMIT 1`,
  )
).results?.[0]?.id;
if (!deLaCiudad) throw new Error('no hay un viaje terminado de la ciudad para el monto del mes');
await sql(
  `UPDATE cotizaciones_viaje SET desglose_json = json_set(desglose_json, '$.tarifaServicio', 1000000)
    WHERE id = (SELECT cotizacion_id FROM viajes WHERE operacion_id = '${deLaCiudad}')`,
);
const montoDelMes = async () =>
  Math.floor(
    Number(
      (
        await sql(
          `SELECT COALESCE(SUM(MAX(0, COALESCE(CAST(json_extract(q.desglose_json, '$.tarifaServicio') AS INTEGER), 0))), 0) AS c
             FROM viajes v JOIN cotizaciones_viaje q ON q.id = v.cotizacion_id
            WHERE q.zona_id = '${ZONA}' AND q.moneda = 'USD' AND v.estado = 'terminado'
              AND v.terminado_en >= datetime('now', '-30 days')`,
        )
      ).results[0].c,
    ) / 2,
  );
const candados = (
  await sql(
    "SELECT name, sql FROM sqlite_master WHERE type = 'trigger' AND tbl_name = 'espera_puntos'",
  )
).results;
let sello = 0;
/** Vacía el libro de la prueba (solo en la base local) y siembra `minutos` ganados antes. */
async function libroDesde(minutos) {
  for (const t of candados) await sql(`DROP TRIGGER IF EXISTS ${t.name}`);
  await sql(
    `DELETE FROM espera_puntos WHERE cliente_id = '${IDS.cliente}' OR motivo = 'captura-ciudad'`,
  );
  for (const t of candados) await sql(t.sql);
  await sumar(minutos);
}
/** Suma `minutos` ganados de viajes anteriores (de a 10, el tope de un viaje), a 2 centavos. */
async function sumar(minutos) {
  for (let quedan = minutos; quedan > 0; quedan -= 10) {
    const m = Math.min(10, quedan);
    const id = `cap-${Date.now().toString(36)}-${++sello}`;
    await sql(
      `INSERT INTO espera_puntos (id, cliente_id, tipo, puntos, segundos, monto_centavos, referencia, motivo)
       VALUES ('${id}', '${IDS.cliente}', 'ganados', ${m}, ${600 + m * 60}, ${m * 2}, 'ganados:${id}', 'captura')`,
    );
  }
}
/** Lo usado este mes en la ciudad (en otra cuenta), para ver «queda poco» y «agotada». */
async function usadoEnLaCiudad(centavos) {
  const id = `cap-ciudad-${Date.now().toString(36)}-${++sello}`;
  await sql(
    `INSERT INTO espera_puntos (id, cliente_id, operacion_id, tipo, puntos, monto_centavos, referencia, motivo)
     VALUES ('${id}', '${IDS.equipo}', '${deLaCiudad}', 'ganados', 10, ${centavos}, 'ganados:${id}', 'captura-ciudad')`,
  );
}
const cancelarColgado = async () => {
  const v = (await pedir('GET', '/datos/viajes/actual', undefined, tokens.cliente)).viaje;
  if (v)
    await pedir('POST', `/datos/viajes/${v.id}/cancelar`, {}, tokens.cliente, {
      'idempotency-key': `capturas-puntos-cancelar-${Date.now().toString(36)}`,
    });
};

const navegador = await chromium.launch();
const telefono = async (idioma) => {
  // Un teléfono de 375 px (el ancho de referencia de Richard para revisar pantallas).
  const ctx = await navegador.newContext({
    viewport: { width: 375, height: 812 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    baseURL: URL,
    locale: idioma === 'en' ? 'en-US' : 'es-VE',
    geolocation: { latitude: ORIGEN.lat, longitude: ORIGEN.lng },
    permissions: ['geolocation'],
  });
  await ctx.addInitScript(
    ([pase, u, i, b]) => {
      localStorage.setItem('tumbite.idioma', i);
      localStorage.setItem('tumbite.sesion', pase);
      localStorage.setItem(`divoox.permisos.${u}`, '1');
      localStorage.setItem(`tumbite.borrador.moto.${u}`, b);
    },
    [
      tokens.cliente,
      IDS.cliente,
      idioma,
      JSON.stringify({
        recogida: ORIGEN.direccion,
        recogidaLat: String(ORIGEN.lat),
        recogidaLng: String(ORIGEN.lng),
        destino: DESTINO.direccion,
        destinoLat: String(DESTINO.lat),
        destinoLng: String(DESTINO.lng),
      }),
    ],
  );
  if (idioma === 'en')
    // En inglés, como en una ciudad que solo cobra en dólares: sin la tasa del bolívar.
    await ctx.route('**/datos/viajes/cotizar', async (ruta) => {
      const r = await ruta.fetch();
      const d = await r.json();
      if (d?.cotizacion) d.cotizacion.tasaLocal = null;
      await ruta.fulfill({ response: r, json: d });
    });
  return ctx;
};
const fotos = [];
const guardar = (nombre, idioma) => {
  const archivo = join(SALIDA, `puntos-${nombre}-${idioma}.png`);
  fotos.push({ archivo, publica: join(PUBLICAS, `recorrido-puntos-${nombre}-${idioma}.webp`) });
  return archivo;
};
async function recorte(p, nombre, idioma, l, margen = 16, abajo = 4) {
  await l.scrollIntoViewIfNeeded();
  await espera(500);
  const r = await l.evaluate((x) => {
    const c = x.getBoundingClientRect();
    return { y: c.top + globalThis.scrollY, alto: c.height };
  });
  await p.screenshot({
    path: guardar(nombre, idioma),
    fullPage: true,
    clip: { x: 0, y: Math.max(0, r.y - margen), width: 375, height: r.alto + margen + abajo },
  });
}

try {
  for (const idioma of ['es', 'en']) {
    const en = idioma === 'en';
    const restaurarCiudad = await ciudadNeutra(sql, ZONA, idioma);
    try {
      await cancelarColgado();
      // 35 minutos juntados en viajes anteriores (70 centavos).
      await libroDesde(35);
      // El conductor de prueba, conectado cerca (a unos 3 km), para recibir la oferta del viaje.
      const cerca = { lat: ORIGEN.lat + 0.02, lng: ORIGEN.lng + 0.01 };
      await pedir(
        'PUT',
        '/datos/conductor/preferencias',
        { servicioId: 'moto', activa: true },
        tokens.conductor,
      );
      await pedir(
        'POST',
        '/datos/repartidor/conectar',
        { conectado: true, ...cerca },
        tokens.conductor,
      );
      await pedir('POST', '/datos/repartidor/ubicacion', cerca, tokens.conductor);
      const ctx = await telefono(idioma);
      const c = await ctx.newPage();
      await c.goto('/app/ride');
      // El anuncio interno, si sale, se cierra como lo haría la persona.
      await espera(2_500);
      const cerrar = c.getByTestId('anuncio-interno-cerrar').first();
      if (await cerrar.isVisible().catch(() => false)) {
        await cerrar.evaluate((x) => x.click());
        await c
          .getByTestId('anuncio-interno')
          .waitFor({ state: 'hidden', timeout: 10_000 })
          .catch(() => null);
        await espera(800);
      }
      // 1. La confirmación: los puntos pagan el Servicio Divoox.
      const desglose = c.getByTestId('desglose-con-puntos');
      await desglose.waitFor({ timeout: 60_000 });
      await c
        .getByText(en ? 'Cash' : 'Efectivo', { exact: true })
        .first()
        .click()
        .catch(() => null);
      await espera(800);
      await recorte(c, 'confirmar', idioma, desglose);

      // 2. Se pide el viaje como lo hace la persona (pin de recogida y método de pago).
      await c.getByTestId('pedir-boton').evaluate((x) => x.click());
      await c
        .getByTestId('punto-exacto-confirmar')
        .click({ timeout: 8_000 })
        .catch(() => undefined);
      await c.getByTestId('metodo-pago').waitFor({ timeout: 30_000 });
      await espera(600);
      if (!(await c.getByTestId('pago-metodo-efectivo').isVisible()))
        await c.getByTestId('pago-saldo-usar').click();
      await c.getByTestId('pago-metodo-efectivo').click();
      await c.getByTestId('pago-solicitar').click();
      await espera(2_500);
      const viaje = (await pedir('GET', '/datos/viajes/actual', undefined, tokens.cliente)).viaje;
      if (!viaje) throw new Error('el pasajero no quedó con un viaje');
      // El conductor acepta (por la API, como en su app) y la persona lo lleva esperando 12 minutos y
      // 20 segundos: 2 minutos pagados (4 centavos). Estaba a 3 km: el tope (la llegada estimada más
      // el margen, 878 segundos) no se mete en la foto.
      let oferta = null;
      for (let i = 0; i < 15 && !oferta; i++) {
        const o = await pedir(
          'GET',
          '/datos/conductor/operaciones/ofertas',
          undefined,
          tokens.conductor,
        );
        oferta = o.ofertas?.find((x) => x.operacionId === viaje.id) ?? null;
        if (!oferta) await espera(2_000);
      }
      if (!oferta) throw new Error('la oferta no le llegó al conductor de prueba');
      await pedir(
        'POST',
        `/datos/conductor/operaciones/${viaje.id}/aceptar`,
        {},
        tokens.conductor,
        { 'idempotency-key': `capturas-puntos-aceptar-${idioma}-${Date.now().toString(36)}` },
      );
      await sql(
        `UPDATE viajes SET asignado_en = datetime('now', '-740 seconds') WHERE operacion_id = '${viaje.id}'`,
      );
      await sql(
        `UPDATE ofertas_operacion SET km = 3 WHERE operacion_id = '${viaje.id}' AND estado = 'aceptada'`,
      );
      await c.reload();
      await c.getByTestId('espera-ganando').waitFor({ timeout: 60_000 });
      await c.getByTestId('espera-contador').waitFor({ timeout: 10_000 });
      // Que se vean juntos el reloj, la tarjeta verde y el contador.
      await c.getByTestId('espera-puntos').evaluate((x) => x.scrollIntoView({ block: 'center' }));
      await espera(1_200);
      // En inglés, sin el mapa (C-CAPTURAS-POR-IDIOMA: nada de la ciudad de Venezuela): desde el reloj.
      if (en) await recorte(c, 'espera', idioma, c.getByTestId('espera-puntos'));
      else await c.screenshot({ path: guardar('espera', idioma) });

      // 3. «Cancelar» con el conductor en camino abre «¡Ya casi! No te vayas».
      await c.getByTestId('viaje-cancelar-en-camino').click();
      await c.getByTestId('ventana-no-te-vayas').waitFor({ timeout: 10_000 });
      await espera(900);
      await c.screenshot({ path: guardar('no-te-vayas', idioma) });
      await c.getByTestId('seguir-esperando').click();
      await espera(800);

      // 4. C-COBRA-PRESUPUESTO: queda poco del monto del mes de la ciudad (menos del 20 %) y, después,
      // se agota. La tarjeta lo dice.
      const tope = await montoDelMes();
      await usadoEnLaCiudad(Math.ceil(tope * 0.9));
      await c.reload();
      await c.getByTestId('espera-poco').waitFor({ timeout: 60_000 });
      await espera(900);
      await recorte(c, 'poco', idioma, c.getByTestId('espera-puntos'));
      await usadoEnLaCiudad(tope);
      await c.reload();
      await c.getByTestId('espera-agotada').waitFor({ timeout: 60_000 });
      await espera(900);
      await recorte(c, 'agotada', idioma, c.getByTestId('espera-agotada'));
      await cancelarColgado();
      await pedir(
        'POST',
        '/datos/repartidor/conectar',
        { conectado: false },
        tokens.conductor,
      ).catch(() => null);

      // 5. C-COBRA-DOLAR: con un dólar entero ganado (35 + 15 = 50 minutos), al abrir la app sale
      // una vez la tarjeta «¡Ganaste 1 dólar por esperar!».
      await sumar(15);
      const inicio = await ctx.newPage();
      await inicio.goto('/app');
      await inicio.getByTestId('cobra-dolar').waitFor({ timeout: 60_000 });
      await espera(1_200);
      await recorte(inicio, 'dolar', idioma, inicio.getByTestId('cobra-dolar'), 16, 16);
      await inicio.getByTestId('cobra-dolar-cerrar').click();
      await ctx.close();
    } finally {
      await restaurarCiudad();
    }
  }
} finally {
  await cancelarColgado().catch(() => null);
  await navegador.close();
}
// Como las demás del celular en Docs (a-docs.mjs): a 540 de ancho; la lupa usa la grande aparte.
for (const f of fotos)
  execFileSync('cwebp', ['-quiet', '-q', '82', '-resize', '540', '0', f.archivo, '-o', f.publica]);
console.log(`capturas de espera con puntos listas: ${fotos.length}`);
