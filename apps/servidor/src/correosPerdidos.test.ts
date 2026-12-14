import { afterEach, describe, expect, it } from 'vitest';
import { usarTransporteCorreo } from './correo';
import { contarPerdidos, reenviarPerdidos } from './correosPerdidos';
import type { Env } from './env';
import { mundo } from './pruebas/ayuda';

/**
 * C-CORREO-REENVIAR-PERDIDOS (13 dic 2026, Richard por Gerencia) — todos los países. Comprobado en
 * ROJO: la noche del 12 el cupo tiró 38 confirmaciones y 2 avisos de cuenta de cobro y no existía cómo
 * mandarlos otra vez. Ahora se reenvían una sola vez, solo lo que todavía sirve (la cuenta sigue sin
 * confirmar), por la ruta del producto (enlace nuevo), y lo indispensable que el cupo corte desde hoy
 * queda en la fila de aplazados en vez de perderse.
 */
afterEach(() => usarTransporteCorreo(null));

async function escenario() {
  const m = mundo({ YAD_TOKEN: 'x'.repeat(40) });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  await m.sesionLista(admin.token);
  const sinConfirmar = await m.cuenta('cliente', 'Ana Sinconfirmar');
  const yaConfirmo = await m.cuenta('cliente', 'Beto Confirmado');
  const conductor = await m.cuenta('repartidor', 'Carla Cobro');
  await m.DB.prepare("UPDATE usuarios SET correo_confirmado_en = datetime('now') WHERE id = ?")
    .bind(yaConfirmo.id)
    .run();
  await m.DB.prepare('UPDATE usuarios SET correo_confirmado_en = NULL WHERE id = ?')
    .bind(sinConfirmar.id)
    .run();
  const fallo = (id: string, usuario: string, asunto: string, texto: string) =>
    m.DB.prepare(
      `INSERT INTO comunicaciones (usuario_id, id, canal, asunto, texto, estado, autor, creado_en)
       VALUES (?, ?, 'correo', ?, ?, 'fallido', 'sistema', datetime('now', '-20 hours'))`,
    )
      .bind(usuario, id, asunto, texto)
      .run();
  await fallo('c1', sinConfirmar.id, 'Confirma tu correo de Divoox', 'enlace viejo');
  await fallo('c2', sinConfirmar.id, 'Confirma tu correo de Divoox', 'enlace viejo 2');
  await fallo('c3', yaConfirmo.id, 'Confirma tu correo de Divoox', 'enlace viejo');
  await fallo(
    'c4',
    conductor.id,
    'Cambió tu cuenta de cobro en Divoox',
    'Se agregó una cuenta nueva…',
  );
  const enviados: string[] = [];
  usarTransporteCorreo(async (_u, init) => {
    enviados.push(String(init.body));
    return new Response('{"success":true,"message_id":"m1"}', { status: 200 });
  });
  return { m, admin, enviados, env: { ...m.extra, DB: m.DB } as unknown as Env };
}

describe('C-CORREO-REENVIAR-PERDIDOS · lo indispensable que tiró el cupo se reenvía una vez', () => {
  it('solo lo que sirve: una confirmación por cuenta sin confirmar y el aviso de cobro; nunca dos veces', async () => {
    const { m, enviados, env } = await escenario();
    expect(await contarPerdidos(m.DB)).toEqual({ total: 2, confirmar: 1, cobro: 1 });
    const r = await reenviarPerdidos(env, m.DB);
    expect(r).toMatchObject({ enviados: 2, fallidos: 0 });
    expect(enviados.some((b) => b.includes('cuenta nueva'))).toBe(true);
    // La confirmación sale con un enlace nuevo (ruta del producto), no con el viejo.
    expect(enviados.some((b) => b.includes('enlace viejo'))).toBe(false);
    expect(await contarPerdidos(m.DB)).toEqual({ total: 0, confirmar: 0, cobro: 0 });
    expect((await reenviarPerdidos(env, m.DB)).enviados).toBe(0);
    expect(enviados.length).toBe(2);
  });

  it('el botón del panel muestra cuántos y los reenvía', async () => {
    const { m, admin } = await escenario();
    const antes = await m.llamar('GET', '/datos/admin/correo/perdidos', undefined, admin.token);
    expect(antes.datos).toEqual({ total: 2, confirmar: 1, cobro: 1 });
    const r = await m.llamar('POST', '/datos/admin/correo/perdidos/reenviar', {}, admin.token);
    expect(r.estado).toBe(200);
    expect(r.datos).toMatchObject({ enviados: 2, total: 0 });
  });

  it('un indispensable cortado por el cupo queda en la fila de aplazados, no se pierde', async () => {
    const { m, env } = await escenario();
    usarTransporteCorreo(
      async () =>
        new Response(
          '{"success":false,"codigo":"limite_alcanzado","error":"Hoy ya se enviaron los 1000 correos incluidos de tu plan"}',
          { status: 429 },
        ),
    );
    const r = await reenviarPerdidos(env, m.DB);
    expect(r.aplazados).toBe(1);
    const fila = await m.DB.prepare('SELECT COUNT(*) AS n FROM correos_aplazados').first<{
      n: number;
    }>();
    expect(fila?.n).toBe(1);
  });
});
