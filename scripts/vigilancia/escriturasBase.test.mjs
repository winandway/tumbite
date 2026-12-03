import { describe, expect, it } from 'vitest';
import { TOPE_DIARIO, avisoDelDia, ayerUtc, repartoPorTabla, tablaDe } from './escrituras-base.mjs';

/**
 * C-ALARMA-ESCRITURAS (3 dic 2026, Gerencia): la alarma diaria avisa a Gerencia cuando la base de
 * producción pasa del 80 % del tope de escrituras, con las tablas culpables.
 */
const g = (query, rowsWritten) => ({ sum: { rowsWritten }, dimensions: { query } });

describe('C-ALARMA-ESCRITURAS', () => {
  it('reconoce la tabla y el tipo de cada escritura', () => {
    expect(tablaDe('INSERT INTO ubicaciones_recientes (a) VALUES (?)')).toEqual({
      tabla: 'ubicaciones_recientes',
      tipo: 'INSERT',
    });
    expect(tablaDe('INSERT OR IGNORE INTO saldo_cliente_lotes (id) SELECT ?1')?.tabla).toBe(
      'saldo_cliente_lotes',
    );
    expect(tablaDe('UPDATE repartidores SET lat = ? WHERE usuario_id = ?')?.tipo).toBe('UPDATE');
    expect(tablaDe('DELETE FROM ubicaciones_recientes WHERE x')).toEqual({
      tabla: 'ubicaciones_recientes',
      tipo: 'DELETE',
    });
    expect(tablaDe('SELECT 1')).toBeNull();
  });

  it('suma por tabla y tipo, de mayor a menor', () => {
    const r = repartoPorTabla([
      g('INSERT INTO ubicaciones_recientes (a) VALUES (?)', 2760),
      g('UPDATE repartidores SET lat = ?', 1200),
      g('UPDATE repartidores SET conectado = ?', 920),
      g('SELECT * FROM x', 0),
    ]);
    expect(r.total).toBe(4880);
    expect(r.tablas[0]).toEqual({ clave: 'INSERT ubicaciones_recientes', filas: 2760 });
    expect(r.tablas[1]).toEqual({ clave: 'UPDATE repartidores', filas: 2120 });
  });

  it('avisa desde el 80 % del tope, con las tablas culpables; por debajo, calla', () => {
    const debajo = repartoPorTabla([g('INSERT INTO a (x) VALUES (?)', TOPE_DIARIO * 0.79)]);
    expect(avisoDelDia('2026-12-01', debajo)).toBeNull();
    const cerca = repartoPorTabla([
      g('INSERT INTO ubicaciones_recientes (x) VALUES (?)', 5000),
      g('UPDATE repartidores SET lat = ?', 3100),
    ]);
    const aviso = avisoDelDia('2026-12-02', cerca);
    expect(aviso).toContain('🟡');
    expect(aviso).toContain('81 %');
    expect(aviso).toContain('INSERT ubicaciones_recientes');
    const encima = repartoPorTabla([g('INSERT INTO ubicaciones_recientes (x) VALUES (?)', 19_320)]);
    expect(avisoDelDia('2026-12-02', encima)).toContain('🔴');
  });

  it('mide el día de ayer en UTC', () => {
    expect(ayerUtc(new Date('2026-12-03T06:30:00Z'))).toBe('2026-12-02');
  });
});
