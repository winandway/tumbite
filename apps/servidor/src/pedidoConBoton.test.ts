import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { conductorDeMoto } from './pruebas/conductorMoto';
import { subirA } from './pruebas/motoVe';
import { papelesConPedidos } from './rutas/verificacionConductor';

/**
 * C-PEDIDO-CON-BOTON (25 dic 2026, Gerencia) — todos los países. Con la identidad ya aprobada, lo que
 * el equipo pide de nuevo (la cédula o la cara) tiene que verse «por repetir» en Driver y dejar tomar
 * la foto. Antes el papel seguía en verde: sin tarjeta, sin botón, y la foto que llegaba se guardaba
 * de lado sin que el equipo la viera.
 */
type Papel = { papel: string; estado: string; motivo: string };
type Vista = { papeles: Papel[]; listos: number; total: number };

async function escenario() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cond = await conductorDeMoto(m, { lat: 25.7617, lng: -80.1918 });
  await m.DB.prepare(
    "INSERT INTO kyc (usuario_id, estado) VALUES (?, 'aprobado') ON CONFLICT(usuario_id) DO UPDATE SET estado = 'aprobado'",
  )
    .bind(cond.id)
    .run();
  const pedir = (clave: string) =>
    m.llamar(
      'POST',
      `/datos/admin/conductores/${cond.id}/kyc/pedido`,
      { clave, motivo: 'La foto salió borrosa', bloquear: false },
      admin.token,
    );
  const ver = async () =>
    (await m.llamar('GET', '/datos/conductor/verificacion?opcionales=1', undefined, cond.token))
      .datos as Vista;
  const papel = async (cual: string) => (await ver()).papeles.find((p) => p.papel === cual);
  const uno = async (sql: string) =>
    Number((await m.DB.prepare(sql).bind(cond.id).first<{ n: number }>())?.n);
  return { m, cond, pedir, ver, papel, uno };
}

describe('C-PEDIDO-CON-BOTON', () => {
  it('la regla: lo aprobado o en revisión con pedido abierto pasa a «repetir», con el motivo del equipo', () => {
    const papeles = [
      { papel: 'identidad' as const, estado: 'aprobado' as const, motivo: '' },
      { papel: 'cara' as const, estado: 'aprobado' as const, motivo: '' },
      { papel: 'licencia' as const, estado: 'en_revision' as const, motivo: '' },
    ];
    const r = papelesConPedidos(papeles, [
      { clave: 'cedula', motivo: 'Borrosa' },
      { clave: 'licencia', motivo: 'Vencida' },
      { clave: 'foto_placa', motivo: 'No se lee' },
    ]);
    expect(r.map((p) => `${p.papel}:${p.estado}:${p.motivo}`)).toEqual([
      'identidad:repetir:Borrosa',
      'cara:aprobado:',
      // C-PEDIDO-SE-SUBE: lo que estaba en revisión al pedirlo tampoco tenía botón.
      'licencia:repetir:Vencida',
    ]);
    expect(papelesConPedidos(papeles, [])).toEqual(papeles);
  });

  it('con la identidad aprobada, pedir la cédula la deja «por repetir» en Driver', async () => {
    const s = await escenario();
    expect((await s.papel('identidad'))?.estado).toBe('aprobado');
    const antes = await s.ver();
    expect((await s.pedir('cedula')).estado).toBe(200);
    const p = await s.papel('identidad');
    expect(p?.estado).toBe('repetir');
    expect(p?.motivo).toBe('La foto salió borrosa');
    // La cara no se pidió: sigue aprobada. Y la cuenta de «listos» baja en uno.
    expect((await s.papel('cara'))?.estado).toBe('aprobado');
    expect((await s.ver()).listos).toBe(antes.listos - 1);
    // C-PEDIR-NO-QUITA-VERDE: la identidad sigue aprobada en la base.
    expect(
      await s.uno("SELECT COUNT(*) AS n FROM kyc WHERE usuario_id = ? AND estado = 'aprobado'"),
    ).toBe(1);
  });

  it('pedir la cara la deja «por repetir» sin tocar la cédula', async () => {
    const s = await escenario();
    expect((await s.pedir('cara')).estado).toBe(200);
    expect((await s.papel('cara'))?.estado).toBe('repetir');
    expect((await s.papel('identidad'))?.estado).toBe('aprobado');
  });

  it('la foto pedida entra como vigente (la ve el equipo), cierra el pedido y el papel vuelve a verde', async () => {
    const s = await escenario();
    await s.pedir('cedula');
    const r = await subirA(
      { m: s.m } as never,
      '/datos/conductor/verificacion/foto/doc_frente?origen=camara',
      s.cond.token,
    );
    expect(r.estado).toBe(201);
    expect(
      await s.uno(
        "SELECT COUNT(*) AS n FROM verificacion_fotos WHERE conductor_id = ? AND paso = 'doc_frente' AND estado = 'vigente' AND ia_motivo != 'ya_aprobado'",
      ),
    ).toBe(1);
    expect(
      await s.uno(
        'SELECT COUNT(*) AS n FROM pedidos_reemplazo WHERE conductor_id = ? AND resuelto_en IS NULL',
      ),
    ).toBe(0);
    expect((await s.papel('identidad'))?.estado).toBe('aprobado');
  });

  it('sin pedido, la foto de un papel aprobado se sigue guardando de lado (no cambia nada)', async () => {
    const s = await escenario();
    const r = await subirA(
      { m: s.m } as never,
      '/datos/conductor/verificacion/foto/doc_frente?origen=camara',
      s.cond.token,
    );
    expect(r.estado).toBe(201);
    expect(
      await s.uno(
        "SELECT COUNT(*) AS n FROM verificacion_fotos WHERE conductor_id = ? AND paso = 'doc_frente' AND ia_motivo = 'ya_aprobado'",
      ),
    ).toBe(1);
  });
});

