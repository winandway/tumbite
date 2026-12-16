// C-SEMAFORO-COMPARA-ANTES (16 dic 2026, Gerencia): el semáforo de producción compara la salud de ANTES
// de publicar con la de DESPUÉS. Solo falla por un rojo NUEVO o si la base, el esquema, el entorno o la
// versión no responden; los rojos que ya estaban salen como aviso con su nombre. Visto en ROJO: antes el
// semáforo exigía 200 y marcaba «failure» en cada publicación por piezas que ya estaban rojas.
import { describe, expect, it } from 'vitest';
import { compararSalud } from './saludComparada.mjs';

const salud = (piezas, commit = 'abc1234') => ({
  ok: !Object.values(piezas).includes('error'),
  piezas: { base: 'ok', esquema: 'ok', entorno: 'ok', ...piezas },
  version: { version: '0.1.0', commit },
});

describe('C-SEMAFORO-COMPARA-ANTES', () => {
  it('los rojos que ya estaban antes no tumban la marca: salen como aviso con su nombre', () => {
    const antes = salud({ viajes: 'error', panicoZonas: 'error', dinero: 'ok' }, 'viejo12');
    const r = compararSalud(
      antes,
      salud({ viajes: 'error', panicoZonas: 'error', dinero: 'ok' }),
      'abc1234',
    );
    expect(r.ok).toBe(true);
    expect(r.viejas).toEqual(['viajes', 'panicoZonas']);
    expect(r.nuevas).toEqual([]);
  });

  it('una pieza que pasó de verde a rojo tumba la marca, aunque haya otros rojos viejos', () => {
    const antes = salud({ viajes: 'error', dinero: 'ok' }, 'viejo12');
    const r = compararSalud(antes, salud({ viajes: 'error', dinero: 'error' }), 'abc1234');
    expect(r.ok).toBe(false);
    expect(r.nuevas).toEqual(['dinero']);
  });

  it('una pieza que no existía antes y nace en rojo también es nueva', () => {
    const r = compararSalud(salud({}), salud({ nueva: 'error' }), 'abc1234');
    expect(r.ok).toBe(false);
    expect(r.nuevas).toEqual(['nueva']);
  });

  it('sin la salud de antes no se puede probar que un rojo es viejo: todo rojo cuenta como nuevo', () => {
    const r = compararSalud(null, salud({ viajes: 'error' }), 'abc1234');
    expect(r.ok).toBe(false);
    expect(r.nuevas).toEqual(['viajes']);
  });

  it('la base, el esquema y el entorno tienen que estar bien siempre, aunque ya estuvieran mal', () => {
    for (const k of ['base', 'esquema', 'entorno']) {
      const r = compararSalud(salud({ [k]: 'error' }), salud({ [k]: 'error' }), 'abc1234');
      expect(r.ok, k).toBe(false);
      expect(r.motivos.join(' '), k).toContain(k);
    }
  });

  it('si la versión no es la publicada, o la salud no responde, falla', () => {
    expect(compararSalud(salud({}), salud({}, 'otra999'), 'abc1234').ok).toBe(false);
    expect(compararSalud(salud({}), null, 'abc1234').ok).toBe(false);
    expect(compararSalud(salud({}), { error: 'x' }, 'abc1234').ok).toBe(false);
  });

  it('lo amarillo (espera, atrasado, pendiente) no tumba la marca', () => {
    const r = compararSalud(
      salud({}),
      salud({ saldo_clientes: 'espera', whatsappFalta: 'atrasado', turnstile: 'pendiente' }),
      'abc1234',
    );
    expect(r.ok).toBe(true);
    expect(r.avisos).toEqual(['saldo_clientes: espera', 'whatsappFalta: atrasado']);
  });

  it('el semáforo de producción usa la comparación y el flujo guarda la salud ANTES de publicar', async () => {
    const { readFileSync } = await import('node:fs');
    const raiz = new URL('../../', import.meta.url);
    const flujo = readFileSync(new URL('.github/workflows/publicar.yml', raiz), 'utf8');
    const semaforo = readFileSync(new URL('scripts/semaforo.sh', raiz), 'utf8');
    const leer = flujo.indexOf('saludComparada.mjs leer https://divoox.com');
    const publicar = flujo.indexOf('- name: Publicar en producción');
    expect(leer).toBeGreaterThan(0);
    expect(leer).toBeLessThan(publicar);
    expect(flujo.slice(publicar)).toMatch(/SALUD_ANTES:/);
    expect(semaforo).toMatch(/saludComparada\.mjs comparar/);
  });
});
