import assert from 'node:assert/strict';
import { medir, validar, evaluar } from './medicion.mjs';
import cfg from './wrangler.json' with { type: 'json' };
const c = {
  cuenta: cfg.account_id,
  base: cfg.d1_databases[0].database_id,
  plan: 'Free',
  consulta: new Date().toISOString(),
  solicitudes: 100,
  lecturas: 2000,
  escrituras: 300,
};
validar(c);
for (const cambio of [
  { cuenta: 'otra' },
  { base: 'otra' },
  { plan: 'Paid' },
  { consulta: '2000-01-01' },
  { lecturas: undefined },
  { solicitudes: 60000 },
  { escrituras: 80000 },
]) {
  assert.throws(() => validar({ ...c, ...cambio }));
}
let veces = 0;
globalThis.fetch = async () => {
  veces++;
  return Response.json({ destino: 'otra' });
};
await assert.rejects(medir(c, ''), /llave/);
assert.equal(veces, 0);
await assert.rejects(medir(c, 'x'.repeat(32)), /Marca/);
assert.equal(veces, 1);
const grupo = (n) => ({
  aperturas: n,
  iniciosPrimerMinuto: n,
  erroresApertura: 0,
  peticiones: 2000,
  saturaciones: 0,
  otros5xx: 0,
  agotadas: 0,
  fallosHttp: 0,
  datosEnPantalla: { bien: n * 40, mal: 0 },
  esencialesMedidos: n,
  esencialMs: { p95: 1500 },
});
const r = { conectados: 500, viejos: 25, minutos: 5, nuevo: grupo(475), viejo: grupo(25) };
assert.equal(evaluar(r), true);
for (const cambio of [
  { saturaciones: 1 },
  { fallosHttp: 2 },
  { iniciosPrimerMinuto: 474 },
  { esencialMs: { p95: 1501 } },
  { datosEnPantalla: { bien: 18999, mal: 1 } },
])
  assert.equal(evaluar({ ...r, nuevo: { ...r.nuevo, ...cambio } }), false);
process.stdout.write('Controles de destino, cuotas y certificación correctos. Sin red.\n');

const azar = Math.random;
try {
  Math.random = () => 0;
  let solicitudes = 0;
  globalThis.fetch = async () => {
    solicitudes++;
    if (solicitudes===1) return Response.json({destino:'divoox-preview-f13-global',modo:'sintetico',huella:'test:pruebas'});
    return new Response('prueba',{status:503});
  };
  const corte = await medir({...c,consulta:new Date().toISOString()},'x'.repeat(32));
  assert.equal(corte.aprobado,false);
  assert.equal(corte.medicionCompleta,false);
  assert.match(corte.parada,/^HTTP 503/);
  const {nuevo,viejo}=corte.resultado;
  assert.equal(corte.enviados,solicitudes);
  assert.equal(nuevo.peticiones + viejo.peticiones,solicitudes - 1);
  assert.equal(nuevo.agotadas + viejo.agotadas,0);
  assert.ok(corte.duracionRealMs < 30000);
  console.log('Corte 503 sin intentos contabilizados tras el cierre.');
} finally { Math.random = azar; }
