import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Agente } from '../agentes';
import { nombrarGerente } from '../gerentesZona';
import { mundo } from '../pruebas/ayuda';
import { EL_VIGIA, abrirComida } from '../pruebas/comidaVe';
import { CODIGOS_GERENTE_POR_HORA } from './agentes';

/**
 * Auditoría de seguridad del 24 dic 2026. C-TOPE-POR-CUENTA: los códigos de entrada de un Gerente
 * tienen tope por Gerente, no por la red de quien llama. Meta va SIMULADO. Comprobado en ROJO.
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

describe('C-TOPE-POR-CUENTA · los códigos de entrada del Gerente tienen tope por Gerente', () => {
  it('pasado el tope de la hora no sale otro código, y la respuesta no delata nada', async () => {
    const x = await gerente();
    const respuestas = [];
    // Cada llamada viene de una red distinta: el tope por red no las frena.
    for (let i = 0; i < CODIGOS_GERENTE_POR_HORA + 6; i++)
      respuestas.push(
        await x.m.llamar('POST', '/datos/agent/login/phone', { telefono: CELULAR }, undefined, {
          'cf-connecting-ip': `198.51.100.${i + 1}`,
        }),
      );
    expect(x.enviados).toHaveLength(CODIGOS_GERENTE_POR_HORA);
    const sesiones = await x.m.DB.prepare(
      'SELECT COUNT(*) AS n FROM agentes_sesiones WHERE agente_id = ?',
    )
      .bind(x.agente.id)
      .first<{ n: number }>();
    expect(sesiones?.n).toBe(CODIGOS_GERENTE_POR_HORA);
    // Quien llama ve lo mismo que con un número que no es de nadie.
    const ultima = respuestas.at(-1)!;
    expect(ultima.estado).toBe(200);
    expect(ultima.datos).toEqual({ paso: 'codigo', canal: 'whatsapp', pidePin: true });
    // Y queda anotado para el equipo.
    const rastro = await x.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM agente_acciones WHERE agente_id = ? AND detalle = 'tope_codigos'",
    )
      .bind(x.agente.id)
      .first<{ n: number }>();
    expect(rastro?.n).toBe(6);
  });
});
