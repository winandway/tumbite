import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Agente } from '../agentes';
import { exigirPin, ponerPin } from '../agentesCaja';
import {
  COLUMNAS_OPERADOR,
  exigirPinOperador,
  ponerPinOperador,
  type Operador,
} from '../gerentesOperaciones';
import { nombrarGerente } from '../gerentesZona';
import { mundo } from '../pruebas/ayuda';
import { EL_VIGIA, abrirComida } from '../pruebas/comidaVe';

/**
 * Auditoría de seguridad del 24 dic 2026. C-INTENTO-RESERVADO: el PIN del Gerente antes de mover
 * dinero cuenta el intento antes de comparar. Meta va SIMULADO. Comprobado en ROJO.
 */
const META = {
  STRIPE_SECRET_KEY: 'sk_test_x',
  META_WHATSAPP_TOKEN: 'token-meta-de-prueba',
  META_WHATSAPP_PHONE_ID: '1000000000000001',
  WHATSAPP_ENCENDIDO: 'si',
};
const CELULAR = '+584141230001';

afterEach(() => vi.unstubAllGlobals());

async function gerente() {
  const enviados: string[] = [];
  vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
    if (String(url).includes('graph.facebook.com') && init?.method === 'POST') {
      enviados.push((JSON.parse(String(init.body)) as { to: string }).to);
      return new Response(JSON.stringify({ messages: [{ id: `wamid.${enviados.length}` }] }), {
        status: 200,
      });
    }
    return new Response(JSON.stringify({ id: 'x', status: 'succeeded' }), { status: 200 });
  });
  const m = mundo(META, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Cliente El Vigía');
  expect((await abrirComida({ m, admin, cliente })).estado).toBe(201);
  const persona = await m.cuenta('cliente', 'Soporte Gerente');
  await m.DB.prepare('UPDATE usuarios SET telefono = ?, telefono_canonico = ? WHERE id = ?')
    .bind(CELULAR, CELULAR.slice(1), persona.id)
    .run();
  await nombrarGerente(undefined, m.DB, {
    usuarioId: persona.id,
    zonaId: EL_VIGIA.id,
    actorId: admin.id,
  });
  const alta = await m.llamar(
    'POST',
    '/datos/admin/agentes/desde-cuenta',
    { usuarioId: persona.id, zonaId: EL_VIGIA.id, direccion: 'Local 1' },
    admin.token,
  );
  expect(alta.estado, JSON.stringify(alta.datos)).toBe(200);
  const agente = (await m.DB.prepare('SELECT * FROM agentes WHERE id = ?')
    .bind(alta.datos.agente.id)
    .first<Agente>())!;
  enviados.length = 0;
  return { m, enviados, agente };
}

