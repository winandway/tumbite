import {temporal} from './ampliar.mjs';
import { readFileSync as read } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes } from 'node:crypto';
import { setTimeout as esperar } from 'node:timers/promises';
import { validar, medir } from './medicion.mjs';

const nombre = 'divoox-preview-f13-global';
const host = 'https://' + nombre + '.divoox-global.workers.dev';
const { cuenta, base } = JSON.parse(process.env.F13_DESTINO);
const consumo = { cuenta, base, plan: 'Free' };
const exigir = (v, mensaje) => {
  if (!v) throw Error(mensaje);
};
const validarTodo = () => {
  exigir(consumo.cuenta === cuenta && consumo.base === base, 'Identidad inconsistente');
  validar(consumo);
};
const token = process.env.CLOUDFLARE_API_TOKEN;
exigir(
  token && process.env.GITHUB_REF === 'refs/heads/codex/f13-global-21dic',
  'Entorno no autorizado',
);
const hoy = new Date().toISOString().slice(0, 10);
exigir(hoy === '2026-12-23' && /^[a-f0-9]{32}$/.test(cuenta), 'Revisar plan y día');
const urlControl = host + '/f13/comprobar';
const control = (llave) =>
  fetch(urlControl, {
    headers: llave ? { 'x-carga-sondeo': llave } : {},
    redirect: 'error',
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  });
exigir((await control()).status === 403, 'El Worker no está cerrado');
console.log('Control sin llave rechazado 403');
const captura = JSON.parse(process.env.F13_CONSUMO);
for (const k of ['solicitudes', 'lecturas', 'escrituras', 'consulta']) consumo[k] = captura[k];
validarTodo();
console.log('Cuotas del panel verificadas');
const dir = 'scripts/escala/global/';
const cfg = JSON.parse(read(dir + 'wrangler.json'));
const paquete = read(dir + '.dist-worker/worker.js', 'utf8');
const js = paquete.replace(/(export\{[\w$]+ as default),[\w$]+ as prepararSQLiteLocal\};/, '$1};');
exigir(js !== paquete && cfg.name === nombre, 'Paquete inesperado');
const clave = randomBytes(32).toString('hex');
console.log('::add-mask::' + clave);
const api = async (ruta, init = {}) => {
  const res = await fetch('https://api.cloudflare.com/client/v4/accounts/' + cuenta + ruta, {
    ...init,
    headers: { ...init.headers, Authorization: 'Bearer ' + token },
    redirect: 'error',
    signal: AbortSignal.timeout(60000),
  });
  const json = await res.json().catch(() => null);
  exigir(
    res.ok && json?.success,
    'Cloudflare HTTP ' +
      res.status +
      ' códigos ' +
      JSON.stringify(json?.errors?.map((e) => e.code)),
  );
  return json.result;
};
const db = '/d1/database/' + base;
const consulta = async (sql) => {
  const [r] = await api(db + '/query', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sql }),
  });
  exigir(r.success && r.results.length === 1, 'Respuesta D1 inesperada');
  return r.results[0];
};
const info = await api(db);
exigir(info.uuid === base && info.name === nombre, 'Destino incorrecto');
const marca = await consulta(
  "SELECT destino,modo,(SELECT count(*) FROM sqlite_schema WHERE type='table' AND name NOT GLOB 'sqlite_*' AND name NOT GLOB '_cf_*') AS n FROM f13_aislamiento WHERE id=1",
);
exigir(
  marca.destino === nombre && marca.modo === 'sintetico' && marca.n === 524,
  'D1 ocupada o incorrecta',
);
const ajustes = await api('/workers/scripts/' + nombre + '/settings');
const bases = ajustes.bindings.filter((b) => b.type === 'd1');
exigir(
  bases.length === 1 &&
    bases[0].name === 'DB' &&
    bases[0].id === base &&
    ajustes.bindings.some((b) => b.name === 'VISTA_PREVIA_BASE' && b.text === nombre) &&
    ajustes.bindings.some((b) => b.name === 'LLAVE_F13' && b.type === 'secret_text') &&
    ajustes.bindings.length === 3,
  'Enlaces inesperados',
);
console.log('Aislamiento verificado');
const semilla =
  JSON.parse(
    read(dir + '.dist-worker/prueba.log', 'utf8')
      .split('\n')
      .find((l) => l.startsWith('F13D1 '))
      .slice(6),
  ).dir + '/semilla.sqlite';
