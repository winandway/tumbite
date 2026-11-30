import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { conductorDeMoto } from './pruebas/conductorMoto';
import { subirA } from './pruebas/motoVe';
import { vencerPedidos } from './pedidosReemplazo';

/**
 * C-PEDIR-NO-QUITA-VERDE (30 nov 2026, EMERGENCIA de Victor VE-TUC-000008). «Pedir de nuevo» una foto
 * a un conductor que ya trabaja NO lo pausa: queda un pedido con su plazo (7 días por defecto). Solo
 * lo pausa (bloqueo que lee el reparto) si el plazo vence sin la foto o si el equipo marca «bloquear
 * hasta que lo mande». Al subir lo pedido, la pausa se levanta sola y el vehículo no cambia de estado.
 */
async function escenario() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cond = await conductorDeMoto(m, { lat: 25.7617, lng: -80.1918 });
  const pedir = (clave: string, bloquear?: boolean) =>
    m.llamar(
      'POST',
      `/datos/admin/conductores/${cond.id}/kyc/pedido`,
      { clave, motivo: 'La foto salió borrosa', ...(bloquear ? { bloquear } : {}) },
      admin.token,
    );
  const pausas = async () =>
    Number(
      (
        await m.DB.prepare(
          'SELECT COUNT(*) AS n FROM conductor_bloqueos WHERE conductor_id = ? AND levantado_en IS NULL',
        )
          .bind(cond.id)
          .first<{ n: number }>()
      )?.n,
    );
  const estadoVehiculo = async () =>
    (
      await m.DB.prepare('SELECT estado FROM vehiculos WHERE id = ?')
        .bind(cond.vehiculo)
        .first<{ estado: string }>()
    )?.estado;
  return { m, admin, cond, pedir, pausas, estadoVehiculo };
}

describe('C-PEDIR-NO-QUITA-VERDE', () => {
  it('pedir de nuevo una foto no lo pausa: queda el plazo de 7 días y el vehículo sigue aprobado', async () => {
    const s = await escenario();
    const r = await s.pedir('foto_placa');
    expect(r.estado).toBe(200);
    expect(r.datos).toMatchObject({ dias: 7, bloqueado: false });
    expect(await s.pausas()).toBe(0);
    expect(await s.estadoVehiculo()).toBe('aprobado');
  });

  it('«bloquear hasta que lo mande» lo pausa ya; al subir la foto se levanta sola', async () => {
    const s = await escenario();
    expect((await s.pedir('foto_placa', true)).datos).toMatchObject({ bloqueado: true });
    expect(await s.pausas()).toBe(1);
    const subida = await subirA(
      { m: s.m } as never,
      `/datos/conductor/vehiculos/${s.cond.vehiculo}/documentos?tipo=foto_placa`,
      s.cond.token,
    );
    expect(subida.estado).toBe(201);
    expect(await s.pausas()).toBe(0);
    expect(await s.estadoVehiculo()).toBe('aprobado');
  });

  it('al vencer el plazo sin la foto, el reloj lo pausa; el plazo se configura', async () => {
    const s = await escenario();
    const conf = await s.m.llamar(
      'PUT',
      '/datos/admin/reemplazo-plazo',
      { dias: 3 },
      s.admin.token,
    );
    expect(conf.estado).toBe(200);
    expect((await s.pedir('seguro')).datos).toMatchObject({ dias: 3 });
    expect(await vencerPedidos({} as never, s.m.DB as never)).toBe(0);
    await s.m.DB.prepare(
      "UPDATE pedidos_reemplazo SET vence_en = datetime('now', '-1 minute') WHERE conductor_id = ?",
    )
      .bind(s.cond.id)
      .run();
    expect(await vencerPedidos({} as never, s.m.DB as never)).toBe(2);
    expect(await s.pausas()).toBe(1);
  });
});
