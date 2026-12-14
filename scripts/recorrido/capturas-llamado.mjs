// Capturas REALES del llamado automático de conductores (C-LLAMADO-AUTOMATICO, 14 dic 2026) — todos los
// países. Contra el servidor LOCAL del recorrido (.recorrido, armado con scripts/recorrido/preparar.mjs
// y encendido con wrangler dev). NO toca el sitio de pruebas ni producción.
//
// El caso real, de punta a punta: en una ciudad hay tres pasajeros buscando carro desde hace más de 4
// minutos y ningún carro conectado. Cinco conductores de carro aprobados están desconectados cerca. Se
// corre el RELOJ del servidor (el mismo que corre cada minuto): el llamado sale solo, con su texto, a los
// conductores y al Gerente de Zona. Después se toman:
//   - el aviso que le llegó al conductor (título y texto leídos de lo que el servidor envió de verdad),
//     dibujado como la notificación del celular sobre el inicio real de Divoox Driver, donde abre;
//   - el inicio del panel del Gerente de Zona con la tarjeta «Llamados a conductores».
// Ciudad neutra (C-DOCS-SIN-DATOS-REALES): «Ciudad de ejemplo» / «Sample City».
// Guarda las originales en docs/capturas/recorrido/llamado-{aviso,gerente}-<idioma>.png y las pasa a
// apps/panel/public/docs/recorrido-llamado-{aviso,gerente}-<idioma>.webp.
// Uso: PUERTO_RECORRIDO=8797 node scripts/recorrido/capturas-llamado.mjs (SOLO_IDIOMA=es|en)
/* eslint-disable security/detect-object-injection, no-undef -- guion local: las llaves son los idiomas fijos «es» y «en»; `document` corre dentro del navegador */
import { createHash, randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium, devices } from '@playwright/test';
import { CIUDAD_NEUTRA } from './neutro.mjs';

const RAIZ = join(import.meta.dirname, '..', '..');
const DATOS = JSON.parse(readFileSync(join(RAIZ, '.recorrido', 'datos.json'), 'utf8'));
const URL = process.env.PUERTO_RECORRIDO
  ? `http://localhost:${process.env.PUERTO_RECORRIDO}`
  : DATOS.url;
const SECRETO = DATOS.relojSecreto;
const SALIDA = join(RAIZ, 'docs', 'capturas', 'recorrido');
const DOCS = join(RAIZ, 'apps', 'panel', 'public', 'docs');
mkdirSync(SALIDA, { recursive: true });
const ID = Date.now().toString(36);

const LUGARES = {
  es: {
    pais: 'VE',
    zona: `VE-ZZ-LLAMADO-${ID}`,
    tz: 'America/Caracas',
    locale: 'es-VE',
    centro: { lat: 8.05, lng: -66.05 },
    tarifa: { base: 150, porKm: 70, porMinuto: 12, minimo: 300 },
    conductores: ['Ana Rivas', 'Luis Pardo', 'Marta Solis', 'Pedro Lugo', 'Rosa Toro'],
    clientes: ['Carla Mora', 'Jorge Diaz', 'Elena Vega'],
    gerente: 'Gerente de ejemplo',
  },
  en: {
    pais: 'US',
    zona: `US-ZZ-LLAMADO-${ID}`,
    tz: 'America/Detroit',
    locale: 'en-US',
    centro: { lat: 44.25, lng: -85.4 },
    tarifa: { base: 300, porKm: 110, porMinuto: 20, minimo: 800 },
    conductores: ['Ana Reed', 'Luke Parker', 'Mary Stone', 'Peter Lane', 'Rose Taylor'],
    clientes: ['Carla Moore', 'George Dean', 'Ellen Vance'],
    gerente: 'Sample Manager',
  },
};

