// Capturas REALES del viaje directo con el código del conductor para Docs (C-VIAJE-DIRECTO, 17 dic
// 2026) — todos los países. Contra el servidor LOCAL del recorrido (.recorrido, armado con
// scripts/recorrido/preparar.mjs y encendido en el puerto 8790), con las apps web reales del pasajero
// (/app) y del Driver (/driver). NO toca el sitio de pruebas ni las cuentas demo.
//
// Por idioma (español en El Vigía, inglés en Novi; C-CAPTURAS-POR-IDIOMA):
//   pasajero-fila      «¿Ya estás con tu conductor?» en el formulario de Moto, con el precio;
//   pasajero-confirmar la hoja con el código escrito y la tarjeta del conductor hallado;
//   pasajero-elegido   «Directo a» ya elegido, antes de pedir;
//   driver-codigo      Driver → Cuenta → «Mi código para pasajeros» (número grande y QR);
//   driver-oferta      la oferta «Viaje directo: Laura» que le llega solo a él.
// Datos neutros: el código 0428 (VE-ELV-000428 / US-NOV-000428), José Rojas y Laura Pérez en
// español; Mike Brown y Laura Smith en inglés.
// Guarda las originales en docs/capturas/viaje-directo/<nombre>-<es|en>.png y su versión liviana en
// docs/capturas-almacen/recorrido-viaje-directo-<nombre>-<es|en>.webp (C-CAPTURAS-ALMACEN).
// Uso: node scripts/recorrido/capturas-viaje-directo.mjs   (SOLO_IDIOMA=es|en para un solo idioma)
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, devices } from '@playwright/test';

const RAIZ = join(import.meta.dirname, '..', '..');
const DATOS = JSON.parse(readFileSync(join(RAIZ, '.recorrido', 'datos.json'), 'utf8'));
const URL = DATOS.url;
const SECRETO = DATOS.relojSecreto;
const SALIDA = join(RAIZ, 'docs', 'capturas', 'viaje-directo');
// C-CAPTURAS-ALMACEN: fuera del paquete del sitio (C-PAQUETE-DIETA); se suben al almacén con
// scripts/docs/subir-capturas-almacen.mjs ANTES de publicar, y el servidor las sirve en /docs/.
const DOCS = join(RAIZ, 'docs', 'capturas-almacen');
mkdirSync(SALIDA, { recursive: true });

const LUGARES = {
  es: {
    zona: 'VE-MER-ELVIGIA',
    tz: 'America/Caracas',
    locale: 'es-VE',
    codigo: 'VE-ELV-000428',
    casa: { lat: 8.6219, lng: -71.6506, direccion: 'Plaza Bolívar de El Vigía' },
    destino: { lat: 8.624, lng: -71.672, direccion: 'Aeropuerto de El Vigía' },
    cliente: 'Laura Pérez',
    conductor: 'José Rojas',
    color: 'Negro',
    lugar: ['VE', 'Mérida', 'El Vigía', 've-mer-el-vigia'],
  },
  en: {
    zona: 'US-MI-NOVI',
    tz: 'America/Detroit',
    locale: 'en-US',
    codigo: 'US-NOV-000428',
    casa: { lat: 42.4806, lng: -83.4755, direccion: 'Novi Town Center, Novi, MI' },
    destino: { lat: 42.4915, lng: -83.4706, direccion: 'Twelve Oaks Mall, Novi, MI' },
    cliente: 'Laura Smith',
    conductor: 'Mike Brown',
    color: 'Black',
    lugar: ['US', 'MI', 'Novi', 'us-mi-novi'],
  },
};

let ip = 0;
async function pedir(metodo, ruta, cuerpo, token, extra = {}) {
  const r = await fetch(`${URL}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': 'application/json',
      'cf-connecting-ip': `10.82.${Math.floor(++ip / 250) % 250}.${ip % 250}`,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...extra,
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${metodo} ${ruta}: ${r.status} ${d.error ?? ''}`);
  return d;
}
const interno = (ruta, cuerpo = {}) =>
  pedir('POST', `/datos/interno/diagnostico/${ruta}`, cuerpo, undefined, {
    'x-reloj-secreto': SECRETO,
  });
