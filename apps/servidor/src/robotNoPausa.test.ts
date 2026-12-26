import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { conductorDeMoto } from './pruebas/conductorMoto';
import {
  abrirPedido,
  levantarPausasDelRobot,
  pideSinMirar,
  vencerPedidos,
} from './pedidosReemplazo';
import { ROBOT_ID, asegurarCuentaRobot } from './robotIdentidad';
import type { Env } from './env';

/**
 * C-ROBOT-NO-PAUSA (25 dic 2026, EMERGENCIA, orden de Richard) — todos los países. Lo que pide de nuevo
 * el robot o el motor automático nunca pausa a un conductor: ni al pedirlo ni al vencer. Y el reloj
 * levanta las pausas que ya había puesto. Lo que pide una persona sigue pausando al vencer.
 */
async function escenario() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cond = await conductorDeMoto(m, { lat: 25.7617, lng: -80.1918 });
  const env = { DB: m.DB, ...m.extra } as unknown as Env;
  await asegurarCuentaRobot(m.DB);
  const uno = async (sql: string) =>
    Number((await m.DB.prepare(sql).bind(cond.id).first<{ n: number }>())?.n);
  const pausas = () =>
    uno(
      'SELECT COUNT(*) AS n FROM conductor_bloqueos WHERE conductor_id = ? AND levantado_en IS NULL',
    );
  const abiertos = () =>
    uno(
      'SELECT COUNT(*) AS n FROM pedidos_reemplazo WHERE conductor_id = ? AND resuelto_en IS NULL',
    );
  const vencerTodo = () =>
    m.DB.prepare(
      "UPDATE pedidos_reemplazo SET vence_en = datetime('now', '-1 hour') WHERE conductor_id = ?",
    )
      .bind(cond.id)
      .run();
  const pedir = (actorId: string, clave: string, bloquear = false) =>
    abrirPedido(m.DB, { conductorId: cond.id, clave, motivo: 'No se ve bien', bloquear, actorId });
  return { m, env, admin, cond, pausas, abiertos, vencerTodo, pedir };
}

describe('C-ROBOT-NO-PAUSA', () => {
  it('sabe quién pide sin mirar', () => {
    expect(pideSinMirar(ROBOT_ID)).toBe(true);
    expect(pideSinMirar('motor')).toBe(true);
    expect(pideSinMirar('una-persona')).toBe(false);
    expect(pideSinMirar(null)).toBe(false);
  });

  it('el pedido del robot, vencido, NO pausa: queda abierto y a la vista', async () => {
    const s = await escenario();
    await s.pedir(ROBOT_ID, 'foto_interior');
    await s.vencerTodo();
    await vencerPedidos(s.env, s.m.DB);
    expect(await s.pausas()).toBe(0);
    expect(await s.abiertos()).toBe(1);
    // Y otra vuelta del reloj tampoco.
    await vencerPedidos(s.env, s.m.DB);
    expect(await s.pausas()).toBe(0);
  });

  it('el robot tampoco pausa en el momento, aunque lo pida', async () => {
    const s = await escenario();
    const r = await s.pedir(ROBOT_ID, 'seguro', true);
    expect(r.bloqueado).toBe(false);
    expect(await s.pausas()).toBe(0);
  });

  it('el reloj levanta la pausa que el robot ya había puesto, sin cerrar el pedido', async () => {
    const s = await escenario();
    await s.pedir(ROBOT_ID, 'foto_interior');
    // Como quedó en producción antes de este candado: el pedido del robot con su pausa.
    await s.m.DB.batch([
      s.m.DB.prepare(
        "INSERT INTO conductor_bloqueos (id, conductor_id, servicio_id, motivo, creado_por) VALUES ('bloq-robot', ?, NULL, 'pedido_reemplazo:foto_interior', ?)",
      ).bind(s.cond.id, ROBOT_ID),
      s.m.DB.prepare(
        "UPDATE pedidos_reemplazo SET bloqueo_id = 'bloq-robot', vence_en = datetime('now', '-1 hour') WHERE conductor_id = ?",
      ).bind(s.cond.id),
    ]);
    expect(await s.pausas()).toBe(1);
    const escritas = await vencerPedidos(s.env, s.m.DB);
    expect(escritas).toBe(1);
    expect(await s.pausas()).toBe(0);
    expect(await s.abiertos()).toBe(1);
    // No escribe por mirar: sin nada que levantar, cero escrituras.
    expect(await levantarPausasDelRobot(s.m.DB)).toBe(0);
    expect(await vencerPedidos(s.env, s.m.DB)).toBe(0);
  });

  it('lo que pide una persona sigue pausando al vencer, y su pausa no la levanta el reloj', async () => {
    const s = await escenario();
    await s.pedir(s.admin.id, 'seguro');
    await s.vencerTodo();
    await vencerPedidos(s.env, s.m.DB);
    expect(await s.pausas()).toBe(1);
    await vencerPedidos(s.env, s.m.DB);
    expect(await s.pausas()).toBe(1);
  });

  it('el «bloquear hasta que lo mande» de una persona sigue pausando en el momento', async () => {
    const s = await escenario();
    const r = await s.pedir(s.admin.id, 'cedula', true);
    expect(r.bloqueado).toBe(true);
    expect(await s.pausas()).toBe(1);
    expect(await levantarPausasDelRobot(s.m.DB)).toBe(0);
    expect(await s.pausas()).toBe(1);
  });
});
