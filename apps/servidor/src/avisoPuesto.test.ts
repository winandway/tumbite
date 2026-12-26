import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { conductorDeMoto } from './pruebas/conductorMoto';

/**
 * C-AVISO-PUESTO (26 dic 2026) — todos los países. Driver cuenta que puso el aviso de la oferta: una
 * escritura por oferta, solo en la suya, sin tocar nada más.
 */
const ZONA = 'US-FL-MIAMI';
const ORIGEN = { lat: 25.7617, lng: -80.1918, direccion: 'Punto de recogida' };
const DESTINO = { lat: 25.79, lng: -80.13, direccion: 'Destino del viaje' };

afterEach(() => vi.unstubAllGlobals());

async function escenario() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Pasajero Uno');
  await m.llamar('PUT', '/datos/admin/servicios/moto', { estado: 'disponible' }, admin.token);
  await m.llamar(
    'PUT',
    `/datos/admin/servicios/moto/zonas/${ZONA}`,
    { estado: 'disponible' },
    admin.token,
  );
  await m.llamar(
    'POST',
    '/datos/admin/viajes/tarifas',
    {
      servicio: 'moto',
      zona: ZONA,
      tarifa: { base: 150, porKm: 60, porMinuto: 12, minimo: 400 },
      motivo: 'Tarifa de prueba',
    },
    admin.token,
  );
  const a = await conductorDeMoto(m, ORIGEN);
  const cot = (
    await m.llamar(
      'POST',
      '/datos/viajes/cotizar',
      { servicio: 'moto', origen: ORIGEN, destino: DESTINO },
      cliente.token,
    )
  ).datos.cotizacion;
  const op = (
    await m.llamar(
      'POST',
      '/datos/viajes',
      { cotizacionId: cot.id, metodoPago: 'efectivo' },
      cliente.token,
    )
  ).datos.viaje.id as string;
  const marcar = (token: string, codigo: unknown = 'nativo:ok', id = op) =>
    m.llamar('POST', `/datos/conductor/ofertas/${id}/aviso-puesto`, { codigo }, token);
  const fila = () =>
    m.DB.prepare('SELECT * FROM ofertas_operacion WHERE operacion_id = ? AND conductor_id = ?')
      .bind(op, a.id)
      .first<Record<string, unknown>>();
  const escritas = async () =>
    Number((await m.DB.prepare('SELECT total_changes() AS n').first<{ n: number }>())?.n);
  const q = (sql: string, ...v: unknown[]) =>
    m.DB.prepare(sql)
      .bind(...v)
      .run();
  expect((await fila())?.estado).toBe('ofrecida');
  return { m, a, cliente, op, marcar, fila, escritas, q };
}

describe('C-AVISO-PUESTO: la marca en la oferta', () => {
  it('anota la hora y el código, y no cambia nada más de la oferta', async () => {
    const e = await escenario();
    const antes = await e.fila();
    expect((await e.marcar(e.a.token, 'nativo:canal')).estado).toBe(200);
    const { puesta_en, ...resto } = (await e.fila())!;
    expect(puesta_en).toMatch(/^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/);
    expect(resto).toEqual({ ...antes, puesta_en: undefined, puesta_codigo: 'nativo:canal' });
  });

  it('dos avisos de la misma oferta: una sola escritura, y manda el primero', async () => {
    const e = await escenario();
    // La primera petición de la sesión puede anotar su visita: fuera de la cuenta.
    await e.m.llamar('GET', `/datos/conductor/ofertas/${e.op}/estado`, undefined, e.a.token);
    const n0 = await e.escritas();
    await e.marcar(e.a.token, 'nativo:ok');
    expect((await e.escritas()) - n0).toBe(1);
    await e.marcar(e.a.token, 'normal:silencio');
    await e.marcar(e.a.token, 'nativo:ok');
    expect((await e.escritas()) - n0).toBe(1);
    expect((await e.fila())?.puesta_codigo).toBe('nativo:ok');
  });

  it('una oferta ajena o que no existe no escribe nada ni crea filas', async () => {
    const e = await escenario();
    const otro = await conductorDeMoto(e.m, { lat: 26.5, lng: -81.5 });
    await e.m.llamar('GET', `/datos/conductor/ofertas/${e.op}/estado`, undefined, otro.token);
    const n0 = await e.escritas();
    expect((await e.marcar(otro.token)).estado).toBe(200);
    expect((await e.marcar(e.a.token, 'nativo:ok', 'no-existe')).estado).toBe(200);
    expect((await e.escritas()) - n0).toBe(0);
    expect((await e.fila())?.puesta_en).toBeNull();
    const filas = await e.m.DB.prepare('SELECT COUNT(*) AS n FROM ofertas_operacion').first();
    expect(filas).toEqual({ n: 1 });
  });

  it('solo un conductor con sesión y solo un código de la lista', async () => {
    const e = await escenario();
    expect((await e.marcar('')).estado).toBe(401);
    expect((await e.marcar(e.cliente.token)).estado).toBe(403);
    for (const codigo of ['nativo', 'otro:ok', '', 7, undefined, 'nativo:ok; mi correo'])
      expect((await e.marcar(e.a.token, codigo)).estado, String(codigo)).toBe(400);
    expect((await e.fila())?.puesta_en).toBeNull();
  });

  it('si la base falla al anotar, Driver recibe un sí y la oferta sigue abierta', async () => {
    const e = await escenario();
    await e.q(
      `CREATE TRIGGER falla_marca BEFORE UPDATE OF puesta_en ON ofertas_operacion
       WHEN NEW.puesta_en IS NOT NULL BEGIN SELECT RAISE(ABORT, 'base ocupada'); END`,
    );
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect((await e.marcar(e.a.token)).estado).toBe(200);
    expect(error).toHaveBeenCalled();
    error.mockRestore();
    expect(await e.fila()).toMatchObject({ estado: 'ofrecida', puesta_en: null });
    expect(await e.a.paso(e.op, 'aceptar')).toBe(200);
  });

  it('la segunda vuelta de la misma oferta arranca limpia y se puede marcar otra vez', async () => {
    const e = await escenario();
    await e.marcar(e.a.token, 'no:avisos');
    await e.q(
      "UPDATE ofertas_operacion SET expira_en = datetime('now', '-40 seconds') WHERE operacion_id = ?",
      e.op,
    );
    await e.m.llamar('GET', '/datos/conductor/operaciones/ofertas', undefined, e.a.token);
    expect(await e.fila()).toMatchObject({
      estado: 'ofrecida',
      intentos: 2,
      puesta_en: null,
      puesta_codigo: null,
    });
    await e.marcar(e.a.token, 'nativo:ok');
    expect((await e.fila())?.puesta_codigo).toBe('nativo:ok');
  });
});

