#!/usr/bin/env node
// C-REGALO-ANUNCIO-VIVO de PUNTA A PUNTA en la vista previa de la rama: como quedó producción el 10 dic
// (sin corte general, Valencia y Maracay a 2 US$, El Vigía apagada), un cliente nuevo de Valencia y otro
// de Maracay se registran, confirman su celular y reciben 2 US$; uno de El Vigía no recibe nada; la web
// anuncia solo esas dos ciudades y la campaña de 5 US$ queda terminada. Al final deja todo como estaba.
// Solo corre contra una vista previa (necesita su secreto del reloj).
// Uso: URL_PRUEBAS=https://divoox-preview-<rama>.windoce1.workers.dev RELOJ_SECRETO=… node scripts/staging/probar-bienvenida-ciudad.mjs
import { createHash, randomBytes } from 'node:crypto';
import { pedirConReintento } from './pedirConReintento.mjs';

const URL_PRUEBAS = (process.env.URL_PRUEBAS ?? '').replace(/\/$/, '');
if (!/^https:\/\/divoox-preview-[a-z0-9-]+\.windoce1\.workers\.dev$/.test(URL_PRUEBAS)) {
  console.error('PARADA: esto solo corre contra la vista previa de una rama.');
  process.exit(1);
}
const SECRETO = process.env.RELOJ_SECRETO ?? '';
if (!SECRETO) {
  console.error('Falta RELOJ_SECRETO.');
  process.exit(1);
}

async function pedir(metodo, ruta, cuerpo, cabeceras = {}) {
  const r = await pedirConReintento(`${URL_PRUEBAS}${ruta}`, {
    method: metodo,
    headers: { 'content-type': 'application/json', 'x-idioma': 'es', ...cabeceras },
    body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
  });
  const d = await r.json().catch(() => ({}));
  return { estado: r.status, d };
}
const exigir = (cond, texto) => {
  if (!cond) throw new Error(texto);
};
const huella = (t) => createHash('sha256').update(t).digest('hex');
async function sql(consulta) {
  const r = await pedir(
    'POST',
    '/datos/interno/diagnostico/sql',
    { sql: consulta },
    { 'x-reloj-secreto': SECRETO },
  );
  exigir(r.estado === 200, `sql: ${r.estado} ${r.d.error ?? ''} · ${consulta.slice(0, 80)}`);
  return r.d.results ?? [];
}

const VAL = 'VE-CAR-VALENCIA';
const MAR = 'VE-ARA-MARACAY';
const VIG = 'VE-MER-ELVIGIA';
const CIUDADES = new Map([
  [VAL, 'Valencia'],
  [MAR, 'Maracay'],
  [VIG, 'El Vigía'],
]);
const ZONAS = `'${VAL}', '${MAR}', '${VIG}'`;
const sufijo = randomBytes(5).toString('hex');
const CONFIG = ['bono_bienvenida_fin_clientes', 'regalo_todas_las_cuentas'];
const casos = [];
const comillas = (v) => (v === null ? 'NULL' : `'${String(v).replace(/'/g, "''")}'`);

const configAntes = await sql(
  `SELECT clave, valor FROM config WHERE clave IN ('${CONFIG.join("', '")}')`,
);
const reglasAntes = await sql(
  `SELECT * FROM saldo_reglas_regalo WHERE tipo = 'bienvenida' AND zona_id IS NOT NULL`,
);