describe('C-PEDIDO-CON-BOTON: la verificación de identidad de siempre (países sin asistente)', () => {
  it('le dice a Driver qué se pidió de su identidad, y nada de lo demás', async () => {
    const s = await escenario();
    await s.pedir('cedula');
    await s.pedir('licencia');
    const r = (await s.m.llamar('GET', '/datos/kyc', undefined, s.cond.token)).datos as {
      pedidos: { clave: string; motivo: string }[];
    };
    expect(r.pedidos).toEqual([{ clave: 'cedula', motivo: 'La foto salió borrosa' }]);
  });

  it('con la identidad aprobada, la foto pedida queda en la ficha y cierra el pedido', async () => {
    const s = await escenario();
    await s.pedir('cara');
    const r = await subirA({ m: s.m } as never, '/datos/kyc/foto/selfie', s.cond.token);
    expect(r.estado).toBeLessThan(300);
    expect(
      await s.uno(
        "SELECT COUNT(*) AS n FROM verificacion_fotos WHERE conductor_id = ? AND paso = 'cara' AND estado = 'vigente' AND ia_motivo = 'pedido_de_nuevo'",
      ),
    ).toBe(1);
    expect(
      await s.uno(
        'SELECT COUNT(*) AS n FROM pedidos_reemplazo WHERE conductor_id = ? AND resuelto_en IS NULL',
      ),
    ).toBe(0);
    expect(
      await s.uno("SELECT COUNT(*) AS n FROM kyc WHERE usuario_id = ? AND estado = 'aprobado'"),
    ).toBe(1);
  });

  it('sin pedido, la foto de una identidad aprobada no entra a la ficha', async () => {
    const s = await escenario();
    const antes = await s.uno(
      'SELECT COUNT(*) AS n FROM verificacion_fotos WHERE conductor_id = ?',
    );
    const r = await subirA({ m: s.m } as never, '/datos/kyc/foto/doc_frente', s.cond.token);
    expect(r.estado).toBeLessThan(300);
    expect(await s.uno('SELECT COUNT(*) AS n FROM verificacion_fotos WHERE conductor_id = ?')).toBe(
      antes,
    );
  });
});