describe('C-AVISO-PUESTO: es solo una medida', () => {
  it('ningún otro archivo del servidor lee la marca, y el despacho solo la limpia', () => {
    const usan = (readdirSync(__dirname, { recursive: true }) as string[])
      .filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))
      .filter((f) => /\bpuesta_(en|codigo)\b/.test(readFileSync(join(__dirname, f), 'utf8')))
      .sort();
    expect(usan).toEqual(['avisoPuesto.ts', 'esquema.ts', 'esquemaColumnas.ts', 'operaciones.ts']);
    const despacho = readFileSync(join(__dirname, 'operaciones.ts'), 'utf8');
    expect(despacho.match(/\bpuesta_(en|codigo)\b.*/g)).toEqual([
      'puesta_en = NULL, puesta_codigo = NULL,',
    ]);
  });

  it('la consulta del candado separa cada caso; una Driver vieja nunca sale como «no llegó»', async () => {
    const e = await escenario();
    const candado = readFileSync(
      join(__dirname, '../../../docs/candados/C-AVISO-PUESTO.md'),
      'utf8',
    );
    const sql = /```sql\n([\s\S]*?);\n```/.exec(candado)![1]!;
    const leer = async (desde: string) =>
      (
        await e.m.DB.prepare(sql.replace('999999', desde)).all<{
          version: string;
          que_paso: string;
        }>()
      ).results.map((r) => [r.version, r.que_paso]);
    await e.q(
      "INSERT INTO dispositivos (token, usuario_id, plataforma, app, capacidades) VALUES ('t-1', ?, 'android', 'repartidor', 'ofertas-bucle,oferta-pantalla-completa')",
      e.a.id,
    );
    await e.q('DELETE FROM conexion_intentos');
    const caso = async (version: string, set: string) => {
      await e.q('DELETE FROM conexion_intentos');
      await e.q(
        "INSERT INTO conexion_intentos (conductor_id, evento, motivo, origen, plataforma, version, en) VALUES (?, 'conectado', 'ok', 'conductor', 'android', ?, datetime('now', '-1 hour'))",
        e.a.id,
        version,
      );
      await e.q(
        `UPDATE ofertas_operacion SET estado = 'vencida', aviso_estado = 'enviado', vista_en = NULL,
           puesta_en = NULL, puesta_codigo = NULL`,
      );
      if (set) await e.q(`UPDATE ofertas_operacion SET ${set}`);
      return leer('200');
    };
    const puesta = (c: string) => `puesta_en = datetime('now'), puesta_codigo = '${c}'`;
    expect(await caso('0.1.200', '')).toEqual([['0.1.200', 'no_llego']]);
    expect(await caso('0.1.1000', '')).toEqual([['0.1.1000', 'no_llego']]);
    expect(await caso('0.1.199', '')).toEqual([['0.1.199', 'no_se_sabe']]);
    expect(await caso('0.1.99', '')).toEqual([['0.1.99', 'no_se_sabe']]);
    expect(await caso('0.1.200', "aviso_estado = 'sin_telefono'")).toEqual([
      ['0.1.200', 'no_se_mando'],
    ]);
    for (const c of ['no:avisos', 'nativo:canal', 'normal:vibracion', 'no:ok', 'no:nd'])
      expect(await caso('0.1.200', puesta(c)), c).toEqual([['0.1.200', 'llego_sin_poder_sonar']]);
    expect(await caso('0.1.200', puesta('nativo:nd'))).toEqual([
      ['0.1.200', 'llego_sin_saber_si_podia_sonar'],
    ]);
    expect(await caso('0.1.200', puesta('nativo:ok'))).toEqual([
      ['0.1.200', 'llego_y_no_contesto'],
    ]);
    expect(await caso('0.1.150', "vista_en = datetime('now')")).toEqual([
      ['0.1.150', 'llego_y_no_contesto'],
    ]);
    // Sin poner el número de la primera versión, o si la oferta le llega como aviso normal: no se sabe.
    await caso('0.1.200', '');
    expect(await leer('999999')).toEqual([['0.1.200', 'no_se_sabe']]);
    await e.q("UPDATE dispositivos SET capacidades = 'ofertas-bucle'");
    expect(await leer('200')).toEqual([['0.1.200', 'no_se_sabe']]);
  });
});
