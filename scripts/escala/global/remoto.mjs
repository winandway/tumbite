import { readFileSync as read } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes } from 'node:crypto';
import { setTimeout as esperar } from 'node:timers/promises';
import { validar, medir } from './medicion.mjs';

const nombre = 'divoox-preview-f13-global';
const host = 'https://' + nombre + '.divoox-global.workers.dev';
const { cuenta, base } = JSON.parse(process.env.F13_DESTINO);
const consumo = { cuenta, base, ...JSON.parse(process.env.F13_CONSUMO) };
const exigir = (v, mensaje) => {
  if (!v) throw Error(mensaje);
};
// El panel D1 puede tardar en reflejar la importación. Reservar el doble
// de las 9.999 celdas SQLite observadas y margen para lecturas de control.
consumo.escrituras += 20000;
consumo.lecturas += 500000;
const validarTodo = () => {
  exigir(consumo.cuenta === cuenta && consumo.base === base, 'Identidad inconsistente');
  validar(consumo);
};
validarTodo();
const token = process.env.CLOUDFLARE_API_TOKEN;
exigir(
  token && process.env.GITHUB_REF === 'refs/heads/codex/f13-global-21dic',
  'Entorno no autorizado',
);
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
const anterior = await fetch(host, { redirect: 'error', signal: AbortSignal.timeout(8000) });
exigir(
  anterior.ok && (await anterior.text()).trim() === 'Hello World!',
  'Worker ocupado o no disponible',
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
  huella?.endsWith(':pruebas') && (await consulta(sqlHuella)).valor === huella,
  'Huella distinta',
);
const q = await consulta(
  "SELECT (SELECT count(*) FROM usuarios) n,(SELECT count(*) FROM repartidores) r,(SELECT count(*) FROM sesiones) s,(SELECT count(*) FROM pedidos) p,(SELECT count(*) FROM operaciones) o, (SELECT valor FROM config WHERE clave='vista_previa_base') destino FROM f13_importacion WHERE valido=1",
);
exigir(
  q.n === 300 && q.r === 300 && q.s === 300 && q.p === 0 && q.o === 0 && q.destino === nombre,
  'Carga incompleta',
);
exigir((await consulta('PRAGMA quick_check')).quick_check === 'ok', 'Integridad D1');
const [fk] = await api(db + '/query', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ sql: 'PRAGMA foreign_key_check' }),
});
exigir(fk.success && fk.results.length === 0, 'Relaciones incorrectas');
console.log('D1 verificada con 300 perfiles sintéticos');
const form = new FormData();
form.append(
  'metadata',
  JSON.stringify({
    main_module: 'worker.js',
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
form.append('worker.js', new Blob([js], { type: 'application/javascript+module' }), 'worker.js');
validarTodo();
await api('/workers/scripts/' + nombre, { method: 'PUT', body: form });
console.log('Worker de ensayo publicado');
let cerrado = false;
for (let i = 0; i < 10 && !cerrado; i++) {
  await esperar(2000);
  cerrado =
    (await fetch(host + '/f13/comprobar', { redirect: 'error', signal: AbortSignal.timeout(8000) }))
      .status === 403;
}
exigir(cerrado, 'Verificar propagación');
const r = await medir(consumo, clave);
for (const g of [r.resultado.nuevo, r.resultado.viejo]) delete g.errores;
console.log('F13_RESULTADO ' + JSON.stringify(r));
exigir(r.aprobado, 'No cumple los umbrales');
