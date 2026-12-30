// Cuenta de revisión de PASAJERO para Apple (30 dic 2026, autorizada por Richard: «Sí, crear una nueva»).
// La anterior tiene como papel principal el de conductor (C-CUENTA-UNICA) y por eso no sirve para que
// el revisor vea la app como un pasajero, ni se le puede cargar crédito.
//
// C-REVISOR-SIN-TRATO-ESPECIAL: nace por el registro de todos, sin nada propio en el código. Después
// solo se confirma su correo (el buzón es del equipo) y se anota en `revisores`, que la saca de las
// métricas. Nace SIN celular: no se inventa un número ni se usa el de una persona, y el servidor no
// exige confirmar uno que no existe. El crédito NO lo da este guion: lo carga el equipo en el panel.
//
// La clave se guarda en ~/.config/tumbite/revisores-tiendas (línea `pasajero`) y nunca se imprime.
// Se puede correr varias veces: nunca cambia la clave ni crea otra cuenta.
//
// Ver sin tocar nada:  node scripts/tiendas/armar-pasajero-revision.mjs
// Sitio de pruebas:    SITIO=https://staging.tumbite.com node scripts/tiendas/armar-pasajero-revision.mjs
//                      (cuenta desechable, sin guardar la clave y sin tocar ninguna base a mano)
// Producción:          AUTORIZACION_RICHARD="…sus palabras…" node scripts/tiendas/armar-pasajero-revision.mjs
import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { appendFileSync, chmodSync, copyFileSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const PRODUCCION = 'https://divoox.com';
const PRUEBAS = 'https://staging.tumbite.com';
const SITIO = process.env.SITIO ?? PRODUCCION;
const enPruebas = SITIO === PRUEBAS;
const AUTORIZADO = (process.env.AUTORIZACION_RICHARD ?? '').trim().length >= 10;
const ARCHIVO = join(homedir(), '.config', 'tumbite', 'revisores-tiendas');
const ROL_ARCHIVO = 'pasajero';

const exigir = (c, t) => {
  if (!c) throw new Error(t);
};
exigir(enPruebas || SITIO === PRODUCCION, 'SITIO solo puede ser producción o el sitio de pruebas');

const claveNueva = () =>
  randomBytes(24)
    .toString('base64')
    .replace(/[^a-zA-Z0-9]/g, '')
    .slice(0, 20);

function cuenta() {
  if (enPruebas)
    return { correo: `revision.${Date.now()}@divoox.test`, clave: claveNueva(), nueva: true };
  const filas = readFileSync(ARCHIVO, 'utf8')
    .split('\n')
    .map((l) => l.split('\t'));
  const fila = filas.find((f) => f[2] === ROL_ARCHIVO);
  if (fila) return { correo: fila[0], clave: fila[1], nueva: false };
  return { correo: 'revisor.pasajero@divoox.com', clave: claveNueva(), nueva: true };
}

async function api(metodo, ruta, cuerpo, token) {
  const r = await fetch(`${SITIO}${ruta}`, {
    method: metodo,
    headers: {
      'content-type': 'application/json',
      'x-idioma': 'en',
      'x-tumbite-app': 'cliente/0.1.0 ios',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  return { estado: r.status, d: await r.json().catch(() => ({})) };
}

function conBase() {
  const llave = execFileSync('security', [
    'find-generic-password',
    '-a',
    'tumbite',
    '-s',
    'yadominios-llave-ia-tumbite',
    '-w',
  ])
    .toString()
    .trim();
  return async (sql, params = []) => {
    const r = await fetch('https://yapanel.yadominios.com/api/sitio/v1/consultar_base', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${llave}` },
      body: JSON.stringify({ sql, params }),
    });
    const d = await r.json().catch(() => ({}));
    exigir(r.ok && d.ok, `base: ${r.status} ${d.mensaje ?? ''}`);
    return d.resultado;
  };
}

const c = cuenta();
console.log(`${enPruebas ? 'PRUEBAS' : 'PRODUCCIÓN'} · cuenta ${c.nueva ? 'nueva' : 'ya anotada'}`);
if (!enPruebas && !AUTORIZADO) {
  console.log('Sin AUTORIZACION_RICHARD: no se escribió nada, ni en la base ni en el archivo.');
  process.exit(0);
}

// La clave se guarda ANTES de crear la cuenta: si algo falla después, nunca queda una cuenta sin clave.
if (!enPruebas && c.nueva) {
  copyFileSync(ARCHIVO, `${ARCHIVO}.antes-pasajero`);
  chmodSync(`${ARCHIVO}.antes-pasajero`, 0o600);
  const falta = readFileSync(ARCHIVO, 'utf8').endsWith('\n') ? '' : '\n';
  appendFileSync(ARCHIVO, `${falta}${c.correo}\t${c.clave}\t${ROL_ARCHIVO}\n`);
  chmodSync(ARCHIVO, 0o600);
}

/** Novi, del MISMO catálogo que usa la app: un lugar sin su id se descarta y la cuenta nace sin ciudad. */
async function lugarDeNovi() {
  const r = await fetch(`${SITIO}/lugares/US/MI.json`);
  exigir(r.ok, `catálogo de Michigan: ${r.status}`);
  const a = await r.json();
  const f = a.f.find((x) => x[1] === 'Novi');
  exigir(f, 'Novi no está en el catálogo');
  return {
    pais: 'US',
    estado: 'MI',
    municipio: a.m[f[2]] || null,
    ciudad: f[1],
    lugarId: `gn:${f[0]}`,
    lat: f[3] / 1000,
    lng: f[4] / 1000,
  };
}
const lugar = await lugarDeNovi();

let ent = await api('POST', '/datos/cuentas/entrar', { correo: c.correo, clave: c.clave });
if (ent.estado !== 200) {
  const reg = await api('POST', '/datos/cuentas/registro', {
    nombre: 'Soporte Revisor Pasajero',
    correo: c.correo,
    clave: c.clave,
    rol: 'cliente',
    idioma: 'en',
    ...(process.env.PROBAR_SIN_LUGAR && enPruebas ? {} : { lugar }),
  });
  exigir([200, 201].includes(reg.estado), `registro: ${reg.estado} ${reg.d.error ?? ''}`);
  ent = await api('POST', '/datos/cuentas/entrar', { correo: c.correo, clave: c.clave });
}
exigir(ent.estado === 200, `entrar: ${ent.estado} ${ent.d.error ?? ''}`);
exigir(ent.d.usuario?.rol === 'cliente', `el papel no es cliente: ${ent.d.usuario?.rol}`);

const token = ent.d.token;

// Sin ciudad, la app abre una ventana que no se cierra hasta elegirla. Se elige por la misma vía que la
// app (PUT /datos/cuentas/lugar), nunca con la base a mano.
let suLugar = await api('GET', '/datos/cuentas/lugar', undefined, token);
if (suLugar.d.falta) suLugar = await api('PUT', '/datos/cuentas/lugar', { lugar }, token);
exigir(
  suLugar.estado === 200 && !suLugar.d.falta && suLugar.d.lugar?.ciudad === 'Novi',
  `ciudad: ${suLugar.estado} ${JSON.stringify(suLugar.d).slice(0, 200)}`,
);
console.log(
  `ciudad: ${suLugar.d.lugarEscrito} · zona: ${suLugar.d.zona?.id ?? 'ninguna'} · en espera: ${suLugar.d.enEspera}`,
);

if (!enPruebas) {
  const sql = conBase();
  await sql(
    "UPDATE usuarios SET correo_confirmado_en = COALESCE(correo_confirmado_en, datetime('now')) WHERE correo = ? AND rol = 'cliente'",
    [c.correo],
  );
  await sql("INSERT OR IGNORE INTO revisores (correo, rol) VALUES (?, 'cliente')", [c.correo]);
  const { results } = await sql(
    `SELECT rol, activo, es_prueba, zona_id, correo_confirmado_en IS NOT NULL AS correo_ok,
            telefono IS NOT NULL AND telefono <> '' AS con_celular,
            (SELECT COUNT(*) FROM revisores r WHERE r.correo = u.correo) AS en_revisores
       FROM usuarios u WHERE correo = ?`,
    [c.correo],
  );
  console.log('en la base:', JSON.stringify(results[0]));
}

const tel = await api('GET', '/datos/cuentas/telefono', undefined, token);
const saldo = await api('GET', '/datos/cliente/saldo-divoox', undefined, token);
exigir(tel.estado === 200 && saldo.estado === 200, `lecturas: ${tel.estado} ${saldo.estado}`);
exigir(!tel.d.puerta?.obligatorio, 'la app le exigiría confirmar un celular');
console.log(
  `entra como cliente · celular exigido: no · billetera a la vista: ${saldo.d.habilitado ? 'sí' : 'no'} · saldo: ${saldo.d.disponible}`,
);
const salir = await api('POST', '/datos/cuentas/salir', {}, token);
console.log(`sesión de comprobación cerrada: ${salir.estado}`);