async function clienteNuevo(zona, n) {
  const r = await pedir('POST', '/datos/cuentas/registro', {
    nombre: 'Soporte Prueba',
    correo: `zz-ra-${sufijo}-${n}@prueba.invalid`,
    clave: `Prueba-${sufijo}-9`,
    rol: 'cliente',
    idioma: 'es',
  });
  exigir(r.estado === 201, `registro: ${r.estado} ${r.d.error ?? ''}`);
  const id = r.d.usuario.id;
  const tel = `58400${String(Date.now() % 1_000_000).padStart(6, '0')}${n}`;
  await sql(
    `UPDATE usuarios SET zona_id = '${zona}', telefono = '+${tel}', telefono_canonico = '${tel}' WHERE id = '${id}'`,
  );
  await sql(
    `INSERT OR REPLACE INTO codigos_telefono (usuario_id, telefono, codigo_hash) VALUES ('${id}', '+${tel}', '${huella(`${id}:123456`)}')`,
  );
  const v = await pedir(
    'POST',
    '/datos/cuentas/telefono/verificar',
    { codigo: '123456' },
    { authorization: `Bearer ${r.d.token}`, 'x-aparato': `zz-aparato-${sufijo}-${n}` },
  );
  exigir(v.estado === 200, `confirmar celular: ${v.estado} ${v.d.error ?? ''}`);
  const s = await sql(
    `SELECT COALESCE(SUM(monto_inicial), 0) AS s FROM saldo_cliente_lotes WHERE cliente_id = '${id}' AND origen = 'bienvenida'`,
  );
  return Number(s[0]?.s ?? 0);
}

try {
  // La vista previa tiene su propia base: se deja como producción el 10 dic.
  await sql(`UPDATE saldo_reglas_regalo SET encendida = 0 WHERE tipo = 'bienvenida'`);
  for (const [id, nombre] of CIUDADES) {
    await sql(
      `INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa) VALUES ('${id}', '${nombre}', 'VE', 'USD', 'America/Caracas', 10, -68, 20, 1)`,
    );
    await sql(`DELETE FROM saldo_reglas_regalo WHERE tipo = 'bienvenida' AND zona_id = '${id}'`);
    await sql(
      `INSERT INTO saldo_reglas_regalo (id, tipo, zona_id, monto, moneda, vigencia_dias, encendida, presupuesto, tope_diario) VALUES ('bienvenida:${id}', 'bienvenida', '${id}', 200, 'USD', 30, ${id === VIG ? 0 : 1}, 100000, 100000)`,
    );
  }
  await sql(`INSERT OR REPLACE INTO config (clave, valor) VALUES ('${CONFIG[0]}', '')`);
  await sql(`DELETE FROM config WHERE clave = '${CONFIG[1]}'`);

  for (const [zona, esperado, n] of [
    [VAL, 200, 1],
    [MAR, 200, 2],
    [VIG, 0, 3],
  ]) {
    const recibe = await clienteNuevo(zona, n);
    exigir(recibe === esperado, `${CIUDADES.get(zona)}: esperaba ${esperado} y recibió ${recibe}`);
    casos.push(`un cliente nuevo de ${CIUDADES.get(zona)} recibe ${recibe} centavos`);
  }

  const pub = await pedir('GET', '/datos/publico');
  const lista = (pub.d.bienvenidaCiudades ?? []).map((c) => `${c.ciudad}:${c.monto}`).join(' ');
  exigir(lista === 'Maracay:200 Valencia:200', `la web anuncia: ${lista}`);
  exigir(pub.d.bonoBienvenida?.vigente === false, 'la web todavía anuncia los 5 US$');
  casos.push('la web anuncia solo Maracay y Valencia, con 2 US$, y no los 5 US$');
} finally {
  // Las reglas y la configuración quedan como estaban.
  await sql(`DELETE FROM saldo_reglas_regalo WHERE tipo = 'bienvenida' AND zona_id IN (${ZONAS})`);
  for (const r of reglasAntes) {
    await sql(
      `INSERT OR REPLACE INTO saldo_reglas_regalo (${Object.keys(r).join(', ')}) VALUES (${Object.values(r).map(comillas).join(', ')})`,
    );
  }
  await sql(`DELETE FROM config WHERE clave IN ('${CONFIG.join("', '")}')`);
  for (const c of configAntes)
    await sql(
      `INSERT INTO config (clave, valor) VALUES (${comillas(c.clave)}, ${comillas(c.valor)})`,
    );
}
console.log(JSON.stringify({ ok: true, casos }, null, 2));
