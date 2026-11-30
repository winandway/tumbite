import { afterEach, describe, expect, it, vi } from 'vitest';
import { mundo } from '../pruebas/ayuda';
import { EL_VIGIA, abrirComida } from '../pruebas/comidaVe';

/**
 * C-AGENTE-CODIGO-WHATSAPP (30 nov 2026, Gerencia: «el agente entra con código por WhatsApp») —
 * todos los países con WhatsApp. Meta va SIMULADO. Comprobado en ROJO: sin el envío por WhatsApp
 * el código solo salía por correo y la respuesta no decía el canal.
 */
const META = {
  STRIPE_SECRET_KEY: 'sk_test_x',
  META_WHATSAPP_TOKEN: 'token-meta-de-prueba',
  META_WHATSAPP_PHONE_ID: '1000000000000001',
  WHATSAPP_ENCENDIDO: 'si',
};
const CELULAR = '+584141230001';

function simularMeta() {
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
  return enviados;
}
afterEach(() => vi.unstubAllGlobals());

async function agenteDePrueba(deCuenta: boolean) {
  const enviados = simularMeta();
  const m = mundo(META, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Cliente El Vigía');
  expect((await abrirComida({ m, admin, cliente })).estado).toBe(201);
  const correo = `agente-${Math.random().toString(36).slice(2)}@ejemplo.com`;
  const r = await m.llamar(
    'POST',
    '/datos/admin/agentes',
    { nombre: 'Soporte Agente', correo, zonaId: EL_VIGIA.id, direccion: 'Local 1' },
    admin.token,
  );
  expect(r.estado, JSON.stringify(r.datos)).toBe(201);
  const token = new URL(r.datos.enlace.enlacePrueba).searchParams.get('token');
  const clave = 'clave-de-agente-1';
  expect((await m.llamar('POST', '/datos/agent/password', { token, clave })).estado).toBe(200);
  await m.DB.prepare('UPDATE agentes SET telefono = ?, usuario_id = ? WHERE id = ?')
    .bind(CELULAR, deCuenta ? admin.id : null, r.datos.agente.id)
    .run();
  const entrada = await m.llamar('POST', '/datos/agent/login', { correo, clave });
  return { entrada, enviados };
}

describe('C-AGENTE-CODIGO-WHATSAPP · el código de entrada del agente va por WhatsApp', () => {
  it('un agente nacido de una cuenta, con celular, recibe el código por WhatsApp', async () => {
    const { entrada, enviados } = await agenteDePrueba(true);
    expect(entrada.estado, JSON.stringify(entrada.datos)).toBe(200);
    expect(entrada.datos.canal).toBe('whatsapp');
    expect(enviados).toEqual([CELULAR.replace('+', '')].map((x) => expect.stringContaining(x)));
  });

  it('sin cuenta detrás, el código sale por correo y la respuesta lo dice', async () => {
    const { entrada, enviados } = await agenteDePrueba(false);
    expect(entrada.estado).toBe(200);
    expect(entrada.datos.canal).toBe('correo');
    expect(enviados).toEqual([]);
  });
});