let ip = 0;
async function pedir(metodo, ruta, cuerpo, token, extra = {}, intento = 1) {
  const r = await fetch(`${URL}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': 'application/json',
      // Servidor local: cada llamada desde otra dirección, para no chocar con el límite de intentos.
      'cf-connecting-ip': `10.86.${100 + (Math.floor(++ip / 250) % 100)}.${ip % 250}`,
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...extra,
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const d = await r.json().catch(() => ({}));
  if (r.status === 429 && intento < 4) {
    await new Promise((x) => setTimeout(x, 15_000));
    return pedir(metodo, ruta, cuerpo, token, extra, intento + 1);
  }
  if (!r.ok) throw new Error(`${metodo} ${ruta}: ${r.status} ${d.error ?? ''}`);
  return d;
}
const sql = (q) =>
  pedir('POST', '/datos/interno/diagnostico/sql', { sql: q }, undefined, {
    'x-reloj-secreto': SECRETO,
  });
const filas = async (q) => {
  const r = await sql(q);
  return (Array.isArray(r) ? r[0]?.results : r?.results) ?? [];
};
const txt = (s) => String(s).replace(/'/g, "''");
const huella = (t) => createHash('sha256').update(t).digest('hex');
const espera = (ms) => new Promise((r) => setTimeout(r, ms));
const clave = () => `capturas-llamado-${ID}-${++ip}`;
const webp = (origen, destino) =>
  execFileSync('cwebp', ['-quiet', '-q', '82', '-resize', '750', '0', origen, '-o', destino]);

let cuentas = 0;
/** Una cuenta con correo que NO es de prueba: el llamado nunca llama a cuentas de prueba. */
const cuenta = async (rol, nombre, idioma) => {
  const correo = `llamado.${rol}.${ID}.${++cuentas}@capturas-locales.invalid`;
  const r = await pedir('POST', '/datos/cuentas/registro', {
    nombre,
    correo,
    clave: DATOS.clave,
    rol: rol === 'admin' ? 'cliente' : rol,
    idioma,
  });
  await sql(
    `UPDATE usuarios SET correo_confirmado_en = datetime('now'), idioma = '${idioma}' WHERE correo = '${correo}'`,
  );
  return { token: r.token, id: r.usuario.id };
};

const admin = await cuenta('admin', 'Soporte Llamado', 'es');
await sql(`UPDATE usuarios SET rol = 'admin' WHERE id = '${admin.id}'`);
// Carro necesita sus requisitos mínimos para encenderse en una ciudad; después se quitan (aquí no se
// prueba el alta, como en las pruebas: el conductor ya está aprobado) y al final se devuelven.
const REQUISITOS = ['identidad', 'antecedentes_pasajeros', 'historial_manejo', 'seguro_pasajeros'];
const ponerRequisitos = () =>
  sql(
    `INSERT OR IGNORE INTO servicio_requisitos (servicio_id, requisito, obligatorio) VALUES ${REQUISITOS.map((r) => `('carro', '${r}', 1)`).join(', ')}`,
  );
await sql(
  `INSERT OR IGNORE INTO servicios_implementados (servicio_id, contrato) VALUES ('carro', 1)`,
);
await sql(`UPDATE servicios SET estado = 'disponible' WHERE id = 'carro'`);
// Las ciudades de corridas anteriores, apagadas (están en el mismo punto y se quedarían los viajes).
await sql(
  `UPDATE zonas SET activa = 0 WHERE id LIKE 'VE-ZZ-LLAMADO-%' OR id LIKE 'US-ZZ-LLAMADO-%'`,
);
// El llamado a toda hora en este servidor local (la foto se toma a cualquier hora del día).
const ajustesAntes = await filas(`SELECT valor FROM config WHERE clave = 'llamado_conectarse'`);

async function correr(idioma) {
  const M = LUGARES[idioma];
  const en = idioma === 'en';
  const ciudad = CIUDAD_NEUTRA[idioma];
  await sql(
    `INSERT INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa)
     VALUES ('${M.zona}', '${txt(ciudad)}', '${M.pais}', 'USD', '${M.tz}', ${M.centro.lat}, ${M.centro.lng}, 20, 1)`,
  );
  await ponerRequisitos();
  await sql(
    `INSERT INTO servicios_zona (servicio_id, zona_id, estado) VALUES ('carro', '${M.zona}', 'disponible')
     ON CONFLICT DO UPDATE SET estado = 'disponible'`,
  );
  await pedir(
    'POST',
    '/datos/admin/viajes/tarifas',
    {
      servicio: 'carro',
      zona: M.zona,
      tarifa: M.tarifa,
      dePrueba: false,
      motivo: 'Tarifa de las capturas del llamado (servidor local)',
    },
    admin.token,
  );
  await sql(`UPDATE tarifas_viaje SET de_prueba = 0 WHERE zona_id = '${M.zona}' AND activa = 1`);
  await sql(
    `INSERT INTO config (clave, valor) VALUES ('llamado_conectarse', '${txt(
      JSON.stringify({
        version: 2,
        encendido: true,
        sinConductorMinimo: 2,
        minutosVentana: 20,
        minutosBuscando: 4,
        maxPorDisparo: 30,
        porPersonaDia: 3,
        horasEntre: 2,
        horaDesde: 6,
        horaHasta: 23,
        horasUbicacion: 48,
        zonasApagadas: [],
        zonasMadrugada: [M.zona],
      }),
    )}') ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor`,
  );

  await sql(`DELETE FROM servicio_requisitos WHERE servicio_id = 'carro'`);
  // Cinco conductores de carro aprobados, DESCONECTADOS, vistos cerca hace una hora.
  const conductores = [];
  for (const [n, nombre] of M.conductores.entries()) {
    const c = await cuenta('repartidor', nombre, idioma);
    const v = `veh-${ID}-${idioma}-${n}`;
    await sql(`UPDATE usuarios SET zona_id = '${M.zona}' WHERE id = '${c.id}'`);
    await sql(
      `INSERT INTO repartidores (usuario_id, conectado, lat, lng, ubicacion_en, zona_id)
       VALUES ('${c.id}', 0, ${M.centro.lat + 0.004 * n}, ${M.centro.lng + 0.003 * n}, datetime('now', '-1 hours'), '${M.zona}')
       ON CONFLICT(usuario_id) DO UPDATE SET conectado = 0, lat = excluded.lat, lng = excluded.lng,
         ubicacion_en = excluded.ubicacion_en, zona_id = excluded.zona_id`,
    );
    await sql(
      `INSERT INTO vehiculos (id, conductor_id, tipo, marca, modelo, color, placa, placa_estado, anio, plazas, estado)
       VALUES ('${v}', '${c.id}', 'carro', 'Toyota', 'Corolla', '${en ? 'Black' : 'Negro'}', 'E${en ? 'U' : 'V'}${n}${ID.slice(-4)}', 'EJ', 2022, 4, 'aprobado')`,
    );
    for (const t of ['registro', 'seguro'])
      await sql(
        `INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, estado, vence_en)
         VALUES ('doc-${v}-${t}', '${v}', '${t}', 'doc', 'aprobado', datetime('now', '+1 year'))`,
      );
    await sql(`UPDATE repartidores SET vehiculo_activo_id = '${v}' WHERE usuario_id = '${c.id}'`);
    await sql(
      `INSERT INTO habilitaciones (conductor_id, servicio_id, estado, aprobado_por, aprobado_en)
       VALUES ('${c.id}', 'carro', 'aprobada', '${admin.id}', datetime('now'))`,
    );
    await sql(
      `INSERT INTO preferencias_servicio (conductor_id, servicio_id, activa) VALUES ('${c.id}', 'carro', 1)`,
    );
    // Saldo para la comisión (el llamado nunca llama a quien no puede recibir el viaje); de días
    // atrás, para que «hoy» no muestre ganancias.
    await sql(
      `INSERT INTO movimientos (id, usuario_id, monto, concepto, referencia, creado_en) VALUES ('mov-${v}', '${c.id}', 5000, 'regalo', 'capturas-llamado:${v}', datetime('now', '-2 days'))`,
    );
    // Su cuenta completa, como la de un conductor que ya trabaja: identidad y cara aprobadas, dónde
    // vive y (donde se cobra al celular) su pago móvil de ejemplo. Solo en este servidor local.
    await sql(
      `INSERT INTO kyc (usuario_id, estado, doc_tipo, doc_frente, selfie, enviado_en, revisado_en, revisado_por)
       VALUES ('${c.id}', 'aprobado', 'identificacion', 'zz', 'zz', datetime('now'), datetime('now'), '${admin.id}')
       ON CONFLICT(usuario_id) DO UPDATE SET estado = 'aprobado', selfie = 'zz', revisado_en = datetime('now')`,
    );
    await sql(
      `INSERT OR IGNORE INTO selfies_control (id, usuario_id, tomada_en, resultado) VALUES ('cara-${v}', '${c.id}', datetime('now'), 'ok')`,
    );
    await sql(
      `UPDATE usuarios SET telefono_verificado_en = datetime('now'), lugar_pais = '${M.pais}',
         lugar_estado = '${en ? 'Sample State' : 'Estado de ejemplo'}', lugar_ciudad = '${txt(ciudad)}',
         lugar_id = '${en ? 'sample-city' : 'ciudad-de-ejemplo'}', lugar_lat = ${M.centro.lat},
         lugar_lng = ${M.centro.lng}, lugar_en = datetime('now') WHERE id = '${c.id}'`,
    );
    if (M.pais === 'VE')
      await sql(
        `INSERT INTO cuentas_cobro (id, usuario_id, pais, moneda, tipo, banco, titular, identificador, verificacion, activa, activa_desde)
         VALUES ('cobro-${v}', '${c.id}', 'VE', 'USD', 'pago_movil', 'Banco de ejemplo', 'Conductor de prueba', '04140000000', 'confirmada', 1, datetime('now', '-1 minute'))`,
      );
    conductores.push({ ...c, vehiculo: v });
  }

  // El Gerente de Zona de la ciudad, con su sesión del panel abierta.
  const gerenteId = `agente-llamado-${ID}-${idioma}`;
  await sql(
    `INSERT INTO agentes (id, nombre, correo, telefono, idioma, zona_id)
     VALUES ('${gerenteId}', '${txt(M.gerente)}', 'gerente.${ID}.${idioma}@capturas-locales.invalid', '+1555010${idioma === 'en' ? '2' : '1'}00', '${idioma}', '${M.zona}')`,
  );
  const pase = randomBytes(24).toString('hex');
  await sql(
    `INSERT INTO agentes_sesiones (id, agente_id, verificada, expira_en)
     VALUES ('${huella(pase)}', '${gerenteId}', 1, datetime('now', '+2 hours'))`,
  );
  // El servicio de Gerentes encendido en la ciudad de las fotos (es una ciudad que trabaja).
  await sql(
    `INSERT INTO agentes_ciudad (zona_id, activo, actualizado_por) VALUES ('${M.zona}', 1, '${admin.id}')
     ON CONFLICT(zona_id) DO UPDATE SET activo = 1`,
  );
  // Su PIN de 4 números (sin él, el panel abre en «Crea tu PIN»), con la ruta del propio panel.
  await pedir('POST', '/datos/agent/pin', { pin: '4826' }, undefined, {
    cookie: `divoox_agente=${pase}`,
    origin: URL,
  });
  const gerenteConductor = await cuenta('repartidor', M.gerente, idioma);
  await sql(
    `INSERT INTO equipos (id, nombre, zona_id, lider_id, codigo, creado_por)
     VALUES ('eq-${ID}-${idioma}', '${txt(M.gerente)}', '${M.zona}', '${gerenteConductor.id}', 'LLAM${ID.slice(-4).toUpperCase()}${idioma.toUpperCase()}', '${admin.id}')`,
  );
  await sql(
    `INSERT INTO gerentes_zona (id, usuario_id, zona_id, equipo_id, cargo, inicio_en, nombrado_por)
     VALUES ('gz-${ID}-${idioma}', '${gerenteConductor.id}', '${M.zona}', 'eq-${ID}-${idioma}', 'gerente', datetime('now'), '${admin.id}')`,
  );

  // Tres pasajeros piden carro y llevan más de 4 minutos buscando, sin ningún carro conectado.
  for (const [n, nombre] of M.clientes.entries()) {
    const cli = await cuenta('cliente', nombre, idioma);
    await sql(`UPDATE usuarios SET zona_id = '${M.zona}' WHERE id = '${cli.id}'`);
    const origen = {
      lat: M.centro.lat + 0.002 * n,
      lng: M.centro.lng - 0.002 * n,
      direccion: en ? 'Main Street' : 'Calle principal',
    };
    const destino = {
      lat: M.centro.lat - 0.012,
      lng: M.centro.lng + 0.01,
      direccion: en ? 'Civic Center' : 'Terminal de pasajeros',
    };
    const { cotizacion } = await pedir(
      'POST',
      '/datos/viajes/cotizar',
      { servicio: 'carro', categoria: 'estandar', origen, destino },
      cli.token,
    );
    const { viaje } = await pedir(
      'POST',
      '/datos/viajes',
      { cotizacionId: cotizacion.id, metodoPago: 'efectivo' },
      cli.token,
      { 'idempotency-key': clave() },
    );
    await sql(
      `UPDATE operaciones SET creado_en = datetime('now', '-5 minutes') WHERE id = '${viaje.id}'`,
    );
  }

  // El reloj del servidor, como cada minuto: el llamado sale solo (este servidor local también tiene su
  // reloj; si ya corrió en ese minuto, se espera al siguiente).
  let disparo;
  for (let i = 0; i < 8 && !disparo; i++) {
    await pedir('POST', '/datos/reloj', {}, undefined, { 'x-reloj-secreto': SECRETO });
    disparo = (await filas(`SELECT * FROM llamados_disparos WHERE zona_id = '${M.zona}'`))[0];
    if (!disparo) await espera(61_000 - (Date.now() % 60_000));
  }
  if (!disparo) throw new Error(`no hubo llamado en ${M.zona}`);
  console.log(`llamado (${idioma}): ${disparo.llamados} conductores, ${disparo.buscando} buscando`);
  const yo = conductores[0];
  const [aviso] = await filas(
    `SELECT a.titulo_es, a.cuerpo_es, a.titulo_en, a.cuerpo_en FROM avisos_generales_destinos d
       JOIN avisos_generales a ON a.id = d.aviso_id
      WHERE d.usuario_id = '${yo.id}' AND a.creado_por = 'llamado_automatico' LIMIT 1`,
  );
  if (!aviso) throw new Error('el conductor no recibió el aviso');
  const titulo = en ? (aviso.titulo_en ?? aviso.titulo_es) : aviso.titulo_es;
  const cuerpo = en ? (aviso.cuerpo_en ?? aviso.cuerpo_es) : aviso.cuerpo_es;
  console.log(`aviso (${idioma}): ${titulo} — ${cuerpo}`);
  // Uno de los llamados se conecta y toma un viaje: el panel lo cuenta (conectados y salvados).
  await sql(
    `UPDATE llamados_conectarse SET conectado_en = datetime('now') WHERE conductor_id = '${conductores[1].id}'`,
  );

  // 1) El aviso del conductor sobre el inicio real de Divoox Driver (donde abre al tocarlo).
  const ctx = await navegador.newContext({
    ...devices['Pixel 7'],
    baseURL: URL,
    locale: M.locale,
    timezoneId: M.tz,
    reducedMotion: 'reduce',
  });
  await ctx.addInitScript(
    ([p, u, i]) => {
      localStorage.setItem('tumbite.idioma', i);
      localStorage.setItem('tumbite.sesion', p);
      localStorage.setItem(`divoox.permisos.${u}`, '1');
      localStorage.setItem(`divoox.lugar-preguntado.${u}`, '1');
      // Los anuncios internos de hoy ya vistos: la foto es del inicio.
      localStorage.setItem(
        'divoox:anuncio-interno:flota-pesada-2027',
        new Date().toISOString().slice(0, 10),
      );
    },
    [yo.token, yo.id, idioma],
  );
  await pedir(
    'POST',
    '/datos/conductor/aviso-ia',
    { acepto: true, plataforma: 'android', desde: 'aviso' },
    yo.token,
  ).catch(() => null);
  const d = await ctx.newPage();
  await d.goto('/driver/');
  // El permiso de la revisión de fotos (de una vez): aquí, «que lo revise una persona».
  const persona = d.getByTestId('aviso-ia-solo-persona');
  if (
    await persona
      .waitFor({ timeout: 15_000 })
      .then(() => true)
      .catch(() => false)
  )
    await persona.evaluate((el) => el.click());
  // En el navegador, Driver sugiere bajar la app: en el celular esa tarjeta no sale.
  const bajar = d.getByTestId('bajar-app-cerrar');
  if (
    await bajar
      .waitFor({ timeout: 8_000 })
      .then(() => true)
      .catch(() => false)
  )
    await bajar.evaluate((el) => el.click());
  await d
    .getByTestId('conectarme')
    .waitFor({ timeout: 60_000 })
    .catch(async (e) => {
      await d.screenshot({ path: join(SALIDA, `llamado-depurar-${idioma}.png`) });
      throw e;
    });
  await espera(1_500);
  await d.evaluate(
    ([t, c, app, ahora]) => {
      const caja = document.createElement('div');
      caja.setAttribute('data-testid', 'aviso-celular');
      caja.style.cssText =
        'position:fixed;top:10px;left:10px;right:10px;z-index:99999;background:#fff;border-radius:22px;' +
        'box-shadow:0 8px 28px rgba(0,0,0,.28);padding:14px 16px;font-family:Roboto,Arial,sans-serif;color:#1f1f1f';
      caja.innerHTML =
        '<div style="display:flex;align-items:center;gap:8px;font-size:12px;color:#5f6368">' +
        '<img src="/driver/favicon.ico" style="width:18px;height:18px;border-radius:5px;background:#1F4D69" onerror="this.style.visibility=\'hidden\'">' +
        `<span>${app}</span><span>·</span><span>${ahora}</span></div>` +
        `<div style="font-size:15px;font-weight:600;margin-top:6px">${t}</div>` +
        `<div style="font-size:14px;line-height:1.35;margin-top:2px">${c}</div>`;
      document.body.appendChild(caja);
    },
    [titulo, cuerpo, 'Divoox Driver', en ? 'now' : 'ahora'],
  );
  await espera(400);
  const pngAviso = join(SALIDA, `llamado-aviso-${idioma}.png`);
  await d.screenshot({ path: pngAviso });
  webp(pngAviso, join(DOCS, `recorrido-llamado-aviso-${idioma}.webp`));
  await ctx.close();

  // 2) El inicio del panel del Gerente de Zona.
  const ctxG = await navegador.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    baseURL: URL,
    locale: M.locale,
    timezoneId: M.tz,
  });
  await ctxG.addCookies([{ name: 'divoox_agente', value: pase, domain: 'localhost', path: '/' }]);
  await ctxG.addInitScript((i) => localStorage.setItem('tumbite.idioma', i), idioma);
  const g = await ctxG.newPage();
  await g.goto(en ? '/manager' : '/es/gerente');
  const tarjeta = g.getByTestId('llamados-zona');
  await tarjeta.waitFor({ timeout: 60_000 });
  // La tarjeta arriba de la foto, con un margen (las tareas de una ciudad nueva van antes).
  await tarjeta.evaluate((el) =>
    window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 16),
  );
  await espera(800);
  console.log(`panel (${idioma}): ${(await tarjeta.innerText()).replace(/\s+/g, ' ')}`);
  const pngGerente = join(SALIDA, `llamado-gerente-${idioma}.png`);
  // Solo la tarjeta, con su margen (como las demás fotos del panel del Gerente en Docs).
  const caja = await tarjeta.boundingBox();
  await g.screenshot({
    path: pngGerente,
    clip: { x: 0, y: Math.max(0, caja.y - 8), width: 390, height: caja.height + 16 },
  });
  webp(pngGerente, join(DOCS, `recorrido-llamado-gerente-${idioma}.webp`));
  await ctxG.close();
  // La ciudad de las fotos se apaga (este servidor local queda como estaba).
  await sql(
    `UPDATE operaciones SET estado_general = 'cancelada' WHERE zona_id = '${M.zona}' AND estado_general = 'buscando'`,
  ).catch(() => null);
  await sql(`UPDATE zonas SET activa = 0 WHERE id = '${M.zona}'`);
}

const navegador = await chromium.launch();
try {
  for (const idioma of process.env.SOLO_IDIOMA ? [process.env.SOLO_IDIOMA] : ['es', 'en'])
    await correr(idioma);
} finally {
  await navegador.close();
  if (ajustesAntes[0])
    await sql(
      `UPDATE config SET valor = '${txt(ajustesAntes[0].valor)}' WHERE clave = 'llamado_conectarse'`,
    );
  else await sql(`DELETE FROM config WHERE clave = 'llamado_conectarse'`);
  await ponerRequisitos();
  await sql(`UPDATE servicios SET estado = 'proximamente' WHERE id = 'carro'`).catch(() => null);
}
console.log('capturas del llamado listas');
