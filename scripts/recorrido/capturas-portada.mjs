// Capturas REALES para la portada de divoox.com (C-PORTADA-CAMPANA, 30 nov 2026) — todos los países.
// Contra el servidor local del recorrido (.recorrido, armado con scripts/recorrido/preparar.mjs y
// encendido en el puerto 8790), con las apps web reales del pasajero y de Divoox Driver. Correr DESPUÉS
// de capturas-moto-venezuela.mjs (deja las cuentas, las ciudades y los viajes hechos).
// C-CAPTURAS-POR-IDIOMA: español en El Vigía (con la ciudad neutra), inglés en Novi, Michigan.
// Toma a tamaño de celular (Pixel 7) y guarda las originales en docs/capturas/portada/<nombre>-<idioma>.png:
//   moto, carro, envios (pedir con el precio fijo), bienvenida (el aviso de los 5 US$ con el texto
//   exacto del servidor), registro (Driver de una cuenta nueva con lo que le falta) y ganancias.
// Después: node scripts/recorrido/portada-webp.mjs (las pasa a WebP livianas en public/portada).
// Uso: node scripts/recorrido/capturas-portada.mjs
import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, devices } from '@playwright/test';
import { ciudadNeutra, mapaSinRotulos } from './neutro.mjs';
import { SQL_TASA_EJEMPLO } from './tasaEjemplo.mjs';

const RAIZ = join(import.meta.dirname, '..', '..');
const DATOS = JSON.parse(readFileSync(join(RAIZ, '.recorrido', 'datos.json'), 'utf8'));
const URL = DATOS.url;
const SECRETO = DATOS.relojSecreto;
const SALIDA = join(RAIZ, 'docs', 'capturas', 'portada');
mkdirSync(SALIDA, { recursive: true });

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
const filas = async (q) => (await sql(q)).results ?? [];
const sesion = async (id) => {
  const token = randomBytes(24).toString('hex');
  await sql(
    `INSERT INTO sesiones (id, usuario_id, expira_en) VALUES ('${createHash('sha256').update(token).digest('hex')}', '${id}', datetime('now', '+90 minutes'))`,
  );
  return token;
};
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

const LUGARES = {
  es: {
    zona: 'VE-MER-ELVIGIA',
    cliente: 'zz-mtve-c',
    conductor: 'zz-mtve-k',
    equipo: 'zz-mtve-a',
    origen: { lat: 8.6219, lng: -71.6506, direccion: 'Plaza Central' },
    destino: { lat: 8.6105, lng: -71.6672, direccion: 'Avenida Principal 12' },
    locale: 'es-VE',
    zonaHoraria: 'America/Caracas',
    paquete: 'Documentos en un sobre',
    recibe: ['Ana Gómez', '+584140000000'],
    pago: 'Efectivo',
  },
  en: {
    zona: 'US-MI-NOVI',
    cliente: 'zz-car-c',
    conductor: 'zz-car-u',
    equipo: 'zz-car-a',
    origen: { lat: 42.4915, lng: -83.4706, direccion: 'Central Plaza' },
    destino: { lat: 42.4712, lng: -83.4745, direccion: '12 Main Avenue' },
    locale: 'en-US',
    zonaHoraria: 'America/Detroit',
    paquete: 'Documents in an envelope',
    recibe: ['Alex Morgan', '+15550100134'],
    pago: 'Cash',
  },
};
const TARIFA_US = {
  base: 250,
  porKm: 110,
  porMinuto: 30,
  minimo: 800,
  esperaGratisS: 300,
  porMinutoEspera: 30,
  cancelacionGratisS: 120,
  cargoCancelacion: 300,
  cargoNoSePresento: 400,
};

const navegador = mapaSinRotulos(await chromium.launch());

async function telefono(token, id, idioma, M) {
  const ctx = await navegador.newContext({
    ...devices['Pixel 7'],
    baseURL: URL,
    locale: M.locale,
    timezoneId: M.zonaHoraria,
    geolocation: { latitude: M.origen.lat, longitude: M.origen.lng },
    permissions: ['geolocation'],
  });
  await ctx.addInitScript(
    ([pase, u, i]) => {
      localStorage.setItem('tumbite.idioma', i);
      localStorage.setItem('tumbite.sesion', pase);
      localStorage.setItem(`divoox.permisos.${u}`, '1');
    },
    [token, id, idioma],
  );
  return ctx;
}

/** Cierra lo que una cuenta real ya habría contestado (avisos del navegador, ubicación). */
async function despejar(p, en) {
  for (const texto of [en ? 'Not now' : 'Ahora no']) {
    const b = p.getByText(texto, { exact: true }).first();
    if (await b.isVisible().catch(() => false)) await b.click().catch(() => null);
  }
}

