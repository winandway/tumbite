import { afterEach, describe, expect, it, vi } from 'vitest';
import { usarTransporteCorreo } from './correo';
import type { Env } from './env';
import { mundo } from './pruebas/ayuda';
import { HORAS_GERENCIA, aQuienAvisar, avisarSinResponder } from './sinResponder';

/**
 * C-SIN-RESPONDER-ESCALA (13 dic 2026, Richard por Gerencia) — todos los países. Comprobado en ROJO:
 * sin la tarea, una queja de hace dos horas no le llegaba a nadie (el único aviso era un correo normal
 * que el cupo tiró la noche del 12). Ahora le llega al Gerente de Zona de su ciudad a la hora, una sola
 * vez, y a Gerencia a las cuatro horas; una ciudad sin gerente va directo a Gerencia.
 */
afterEach(() => {
  vi.unstubAllGlobals();
  usarTransporteCorreo(null);
});

const SECRETO = 'g'.repeat(48);
const ZONA = 'VE-MER-ELVIGIA';

async function escenario() {
  const m = mundo({
    ADMIN_CORREOS: 'gerencia@ejemplo.com',
    GERENTE_SECRETO: SECRETO,
    YAD_TOKEN: 'x'.repeat(40),
  });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const env = m.extra as unknown as Env;
  const g = await m.cuenta('repartidor', 'Elensi Gerente');
  await m.DB.batch([
    m.DB.prepare(
      "INSERT OR IGNORE INTO zonas (id, nombre, pais, moneda, zona_horaria, lat, lng, radio_km, activa) VALUES (?, 'El Vigía', 'VE', 'USD', 'America/Caracas', 8.6, -71.6, 20, 1)",
    ).bind(ZONA),
    m.DB.prepare('UPDATE usuarios SET zona_id = ? WHERE id = ?').bind(ZONA, g.id),
    m.DB.prepare(
      'INSERT INTO equipos (id, nombre, zona_id, lider_id, codigo, creado_por) VALUES (?, ?, ?, ?, ?, ?)',
    ).bind('eqg', 'Equipo Elensi', ZONA, g.id, 'EQG', admin.id),
    m.DB.prepare(
      "INSERT INTO gerentes_zona (id, usuario_id, zona_id, equipo_id, cargo, inicio_en, nombrado_por) VALUES ('gz-1', ?, ?, 'eqg', 'gerente', datetime('now'), ?)",
    ).bind(g.id, ZONA, admin.id),
  ]);
  const correos: { para: string; texto: string }[] = [];
  usarTransporteCorreo(async (_u, init) => {
    const b = JSON.parse(String(init.body)) as { to: unknown; text?: string };
    correos.push({ para: JSON.stringify(b.to), texto: b.text ?? '' });
    return new Response('{"success":true,"message_id":"m1"}', { status: 200 });
  });
  const ticket = async (id: string, haceHoras: number, zona: string | null, texto: string) =>
    m.DB.batch([
      m.DB.prepare(
        `INSERT INTO tickets (id, codigo, tipo, nombre, correo, asunto, zona_id, creado_en)
         VALUES (?, ?, 'queja', 'Luis', 'luis@ejemplo.com', 'Queja', ?, datetime('now', ?))`,
      ).bind(id, id.toUpperCase(), zona, `-${haceHoras} hours`),
      m.DB.prepare(
        "INSERT INTO ticket_mensajes (id, ticket_id, autor, texto, creado_en) VALUES (?, ?, 'persona', ?, datetime('now', ?))",
      ).bind(`tm-${id}`, id, texto, `-${haceHoras} hours`),
    ]);
  return { m, env, g, correos, ticket };
}

describe('C-SIN-RESPONDER-ESCALA · lo que nadie responde llega al Gerente de Zona y después a Gerencia', () => {
  it('a la hora avisa al Gerente de su ciudad una sola vez; a las cuatro horas, a Gerencia', async () => {
    const { m, env, g, correos, ticket } = await escenario();
    const gerente = await m.DB.prepare('SELECT correo FROM usuarios WHERE id = ?')
      .bind(g.id)
      .first<{ correo: string }>();
    await ticket('tq1', 2, ZONA, 'No me deja activar los servicios');
    // Recién llegado: todavía no avisa a nadie.
    await ticket('tq0', 0, ZONA, 'Recién escrito');

    expect(await avisarSinResponder(env, m.DB)).toBe(1);
    expect(correos.length).toBe(1);
    expect(correos[0]?.para).toContain(gerente?.correo ?? '?');
    expect(correos[0]?.texto).toContain('No me deja activar los servicios');
    expect(correos[0]?.texto).not.toContain('Recién escrito');
    // Lleva a la bandeja de soporte del panel del gerente (C-SOPORTE-GERENTE).
    expect(correos[0]?.texto).toContain('/es/gerente?vista=soporte');
    // Otra vuelta: no repite.
    expect(await avisarSinResponder(env, m.DB)).toBe(0);

    // Pasadas las cuatro horas, le llega a Gerencia (una vez).
    await m.DB.prepare(
      "UPDATE tickets SET creado_en = datetime('now', '-5 hours') WHERE id = 'tq1'",
    ).run();
    expect(await avisarSinResponder(env, m.DB)).toBe(1);
    expect(correos.at(-1)?.para).toContain('gerencia@ejemplo.com');
    expect(await avisarSinResponder(env, m.DB)).toBe(0);
  });

  it('si el equipo ya respondió, no avisa', async () => {
    const { m, env, correos, ticket } = await escenario();
    await ticket('tq2', 3, ZONA, 'Hola');
    await m.DB.prepare(
      "INSERT INTO ticket_mensajes (id, ticket_id, autor, texto) VALUES ('tm-r', 'tq2', 'equipo', 'Ya te ayudamos')",
    ).run();
    expect(await avisarSinResponder(env, m.DB)).toBe(0);
    expect(correos).toEqual([]);
  });

  it('sin ciudad (o ciudad sin Gerente) va directo a Gerencia', async () => {
    const { m, env, correos, ticket } = await escenario();
    await ticket('tq3', 2, null, 'Sin ciudad');
    expect(await avisarSinResponder(env, m.DB)).toBe(1);
    expect(correos.length).toBe(1);
    expect(correos[0]?.para).toContain('gerencia@ejemplo.com');
  });

  it('los niveles salen de las horas, sin repetir lo ya avisado', () => {
    const ahora = Date.parse('2026-12-13T12:00:00Z');
    const p = {
      tipo: 'camila' as const,
      ref: 'k1',
      zona: 'Z',
      desde: '2026-12-13 07:00:00',
      texto: '',
      canal: 'whatsapp',
    };
    expect(aQuienAvisar(p, new Set(), ahora)).toEqual([1, 2]);
    expect(aQuienAvisar(p, new Set(['camila:k1:1']), ahora)).toEqual([2]);
    expect(aQuienAvisar({ ...p, desde: '2026-12-13 11:30:00' }, new Set(), ahora)).toEqual([]);
    expect(HORAS_GERENCIA).toBeGreaterThan(1);
  });
});