const local = new DatabaseSync(semilla, { readOnly: true });
const sqlHuella = "SELECT valor FROM config WHERE clave='esquema_huella'";
const huella = local.prepare(sqlHuella).get().valor;
local.close();
exigir(
  huella.endsWith(':pruebas') && (await consulta(sqlHuella)).valor === huella,
  'Huella distinta',
);
const q = await consulta(
  "SELECT (SELECT count(*) FROM usuarios) n,(SELECT count(*) FROM repartidores) r,(SELECT count(*) FROM sesiones) s,(SELECT count(*) FROM pedidos) p,(SELECT count(*) FROM operaciones) o, (SELECT valor FROM config WHERE clave='vista_previa_base') destino FROM f13_importacion WHERE valido=1",
);
exigir(
  [300,500].includes(q.n) && q.r === q.n && q.s === q.n && q.p === 0 && q.o === 0 && q.destino === nombre,
  'Carga incompleta',
);
exigir((await consulta('PRAGMA quick_check')).quick_check === 'ok', 'Integridad D1');
const [fk] = await api(db + '/query', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ sql: 'PRAGMA foreign_key_check' }),
});
exigir(fk.success && fk.results.length === 0, 'Relaciones incorrectas');
console.log('D1 de ensayo verificada');
validarTodo();
async function publicar(sembrar) {
const form = new FormData();
form.append(
  'metadata',
  JSON.stringify({
    main_module: sembrar ? 'temporal.mjs' : 'entrada.mjs',
    compatibility_date: cfg.compatibility_date,
    compatibility_flags: cfg.compatibility_flags,
    observability: { enabled: false },
    bindings: [
      { type: 'd1', name: 'DB', id: base },
      { type: 'plain_text', name: 'VISTA_PREVIA_BASE', text: nombre },
      { type: 'secret_text', name: 'LLAVE_F13', text: clave },
    ],
  }),
);
for (const [archivo, contenido] of Object.entries({
  ...(sembrar ? {'temporal.mjs':temporal(Date.now())} : {}),
  'entrada.mjs': read(dir + 'entrada.mjs'),
  'lecturas.mjs': read(dir + 'lecturas.mjs'),
  'worker.mjs': js,
})) {
  form.append(archivo, new Blob([contenido], { type: 'application/javascript+module' }), archivo);
}
validarTodo();
await api('/workers/scripts/' + nombre, { method: 'PUT', body: form });
}
async function perfiles(n) {
 const ver=await consulta("SELECT COUNT(*) n FROM usuarios u JOIN sesiones s ON s.usuario_id=u.id JOIN repartidores r ON r.usuario_id=u.id WHERE u.rol='repartidor' AND u.id LIKE 'carga-arr-%' AND u.correo LIKE '%@carga.invalid' AND s.expira_en>datetime('now','+20 minutes')");
 exigir(ver.n===n,'Perfiles sintéticos no vigentes');
}
await perfiles(q.n);
if(q.n===300){
 try{
   await publicar(true);
   await esperar(35000);
   exigir((await control(clave)).ok,'Propagación inicial');
   const alta=await fetch(host+'/f13/alta500',{method:'POST',headers:{'x-carga-sondeo':clave},redirect:'error',signal:AbortSignal.timeout(15000)});
   exigir(alta.status===204,'Alta no confirmada '+alta.status);
   console.log('200 altas de prueba en un lote');
 }finally{await publicar(false)}
}else await publicar(false);
await perfiles(500);
console.log('Worker de ensayo publicado');
await esperar(35000);
let estables = 0;
for (let i = 0; i < 20 && estables < 3; i++) {
  await esperar(3000);
  const sin = await control();
  const estados = await Promise.all(
    Array.from({ length: 5 }, async () => {
      const con = await control(clave);
      const marca = con.ok ? await con.json().catch(() => null) : null;
      return con.ok &&
        marca?.destino === nombre &&
        marca?.modo === 'sintetico' &&
        marca?.huella === huella
        ? 200
        : con.ok
          ? 0
          : con.status;
    }),
  );
  console.log('Control', sin.status, estados.join(','));
  estables = sin.status === 403 && estados.every((e) => e === 200) ? estables + 1 : 0;
}
exigir(estables === 3, 'Propagación pendiente o control incorrecto');
console.log('Control estable con y sin llave');
const r = await medir(consumo, clave);
for (const g of [r.resultado.nuevo, r.resultado.viejo]) delete g.errores;
console.log('F13_RESULTADO ' + JSON.stringify(r));
exigir(r.aprobado, 'No cumple los umbrales');