const foto = (p, nombre, idioma) => p.screenshot({ path: join(SALIDA, `${nombre}-${idioma}.png`) });

/** Estados Unidos: Carro y Envíos abiertos en Novi con su tarifa (solo en este servidor local). */
async function prepararUs(M, tokenEquipo) {
  for (const s of ['moto', 'carro', 'envios']) {
    await sql(
      `INSERT INTO servicios_zona (servicio_id, zona_id, estado) VALUES ('${s}', '${M.zona}', 'disponible')
       ON CONFLICT DO UPDATE SET estado = 'disponible'`,
    );
    const hay = await filas(
      `SELECT 1 FROM tarifas_viaje WHERE servicio_id = '${s}' AND zona_id = '${M.zona}' AND activa = 1`,
    );
    if (!hay.length)
      await pedir(
        'POST',
        '/datos/admin/viajes/tarifas',
        {
          servicio: s,
          zona: M.zona,
          tarifa: TARIFA_US,
          dePrueba: false,
          motivo: 'Tarifa de las capturas de la portada (servidor local)',
        },
        tokenEquipo,
      );
  }
  await sql(`UPDATE tarifas_viaje SET de_prueba = 0 WHERE zona_id = '${M.zona}' AND activa = 1`);
}

async function correr(idioma) {
  // eslint-disable-next-line security/detect-object-injection -- «es» o «en», de la lista fija
  const M = LUGARES[idioma];
  const en = idioma === 'en';
  const tokens = {
    cliente: await sesion(M.cliente),
    conductor: await sesion(M.conductor),
    equipo: await sesion(M.equipo),
  };
  await sql(SQL_TASA_EJEMPLO).catch(() => null);
  await sql("UPDATE servicios SET estado = 'disponible' WHERE id IN ('moto', 'carro', 'envios')");
  await sql(
    `INSERT INTO servicios_zona (servicio_id, zona_id, estado) VALUES ('envios', '${M.zona}', 'disponible')
     ON CONFLICT DO UPDATE SET estado = 'disponible'`,
  );
  if (en) await prepararUs(M, tokens.equipo);
  const restaurar = await ciudadNeutra(sql, M.zona, idioma);
  await sql(
    `UPDATE usuarios SET zona_id = '${M.zona}', telefono_verificado_en = datetime('now') WHERE id IN ('${M.cliente}', '${M.conductor}')`,
  );
  // Un viaje que otro guion dejó abierto se termina (o se cancela) antes de las fotos.
  for (const q of ['', '?servicio=envios'])
    for (let i = 0; i < 3; i++) {
      const v = (await pedir('GET', `/datos/viajes/actual${q}`, undefined, tokens.cliente)).viaje;
      if (!v) break;
      const k = { 'idempotency-key': `portada-${v.id}-${Date.now().toString(36)}` };
      if (v.estado === 'en_curso')
        await pedir(
          'POST',
          `/datos/conductor/operaciones/${v.id}/terminar`,
          {},
          tokens.conductor,
          k,
        ).catch(() => sql(`UPDATE viajes SET estado = 'cancelado' WHERE id = '${v.id}'`));
      else
        await pedir('POST', `/datos/viajes/${v.id}/cancelar`, {}, tokens.cliente, k).catch(() =>
          sql(`UPDATE viajes SET estado = 'cancelado' WHERE id = '${v.id}'`),
        );
    }
  // Un conductor conectado cerca: el pasajero ve el precio y la llegada como en la calle.
  await pedir(
    'POST',
    '/datos/repartidor/conectar',
    { conectado: true, ...M.origen },
    tokens.conductor,
  ).catch(() => null);
  await sql(
    `UPDATE repartidores SET conectado = 1, lat = ${M.origen.lat}, lng = ${M.origen.lng}, ubicacion_en = datetime('now') WHERE usuario_id = '${M.conductor}'`,
  );

  // ───────── Pasajero: Moto, Carro y Envíos con el precio fijo antes de pedir
  for (const servicio of ['moto', 'carro', 'envios']) {
    const ctx = await telefono(tokens.cliente, M.cliente, idioma, M);
    const borrador = {
      recogida: M.origen.direccion,
      recogidaLat: String(M.origen.lat),
      recogidaLng: String(M.origen.lng),
      destino: M.destino.direccion,
      destinoLat: String(M.destino.lat),
      destinoLng: String(M.destino.lng),
      metodo: 'efectivo',
      ...(servicio === 'envios'
        ? {
            paqueteDescripcion: M.paquete,
            paqueteTamano: 'sobre',
            destinatarioNombre: M.recibe[0],
            destinatarioTelefono: M.recibe[1],
            sinProhibidos: true,
            pasoEnvio: 'pagar',
          }
        : {}),
    };
    await ctx.addInitScript(
      ([llave, b]) => localStorage.setItem(llave, b),
      [`tumbite.borrador.${servicio}.${M.cliente}`, JSON.stringify(borrador)],
    );
    const p = await ctx.newPage();
    await p.goto(`/app/ride?servicio=${servicio}`);
    await despejar(p, en);
    await p
      .getByTestId('moto-precio')
      .waitFor({ timeout: 40_000 })
      .catch(async (x) => {
        await p.screenshot({
          path: join(SALIDA, `zz-fallo-${servicio}-${idioma}.png`),
          fullPage: true,
        });
        throw x;
      });
    await espera(1_500);
    await despejar(p, en);
    // El aviso «Recuperamos lo que estabas escribiendo» (el borrador que arma este guion) no es parte
    // de lo que se enseña: se esconde su cajita.
    await p
      .getByText(en ? /We restored what you were typing/ : /Recuperamos lo que estabas escribiendo/)
      .first()
      .evaluate((x) => {
        let caja = x;
        for (let i = 0; i < 6 && caja?.parentElement; i++) {
          const e = globalThis.getComputedStyle(caja);
          if (e.borderRadius !== '0px' && e.backgroundColor !== 'rgba(0, 0, 0, 0)') break;
          caja = caja.parentElement;
        }
        if (caja) caja.style.display = 'none';
      })
      .catch(() => null);
    const foco =
      servicio === 'carro' ? p.getByTestId('carro-categorias') : p.getByTestId('moto-precio');
    // Carro: desde sus categorías. Moto y Envíos: el precio abajo y, arriba, el servicio y el mapa.
    await foco
      .evaluate((x, carro) => {
        if (carro) {
          x.scrollIntoView({ block: 'start' });
          globalThis.scrollBy(0, -140);
        } else {
          globalThis.scrollTo(0, 0);
          const r = x.getBoundingClientRect();
          if (r.bottom > globalThis.innerHeight - 90)
            globalThis.scrollBy(0, r.bottom - globalThis.innerHeight + 90);
        }
      }, servicio === 'carro')
      .catch(() => null);
    await espera(800);
    await foto(p, servicio, idioma);
    await ctx.close();
  }

  // ───────── Bienvenida: el aviso de los 5 US$ con el texto exacto que manda el servidor
  // (saldoRegalos.ts, tipo «bienvenida», 30 días de vigencia).
  const vence = new Date(Date.now() + 30 * 864e5);
  const venceEs = new Intl.DateTimeFormat('es', {
    day: 'numeric',
    month: 'short',
    timeZone: M.zonaHoraria,
  })
    .format(vence)
    .replace('.', '');
  const venceEn = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: M.zonaHoraria,
  }).format(vence);
  await sql(`DELETE FROM avisos_enviados WHERE usuario_id = '${M.cliente}'`);
  await sql(
    `INSERT INTO avisos_enviados (usuario_id, tipo, titulo_es, cuerpo_es, titulo_en, cuerpo_en, datos_json)
     VALUES ('${M.cliente}', 'dinero', 'Bienvenido a Divoox: tienes un regalo',
       'Te regalamos $5.00 de Saldo Divoox para pagar tus viajes. Vence el ${venceEs}.',
       'Welcome to Divoox: a gift for you',
       'We gave you $5.00 of Divoox Balance to pay your rides. It expires on ${venceEn}.',
       '{"tipo":"saldo_divoox"}')`,
  );
  {
    const ctx = await telefono(tokens.cliente, M.cliente, idioma, M);
    const p = await ctx.newPage();
    await p.goto('/app/notifications');
    await despejar(p, en);
    await p
      .getByText(en ? 'Welcome to Divoox: a gift for you' : 'Bienvenido a Divoox: tienes un regalo')
      .first()
      .waitFor({ timeout: 30_000 });
    await espera(1_000);
    await foto(p, 'bienvenida', idioma);
    await ctx.close();
  }

  // ───────── Driver: ganancias del conductor que ya hizo los viajes de las capturas de Moto
  {
    await pedir('POST', '/datos/repartidor/conectar', { conectado: false }, tokens.conductor).catch(
      () => null,
    );
    const ctx = await telefono(tokens.conductor, M.conductor, idioma, M);
    const p = await ctx.newPage();
    await p.goto('/driver/');
    await despejar(p, en);
    await p.getByRole('tab', { name: en ? 'Wallet' : 'Billetera' }).click({ timeout: 40_000 });
    await p.getByTestId('segmento-ganancias').click();
    await espera(1_000);
    const semana = p.getByText(en ? 'Week' : 'Semana', { exact: true }).first();
    if (await semana.isVisible().catch(() => false)) await semana.click();
    await espera(1_500);
    await foto(p, 'ganancias', idioma);
    await ctx.close();
  }

  // ───────── Driver: una cuenta nueva ve lo que le falta para empezar (el registro)
  {
    const id = `zz-portada-k-${idioma}`;
    await sql(
      `INSERT INTO usuarios (id, correo, nombre, rol, clave_hash, correo_confirmado_en, fecha_nacimiento, telefono_verificado_en, zona_id)
       VALUES ('${id}', '${id}@prueba.invalid', '${en ? 'Chris Parker' : 'Carlos Pérez'}', 'repartidor', 'x', datetime('now'), '1992-05-10', datetime('now'), '${M.zona}')
       ON CONFLICT(id) DO UPDATE SET zona_id = excluded.zona_id`,
    );
    await sql(
      `INSERT INTO repartidores (usuario_id, conectado, lat, lng, ubicacion_en, zona_id) VALUES ('${id}', 0, ${M.origen.lat}, ${M.origen.lng}, datetime('now'), '${M.zona}')
       ON CONFLICT(usuario_id) DO UPDATE SET zona_id = excluded.zona_id`,
    );
    const token = await sesion(id);
    await pedir(
      'POST',
      '/datos/conductor/aviso-ia',
      { acepto: true, plataforma: 'web', desde: 'aviso' },
      token,
    ).catch(() => null);
    const ctx = await telefono(token, id, idioma, M);
    const p = await ctx.newPage();
    await p.goto('/driver/');
    await espera(4_000);
    await despejar(p, en);
    await espera(1_500);
    await foto(p, 'registro', idioma);
    await ctx.close();
  }
  // ───────── Divoox Merchant: el inicio del negocio de las capturas de Comida (nombre de ejemplo)
  {
    const nombre = en ? 'Crescent Pizza Kitchen' : 'Arepera de pruebas';
    const [r] = await filas(
      `SELECT id, dueno_id, nombre FROM restaurantes WHERE nombre = '${nombre}' ORDER BY rowid DESC LIMIT 1`,
    );
    if (r) {
      const visible = en ? 'Central Pizza Kitchen' : 'Arepera Central';
      await sql(`UPDATE restaurantes SET nombre = '${visible}' WHERE id = '${r.id}'`);
      // El titular de la cuenta de cobro de ejemplo dice «de prueba»: en la foto, el nombre del negocio.
      const [cobro] = await filas(
        `SELECT titular FROM cuentas_cobro_restaurante WHERE restaurante_id = '${r.id}'`,
      ).catch(() => []);
      if (cobro)
        await sql(
          `UPDATE cuentas_cobro_restaurante SET titular = '${visible}' WHERE restaurante_id = '${r.id}'`,
        );
      try {
        const token = await sesion(r.dueno_id);
        const ctx = await telefono(token, r.dueno_id, idioma, M);
        const p = await ctx.newPage();
        await p.goto('/restaurant/');
        await espera(5_000);
        await despejar(p, en);
        await espera(1_000);
        await foto(p, 'merchant', idioma);
        await ctx.close();
      } finally {
        await sql(`UPDATE restaurantes SET nombre = '${nombre}' WHERE id = '${r.id}'`);
        if (cobro)
          await sql(
            `UPDATE cuentas_cobro_restaurante SET titular = '${String(cobro.titular).replace(/'/g, "''")}' WHERE restaurante_id = '${r.id}'`,
          );
      }
    } else
      console.error(
        `portada: no está el negocio «${nombre}» (corre capturas-comida-venezuela.mjs)`,
      );
  }
  await restaurar();
}

// Lo que este guion abre para las fotos (Envíos, y Carro y Envíos en Novi) vuelve a como estaba al
// terminar: si no, la salud del servidor local queda en rojo y los demás guiones no arrancan.
const antesServicios = await filas('SELECT id, estado FROM servicios');
const antesZonas = await filas('SELECT servicio_id, zona_id, estado FROM servicios_zona');
try {
  for (const idioma of (process.env.SOLO_IDIOMA ?? 'es,en').split(',')) {
    console.log(`portada: ${idioma}`);
    await correr(idioma);
  }
} finally {
  for (const x of antesServicios)
    await sql(`UPDATE servicios SET estado = '${x.estado}' WHERE id = '${x.id}'`);
  await sql(
    `DELETE FROM servicios_zona WHERE (servicio_id || '|' || zona_id) NOT IN (${
      antesZonas.map((x) => `'${x.servicio_id}|${x.zona_id}'`).join(', ') || "''"
    })`,
  );
  for (const x of antesZonas)
    await sql(
      `UPDATE servicios_zona SET estado = '${x.estado}' WHERE servicio_id = '${x.servicio_id}' AND zona_id = '${x.zona_id}'`,
    );
}
await navegador.close();
console.log(`portada: listo en ${SALIDA}`);