describe('C-INTENTO-RESERVADO · el PIN del Gerente antes de mover dinero', () => {
  it('treinta PIN a la vez: se comparan cinco y el panel queda bloqueado', async () => {
    const x = await gerente();
    await ponerPin(x.m.DB, x.agente, '4826');
    const r = await Promise.allSettled(
      // Veintinueve equivocados y, al final de la ráfaga, el correcto: tampoco pasa.
      Array.from({ length: 30 }, (_, i) =>
        exigirPin(x.m.DB, x.agente, i === 29 ? '4826' : String(1000 + i)),
      ),
    );
    const campos = r.map((y) => (y.status === 'rejected' ? String(y.reason.campo) : 'pasó'));
    expect(campos).not.toContain('pasó');
    // «pin» = se comparó y estaba mal; «bloqueado» = ya no se comparó.
    expect(campos.filter((c) => c === 'pin').length).toBeLessThanOrEqual(4);
    expect(campos.filter((c) => c === 'bloqueado').length).toBeGreaterThanOrEqual(26);
    await expect(exigirPin(x.m.DB, x.agente, '4826')).rejects.toMatchObject({ campo: 'bloqueado' });
  });

  it('el acierto borra la cuenta de equivocados', async () => {
    const x = await gerente();
    await ponerPin(x.m.DB, x.agente, '4826');
    await expect(exigirPin(x.m.DB, x.agente, '1111')).rejects.toMatchObject({ campo: 'pin' });
    await exigirPin(x.m.DB, x.agente, '4826');
    const f = await x.m.DB.prepare('SELECT pin_fallidos, bloqueado_en FROM agentes WHERE id = ?')
      .bind(x.agente.id)
      .first<{ pin_fallidos: number; bloqueado_en: string | null }>();
    expect(f).toEqual({ pin_fallidos: 0, bloqueado_en: null });
  });

  it('cuatro equivocados y después el correcto: pasa y la cuenta vuelve a cero', async () => {
    const x = await gerente();
    await ponerPin(x.m.DB, x.agente, '4826');
    for (let i = 0; i < 4; i++)
      await expect(exigirPin(x.m.DB, x.agente, '1111')).rejects.toMatchObject({ campo: 'pin' });
    await exigirPin(x.m.DB, x.agente, '4826');
    const f = await x.m.DB.prepare('SELECT pin_fallidos, bloqueado_en FROM agentes WHERE id = ?')
      .bind(x.agente.id)
      .first<{ pin_fallidos: number; bloqueado_en: string | null }>();
    expect(f).toEqual({ pin_fallidos: 0, bloqueado_en: null });
  });

  it('con cuatro equivocados, un doble envío del PIN correcto no deja el panel bloqueado', async () => {
    const x = await gerente();
    await ponerPin(x.m.DB, x.agente, '4826');
    for (let i = 0; i < 4; i++)
      await expect(exigirPin(x.m.DB, x.agente, '1111')).rejects.toMatchObject({ campo: 'pin' });
    const dos = await Promise.allSettled([
      exigirPin(x.m.DB, x.agente, '4826'),
      exigirPin(x.m.DB, x.agente, '4826'),
    ]);
    expect(dos.filter((y) => y.status === 'fulfilled').length).toBeGreaterThanOrEqual(1);
    const f = await x.m.DB.prepare('SELECT pin_fallidos, bloqueado_en FROM agentes WHERE id = ?')
      .bind(x.agente.id)
      .first<{ pin_fallidos: number; bloqueado_en: string | null }>();
    expect(f).toEqual({ pin_fallidos: 0, bloqueado_en: null });
    await exigirPin(x.m.DB, x.agente, '4826');
  });

  it('contador en el tope sin la marca: queda bloqueado A LA VISTA del equipo, nunca a medias', async () => {
    const x = await gerente();
    await ponerPin(x.m.DB, x.agente, '4826');
    await x.m.DB.prepare('UPDATE agentes SET pin_fallidos = 5, bloqueado_en = NULL WHERE id = ?')
      .bind(x.agente.id)
      .run();
    await expect(exigirPin(x.m.DB, x.agente, '4826')).rejects.toMatchObject({ campo: 'bloqueado' });
    const f = await x.m.DB.prepare('SELECT bloqueado_en FROM agentes WHERE id = ?')
      .bind(x.agente.id)
      .first<{ bloqueado_en: string | null }>();
    expect(f?.bloqueado_en).not.toBeNull();
  });

  it('sin PIN creado lo dice, y no bloquea a nadie', async () => {
    const x = await gerente();
    await expect(exigirPin(x.m.DB, x.agente, '4826')).rejects.toMatchObject({
      campo: 'pin_falta',
    });
    const f = await x.m.DB.prepare('SELECT pin_fallidos, bloqueado_en FROM agentes WHERE id = ?')
      .bind(x.agente.id)
      .first<{ pin_fallidos: number; bloqueado_en: string | null }>();
    expect(f).toEqual({ pin_fallidos: 0, bloqueado_en: null });
  });
});

describe('C-INTENTO-RESERVADO · el PIN del Gerente de Operaciones', () => {
  async function conOperador() {
    const x = await gerente();
    await x.m.DB.prepare(
      "INSERT INTO gerentes_operaciones (id, agente_id, nombre, telefono) VALUES ('op1', ?, 'Soporte Operaciones', '+584141230002')",
    )
      .bind(x.agente.id)
      .run();
    const operador = (await x.m.DB.prepare(
      `SELECT ${COLUMNAS_OPERADOR} FROM gerentes_operaciones o WHERE o.id = 'op1'`,
    ).first<Operador>())!;
    const quien = { ...x.agente, operador };
    await ponerPinOperador(x.m.DB, quien, '4826');
    return { ...x, quien };
  }
  const estado = (db: D1Database) =>
    db
      .prepare(
        "SELECT pin_fallidos, bloqueado_en IS NOT NULL AS bloqueado FROM gerentes_operaciones WHERE id = 'op1'",
      )
      .first<{ pin_fallidos: number; bloqueado: number }>();

  it('veintinueve equivocados y el correcto al final de la ráfaga: tampoco pasa', async () => {
    const x = await conOperador();
    const r = await Promise.allSettled(
      Array.from({ length: 30 }, (_, i) =>
        exigirPinOperador(x.m.DB, x.quien, i === 29 ? '4826' : String(1000 + i)),
      ),
    );
    expect(r.filter((y) => y.status === 'fulfilled')).toHaveLength(0);
    expect(await estado(x.m.DB)).toEqual({ pin_fallidos: 5, bloqueado: 1 });
    // El panel del Gerente de Zona sigue: el bloqueo es solo del Gerente de Operaciones.
    const g = await x.m.DB.prepare('SELECT bloqueado_en FROM agentes WHERE id = ?')
      .bind(x.agente.id)
      .first<{ bloqueado_en: string | null }>();
    expect(g?.bloqueado_en).toBeNull();
  });

  it('cuatro equivocados y después el correcto: pasa y la cuenta vuelve a cero', async () => {
    const x = await conOperador();
    for (let i = 0; i < 4; i++)
      await expect(exigirPinOperador(x.m.DB, x.quien, '1111')).rejects.toMatchObject({
        campo: 'pin',
      });
    await exigirPinOperador(x.m.DB, x.quien, '4826');
    expect(await estado(x.m.DB)).toEqual({ pin_fallidos: 0, bloqueado: 0 });
  });
});
