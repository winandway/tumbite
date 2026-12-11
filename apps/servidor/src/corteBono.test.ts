import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { corteBono } from './finBono';

/**
 * C-CORTE-BONO-RUTA (9 dic 2026, orden de Richard por Gerencia): el corte de la bienvenida de clientes
 * y el vencimiento de su saldo se cambian por la ruta de admin, solo el dueño, con motivo, y quedan en la
 * auditoría con quién, cuándo, el valor de antes y el de después. Antes no había ruta: solo SQL a mano.
 */
describe('C-CORTE-BONO-RUTA', () => {
  async function preparar() {
    const m = mundo();
    const comun = await m.cuenta('admin', 'Soporte equipo');
    const dueno = await m.cuenta('admin', 'Soporte dueño');
    await m.hacerDueno(dueno.id);
    await m.DB.prepare(
      "INSERT OR REPLACE INTO config (clave, valor) VALUES ('bono_bienvenida_fin_clientes', '2026-12-08 20:17:16'), ('bono_bienvenida_saldo_vence', '2026-12-18 03:59:59')",
    ).run();
    return { m, comun, dueno };
  }

  it('el dueño vacía el corte con su motivo; queda en la auditoría con el antes y el después', async () => {
    const { m, dueno } = await preparar();
    const leer = await m.llamar(
      'GET',
      '/datos/admin/saldo-regalos/corte-bono',
      undefined,
      dueno.token,
    );
    expect(leer.estado).toBe(200);
    expect(leer.datos).toMatchObject({
      dueno: true,
      finClientes: { valor: '2026-12-08 20:17:16', efectivo: '2026-12-08 20:17:16' },
      saldoVence: { valor: '2026-12-18 03:59:59' },
    });
    // Sin motivo, no.
    const sin = await m.llamar(
      'PUT',
      '/datos/admin/saldo-regalos/corte-bono',
      { clave: 'fin_clientes', valor: '' },
      dueno.token,
    );
    expect(sin.estado).toBe(422);
    const r = await m.llamar(
      'PUT',
      '/datos/admin/saldo-regalos/corte-bono',
      { clave: 'fin_clientes', valor: '', motivo: 'orden de Richard 9 dic' },
      dueno.token,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos.finClientes).toMatchObject({ valor: '', efectivo: null });
    // El vencimiento no se tocó.
    expect(r.datos.saldoVence).toMatchObject({ valor: '2026-12-18 03:59:59' });
    expect(await corteBono(m.DB, 'clientes')).toMatchObject({ fin: null });
    const a = await m.DB.prepare(
      "SELECT actor_id, objeto, antes_json, despues_json, creado_en FROM auditoria_admin WHERE accion = 'corte_bono'",
    ).all<{
      actor_id: string;
      objeto: string;
      antes_json: string;
      despues_json: string;
      creado_en: string;
    }>();
    expect(a.results).toHaveLength(1);
    expect(a.results[0]).toMatchObject({
      actor_id: dueno.id,
      objeto: 'bono_bienvenida_fin_clientes',
    });
    expect(JSON.parse(a.results[0]!.antes_json)).toEqual({ valor: '2026-12-08 20:17:16' });
    expect(JSON.parse(a.results[0]!.despues_json)).toEqual({
      valor: '',
      motivo: 'orden de Richard 9 dic',
    });
    expect(a.results[0]!.creado_en).toBeTruthy();
  });

  it('alguien del equipo que no es el dueño no lo cambia; una fecha mal escrita tampoco entra', async () => {
    const { m, comun, dueno } = await preparar();
    const r = await m.llamar(
      'PUT',
      '/datos/admin/saldo-regalos/corte-bono',
      { clave: 'fin_clientes', valor: '', motivo: 'quiero regalar' },
      comun.token,
    );
    expect(r.estado).toBe(403);
    const mal = await m.llamar(
      'PUT',
      '/datos/admin/saldo-regalos/corte-bono',
      { clave: 'saldo_vence', valor: '17 de diciembre', motivo: 'prueba de fecha' },
      dueno.token,
    );
    expect(mal.estado).toBe(422);
    expect(await corteBono(m.DB, 'clientes')).toMatchObject({ fin: '2026-12-08 20:17:16' });
    const n = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM auditoria_admin WHERE accion = 'corte_bono'",
    ).first<{ n: number }>();
    expect(n?.n).toBe(0);
  });
});