const sql = (q) => interno('sql', { sql: q });
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const txt = (s) => String(s).replace(/'/g, "''");
const huella = (t) => createHash('sha256').update(t).digest('hex');

// Pasajero y mototaxista de prueba ya armados en El Vigía (con su ciudad y su vehículo).
// YA_ARMADO=1 la salta cuando otra pasada de este guion ya los dejó listos (evita el freno de intentos).
if (process.env.YA_ARMADO !== '1')
  execFileSync('node', ['scripts/staging/probar-moto-venezuela.mjs'], {
    cwd: RAIZ,
    env: { ...process.env, URL_PRUEBAS: URL, RELOJ_SECRETO: SECRETO, CIUDAD_VE: 'el-vigia' },
    stdio: ['ignore', 'ignore', 'inherit'],
  });

const navegador = await chromium.launch();

function webp(nombre, idioma) {
  execFileSync('cwebp', [
    '-quiet',
    '-q',
    '82',
    '-resize',
    '540',
    '0',
    join(SALIDA, `${nombre}-${idioma}.png`),
    '-o',
    join(DOCS, `recorrido-viaje-directo-${nombre}-${idioma}.webp`),
  ]);
}

/** Novi abierta para Moto en ESTE servidor local (solo para las fotos en inglés). */
async function abrirNovi(L) {
  await sql(
    `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
     VALUES ('${L.zona}', 'Novi', 'US', 'USD', '${L.tz}', ${L.casa.lat}, ${L.casa.lng}, 15, 1)`,
  );
  await sql(`UPDATE servicios SET estado = 'disponible' WHERE id = 'moto'`);
  await sql(
    `INSERT INTO servicios_zona (servicio_id, zona_id, estado) VALUES ('moto', '${L.zona}', 'disponible')
     ON CONFLICT DO UPDATE SET estado = 'disponible'`,
  );
  await sql(
    `INSERT INTO tarifas_viaje (id, servicio_id, zona_id, moneda, base, por_km, por_minuto, minimo,
       espera_gratis_s, por_minuto_espera, cancelacion_gratis_s, cargo_cancelacion, cargo_no_se_presento,
       tope_dinamico_pb, redondeo, de_prueba, motivo)
     SELECT 'zz-directo-t-moto', 'moto', '${L.zona}', 'USD', 250, 110, 30, 800, 300, 30, 120, 300, 400, 10000, 1, 0,
            'Tarifa de las capturas del viaje directo (servidor local)'
      WHERE NOT EXISTS (SELECT 1 FROM tarifas_viaje WHERE servicio_id = 'moto' AND zona_id = '${L.zona}' AND activa = 1)`,
  );
}

async function correr(idioma) {
  const L = idioma === 'en' ? LUGARES.en : LUGARES.es;
  const en = idioma === 'en';
  const a = await interno('moto-ve/armar');
  const cliente = { token: a.tokens.cliente, id: a.ids.cliente };
  const conductor = { token: a.tokens.conductor, id: a.ids.conductor };
  for (const t of [cliente.token, conductor.token])
    await sql(
      `UPDATE sesiones SET expira_en = datetime('now', '+60 minutes') WHERE id = '${huella(t)}'`,
    );
  if (en) await abrirNovi(L);
  // Empezar limpio: sin topes del viaje directo ni confianza de antes.
  await sql(
    `DELETE FROM viajes_directos WHERE cliente_id = '${cliente.id}' OR conductor_id = '${conductor.id}'`,
  );
  await sql(`DELETE FROM conductores_confianza WHERE cliente_id = '${cliente.id}'`);
  await sql(
    `UPDATE usuarios SET idioma = '${idioma}' WHERE id IN ('${cliente.id}', '${conductor.id}')`,
  );
  // Las dos cuentas con su ciudad ya elegida (si no, la app pide «¿Dónde vives?» primero).
  const [pais, estado, ciudad, lugarId] = L.lugar;
  await sql(
    `UPDATE usuarios SET telefono_verificado_en = datetime('now'), zona_id = '${L.zona}',
       lugar_pais = '${pais}', lugar_estado = '${txt(estado)}', lugar_ciudad = '${txt(ciudad)}', lugar_id = '${lugarId}',
       lugar_lat = ${L.casa.lat}, lugar_lng = ${L.casa.lng}, lugar_en = datetime('now')
     WHERE id IN ('${cliente.id}', '${conductor.id}')`,
  );
  await sql(`UPDATE usuarios SET nombre = '${txt(L.cliente)}' WHERE id = '${cliente.id}'`);
  await sql(`UPDATE usuarios SET nombre = '${txt(L.conductor)}' WHERE id = '${conductor.id}'`);
  await sql(`UPDATE vehiculos SET color = '${L.color}' WHERE conductor_id = '${conductor.id}'`);
  // El conductor con su verificación aprobada (si no, Driver abre primero «Verificamos tus documentos»).
  await sql(
    `INSERT INTO kyc (usuario_id, estado, doc_tipo, doc_frente, selfie, enviado_en, revisado_en, revisado_por)
     VALUES ('${conductor.id}', 'aprobado', 'identificacion', 'zz', 'zz', datetime('now'), datetime('now'), '${a.ids.equipo ?? conductor.id}')
     ON CONFLICT(usuario_id) DO UPDATE SET estado = 'aprobado', selfie = 'zz', revisado_en = datetime('now')`,
  );
  // Y el aviso de la revisión de documentos ya contestado (si no, Driver lo muestra antes que el menú).
  await sql(
    `INSERT INTO verificacion_permiso_ia (conductor_id, acepto, texto_version)
     VALUES ('${conductor.id}', 0, 'aviso-2026-12-10/web')
     ON CONFLICT(conductor_id) DO UPDATE SET texto_version = 'aviso-2026-12-10/web'`,
  );
  // La tarifa de la ciudad como la ve el público (sin el rótulo «Precio de prueba»; solo en esta base local).
  await sql(`UPDATE tarifas_viaje SET de_prueba = 0 WHERE zona_id = '${L.zona}' AND activa = 1`);
  // El código 0428 es de ESTE conductor (en esta base local).
  await sql(
    `UPDATE repartidores SET codigo = NULL WHERE codigo LIKE '%-000428' AND usuario_id <> '${conductor.id}'`,
  );
  await sql(`UPDATE repartidores SET codigo = '${L.codigo}' WHERE usuario_id = '${conductor.id}'`);

  // El mototaxista conectado en la misma recogida que el pasajero.
  const conectar = async () => {
    await sql(`DELETE FROM conductor_ocupacion WHERE conductor_id = '${conductor.id}'`);
    await sql(
      `UPDATE repartidores SET lat = ${L.casa.lat}, lng = ${L.casa.lng}, ubicacion_en = datetime('now'),
         pausado = 0, conectado = 1, zona_id = '${L.zona}' WHERE usuario_id = '${conductor.id}'`,
    );
  };
  await conectar();

  const borrador = JSON.stringify({
    recogida: L.casa.direccion,
    recogidaLat: String(L.casa.lat),
    recogidaLng: String(L.casa.lng),
    destino: L.destino.direccion,
    destinoLat: String(L.destino.lat),
    destinoLng: String(L.destino.lng),
    metodo: 'efectivo',
  });
  const ctx = await navegador.newContext({
    ...devices['Pixel 7'],
    baseURL: URL,
    locale: L.locale,
    timezoneId: L.tz,
    geolocation: { latitude: L.casa.lat, longitude: L.casa.lng },
    permissions: ['geolocation'],
  });
  await ctx.addInitScript(
    ([pase, u, i, b]) => {
      localStorage.setItem('tumbite.idioma', i);
      localStorage.setItem('tumbite.sesion', pase);
      localStorage.setItem(`divoox.permisos.${u}`, '1');
      localStorage.setItem(`tumbite.borrador.moto.${u}`, b);
      // Sin la franja «Ábrelo en la app» de la web: en el celular no existe.
      sessionStorage.setItem('divoox-abrir-app-cerrado', '1');
    },
    [cliente.token, cliente.id, idioma, borrador],
  );
  const c = await ctx.newPage();
  const errores = [];
  c.on('pageerror', (e) => errores.push(String(e)));
  const foto = async (nombre, pagina = c) => {
    await pagina.screenshot({ path: join(SALIDA, `${nombre}-${idioma}.png`) });
    webp(nombre, idioma);
  };

  // ───────── pasajero-fila: «¿Ya estás con tu conductor?» en el formulario, con el precio
  await conectar();
  await c.goto('/app/ride?servicio=moto');
  await c
    .getByTestId('moto-precio')
    .waitFor({ timeout: 60_000 })
    .catch(async (x) => {
      await c.screenshot({ path: join(SALIDA, `fallo-precio-${idioma}.png`), fullPage: true });
      throw x;
    });
  const fila = c.getByTestId('pedir-directo');
  await fila.waitFor({ timeout: 30_000 }).catch(async (x) => {
    await c.screenshot({ path: join(SALIDA, `fallo-fila-${idioma}.png`), fullPage: true });
    throw x;
  });
  await fila.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await espera(900);
  await foto('pasajero-fila');

  // ───────── pasajero-confirmar: escribe 0428 y aparece la tarjeta del conductor
  await fila.evaluate((e) => e.click());
  await c.getByTestId('directo-codigo').waitFor({ timeout: 20_000 });
  await c.getByTestId('directo-codigo').fill('0428');
  await conectar();
  await c.getByTestId('directo-buscar').click();
  await c
    .getByTestId('directo-hallado')
    .waitFor({ timeout: 30_000 })
    .catch(async (x) => {
      await c.screenshot({ path: join(SALIDA, `fallo-hallado-${idioma}.png`) });
      throw x;
    });
  await espera(1_200);
  await foto('pasajero-confirmar');

  // ───────── pasajero-elegido: «Directo a José» antes de pedir
  await c.getByTestId('directo-confirmar').click();
  const elegido = c.getByTestId('directo-elegido');
  await elegido.waitFor({ timeout: 20_000 });
  await elegido.evaluate((e) => e.scrollIntoView({ block: 'center' }));
  await espera(900);
  await foto('pasajero-elegido');
  if (errores.length) console.warn(`${idioma}: errores en la página del pasajero:`, errores);

  // ───────── Driver: Mi código para pasajeros
  const dctx = await navegador.newContext({
    ...devices['Pixel 7'],
    baseURL: URL,
    locale: L.locale,
    timezoneId: L.tz,
    geolocation: { latitude: L.casa.lat, longitude: L.casa.lng },
    permissions: ['geolocation'],
  });
  await dctx.addInitScript(
    ([pase, u, i]) => {
      localStorage.setItem('tumbite.idioma', i);
      localStorage.setItem('tumbite.sesion', pase);
      localStorage.setItem(`divoox.permisos.${u}`, '1');
      sessionStorage.setItem('divoox-abrir-app-cerrado', '1');
      // Sin el aviso «Baja la app Divoox Driver» de la web.
      localStorage.setItem('divoox.bajar-app-cerrado', String(Date.now()));
    },
    [conductor.token, conductor.id, idioma],
  );
  const d = await dctx.newPage();
  await d.goto('/driver/');
  // La pestaña «Cuenta» de abajo (el rediseño de Driver) lleva a «Mi código para pasajeros».
  await d
    .getByText(en ? 'Account' : 'Cuenta', { exact: true })
    .last()
    .click({ timeout: 60_000 })
    .catch(async (x) => {
      await d.screenshot({ path: join(SALIDA, `fallo-driver-${idioma}.png`) });
      throw x;
    });
  await d.getByTestId('cuenta-mi-codigo').click({ timeout: 30_000 });
  await d.getByTestId('mi-codigo-numero').waitFor({ timeout: 30_000 });
  await espera(1_200);
  await foto('driver-codigo', d);

  // ───────── Driver: la oferta «Viaje directo» que le llega solo a él
  await conectar();
  const cot = await pedir(
    'POST',
    '/datos/viajes/cotizar',
    { servicio: 'moto', origen: { ...L.casa }, destino: { ...L.destino } },
    cliente.token,
  ).catch((e) => ({ error: String(e) }));
  if (cot.cotizacion) {
    const v = await pedir(
      'POST',
      '/datos/viajes',
      { cotizacionId: cot.cotizacion.id, metodoPago: 'efectivo', directo: '0428' },
      cliente.token,
      { 'idempotency-key': `capturas-directo-${idioma}-${Date.now().toString(36)}` },
    ).catch((e) => ({ error: String(e) }));
    if (v.viaje) {
      await d.goto('/driver/');
      const oferta = d.getByTestId('oferta-cliente-fijo');
      if (
        await oferta.waitFor({ timeout: 45_000 }).then(
          () => true,
          () => false,
        )
      ) {
        await espera(1_000);
        await foto('driver-oferta', d);
      } else console.warn(`${idioma}: la oferta directa no llegó al Driver; falta driver-oferta`);
      await pedir('POST', `/datos/viajes/${v.viaje.id}/cancelar`, {}, cliente.token, {
        'idempotency-key': `capturas-directo-fin-${idioma}-${Date.now().toString(36)}`,
      }).catch(() => null);
    } else console.warn(`${idioma}: no se pudo pedir el viaje directo:`, v.error);
  } else console.warn(`${idioma}: no se pudo cotizar para la oferta:`, cot.error);
  await dctx.close();
  await ctx.close();
}

const SOLO = process.env.SOLO_IDIOMA;
try {
  if (SOLO !== 'en') await correr('es');
  if (SOLO !== 'es') await correr('en');
} finally {
  await sql(
    "UPDATE servicios_zona SET estado = 'proximamente' WHERE servicio_id IN ('moto', 'carro') AND zona_id IN (SELECT id FROM zonas WHERE pais = 'US')",
  ).catch(() => null);
  await sql(
    "UPDATE servicios SET estado = 'proximamente' WHERE id IN ('moto', 'carro') AND NOT EXISTS (SELECT 1 FROM servicios_zona z WHERE z.servicio_id = servicios.id AND z.estado = 'disponible')",
  ).catch(() => null);
  await navegador.close();
}
console.log('capturas del viaje directo listas en docs/capturas/viaje-directo/');
