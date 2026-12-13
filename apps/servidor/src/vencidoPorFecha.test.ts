import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { colorDeFoto, lecturaGuardadaConFecha, vencidoPorFecha } from './verificacionIa';

/**
 * C-VENCIDO-POR-FECHA (1 dic 2026, Richard: una licencia que vence el 2029-04-08 salió «Parece
 * vencido»). El modelo leyó bien la fecha y, en la misma respuesta, dijo «vencido: si». Cuando hay una
 * fecha legible, manda la fecha frente a hoy. La comprobación nunca rechaza: solo cambia color y aviso.
 */
const lectura = (vence: string, vencido: 'si' | 'no' | 'no_se_ve') => ({
  clase: 'licencia_frente' as const,
  legible: true,
  vencido,
  vence,
  fotoDeOtraFoto: false,
  confianza: 100,
  vencidoDesconocido: false,
});

describe('C-VENCIDO-POR-FECHA: la fecha leída manda sobre el «vencido» del modelo', () => {
  it('vence en 2029 y el modelo dijo «si»: no está vencido, y la foto no sale en rojo', () => {
    const l = vencidoPorFecha(lectura('2029-04-08', 'si'), '2026-12-01');
    expect(l.vencido).toBe('no');
    expect(colorDeFoto('licencia_frente', l)).toBe('verde');
  });

  it('venció ayer y el modelo dijo «no»: sí está vencido', () => {
    expect(vencidoPorFecha(lectura('2026-11-30', 'no'), '2026-12-01').vencido).toBe('si');
  });

  it('vence hoy: todavía vale', () => {
    expect(vencidoPorFecha(lectura('2026-12-01', 'si'), '2026-12-01').vencido).toBe('no');
  });

  it('sin fecha legible, o una fecha imposible, queda lo que dijo el modelo', () => {
    expect(vencidoPorFecha(lectura('', 'si'), '2026-12-01').vencido).toBe('si');
    expect(vencidoPorFecha(lectura('08/04/2029', 'si'), '2026-12-01').vencido).toBe('si');
    expect(vencidoPorFecha(lectura('2029-02-31', 'si'), '2026-12-01').vencido).toBe('si');
  });

  it('una lectura YA guardada se corrige al mostrarla (sin escribir nada)', () => {
    const guardada = { ...lectura('2029-04-08', 'si'), numero: 'V-00.000.000' };
    expect(lecturaGuardadaConFecha(guardada, '2026-12-01')?.vencido).toBe('no');
    expect(lecturaGuardadaConFecha(null, '2026-12-01')).toBeNull();
  });

  it('candado: la foto nueva, la ficha, la bandeja y los rezagados usan la fecha', () => {
    const src = (f: string) => readFileSync(join(__dirname, f), 'utf8');
    expect(src('verificacionIa.ts')).toMatch(/const lectura = vencidoPorFecha\(r\.data, hoy\(\)\)/);
    expect(src('rutas/kyc.ts')).toContain('lecturaGuardadaConFecha(');
    expect(src('rutas/kycBandeja.ts')).toContain('lecturaGuardadaConFecha(');
    // C-REZAGADOS-IA-VACIA: la lectura va protegida con json_valid (una foto sin IA guarda '').
    expect(src('rezagados.ts')).toContain(
      "json_extract(CASE WHEN json_valid(vd.ia_json) THEN vd.ia_json END, '$.vence') >= date('now')",
    );
  });
});
