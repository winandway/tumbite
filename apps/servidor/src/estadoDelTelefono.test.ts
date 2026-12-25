import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { reiniciarEsquema } from './esquema';

/**
 * C-ESTADO-DEL-TELEFONO (25 dic 2026) — todos los países · Driver Android.
 * La app cuenta con qué permisos trabaja y cada corte de ubicación del que se recupera. Presupuesto de
 * la nube: una escritura como mucho por llamada, y ninguna si nada cambió.
 */
const APP = { 'x-tumbite-app': 'repartidor/0.1.200 android' };
const ESTADO = { android: '13', ubicFondo: true, batOptimizada: false, ahorroEnergia: false };

async function conTelefono() {
  const m = mundo();
  const c = await m.cuenta('repartidor', 'Soporte Divoox');
  const r = await m.llamar(
    'POST',
    '/datos/cuentas/dispositivo',
    { token: 'ExponentPushToken[estado-del-telefono]', plataforma: 'android' },
    c.token,
    APP,
  );
  expect(r.estado).toBe(200);
  const fila = () =>
    m.DB.prepare(
      'SELECT android, ubic_fondo, bat_optimizada, ahorro_energia, estado_en, corte_s, corte_origen, corte_en, cortes FROM dispositivos',
    ).first<Record<string, string | number | null>>();
  return { m, c, fila };
}

describe('C-ESTADO-DEL-TELEFONO', () => {
  it('guarda los permisos del teléfono y no vuelve a escribir si nada cambió', async () => {
    const { m, c, fila } = await conTelefono();
    const a = await m.llamar('POST', '/datos/cuentas/dispositivo/estado', ESTADO, c.token, APP);
    expect(a.datos).toEqual({ ok: true, guardado: true });
    expect(await fila()).toMatchObject({
      android: '13',
      ubic_fondo: 1,
      bat_optimizada: 0,
      ahorro_energia: 0,
      corte_s: null,
      cortes: 0,
    });
    const b = await m.llamar('POST', '/datos/cuentas/dispositivo/estado', ESTADO, c.token, APP);
    expect(b.datos).toEqual({ ok: true, guardado: false });
    // Cambió algo (le puso ahorro de batería a Driver): sí se escribe.
    const d = await m.llamar(
      'POST',
      '/datos/cuentas/dispositivo/estado',
      { ...ESTADO, batOptimizada: true },
      c.token,
      APP,
    );
    expect(d.datos).toEqual({ ok: true, guardado: true });
    expect((await fila())?.bat_optimizada).toBe(1);
  });

  it('cada corte queda anotado con su duración y quién lo revivió, y se cuentan', async () => {
    const { m, c, fila } = await conTelefono();
    for (const corte of [
      { s: 420, origen: 'pantalla' },
      { s: 900, origen: 'tarea' },
    ]) {
      const r = await m.llamar(
        'POST',
        '/datos/cuentas/dispositivo/estado',
        { ...ESTADO, corte },
        c.token,
        APP,
      );
      expect(r.datos).toEqual({ ok: true, guardado: true });
    }
    const f = await fila();
    expect(f).toMatchObject({ corte_s: 900, corte_origen: 'tarea', cortes: 2 });
    expect(f?.corte_en).toBeTruthy();
  });

  it('sin teléfono registrado no crea nada, y un dato mal escrito se rechaza', async () => {
    const m = mundo();
    const c = await m.cuenta('repartidor', 'Soporte Divoox');
    const r = await m.llamar('POST', '/datos/cuentas/dispositivo/estado', ESTADO, c.token, APP);
    expect(r.datos).toEqual({ ok: true, guardado: false });
    const n = await m.DB.prepare('SELECT COUNT(*) n FROM dispositivos').first<{ n: number }>();
    expect(n?.n).toBe(0);
    const mal = await m.llamar(
      'POST',
      '/datos/cuentas/dispositivo/estado',
      { ...ESTADO, corte: { s: 0, origen: 'otro' } },
      c.token,
      APP,
    );
    expect(mal.estado).toBe(400);
    expect((await m.llamar('POST', '/datos/cuentas/dispositivo/estado', ESTADO)).estado).toBe(401);
  });

  it('una base que ya existía recibe sola las columnas nuevas', async () => {
    const m = mundo();
    for (const col of ['android', 'ubic_fondo', 'bat_optimizada', 'corte_s', 'cortes'])
      await m.DB.prepare(`ALTER TABLE dispositivos DROP COLUMN ${col}`).run();
    reiniciarEsquema();
    const salud = await m.llamar('GET', '/datos/salud');
    expect(salud.datos.piezas.esquema).toBe('ok');
    const cols = await m.DB.prepare("SELECT name FROM pragma_table_info('dispositivos')").all<{
      name: string;
    }>();
    expect(cols.results.map((x) => x.name)).toEqual(
      expect.arrayContaining([
        'android',
        'ubic_fondo',
        'bat_optimizada',
        'ahorro_energia',
        'estado_en',
        'corte_s',
        'corte_origen',
        'corte_en',
        'cortes',
      ]),
    );
  });
});
