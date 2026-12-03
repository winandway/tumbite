import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Env } from './env';
import { mundo } from './pruebas/ayuda';
import { bienvenidaAgente } from './agentesEntrada';

/**
 * C-ENTREGA-NO-RETROCEDE (3 dic 2026, Gerencia): la bienvenida por WhatsApp del Gerente de Zona salía
 * sin dejar fila: Meta la cobraba y ni «Gastos» ni la pestaña «Mensajes» la veían. Ahora deja UNA fila
 * en el historial de su cuenta, con su referencia de Meta para que el aviso de entrega la marque.
 */
vi.mock('./whatsappFalta', async (original) => ({
  ...(await original<typeof import('./whatsappFalta')>()),
  estadoDePlantilla: async () => ({ estado: 'APPROVED', categoria: 'UTILITY' }),
  plantillaUsable: () => true,
  baseMeta: () => 'https://meta.prueba',
}));
afterEach(() => vi.unstubAllGlobals());

describe('C-ENTREGA-NO-RETROCEDE · bienvenida del Gerente de Zona', () => {
  it('sale por WhatsApp y deja UNA fila en el historial de su cuenta, con su referencia', async () => {
    vi.stubGlobal('fetch', async () => Response.json({ messages: [{ id: 'wamid.bienvenida' }] }));
    const m = mundo();
    const u = await m.cuenta('cliente', 'Carlos Mora');
    const env = {
      META_WHATSAPP_TOKEN: 't',
      META_WHATSAPP_PHONE_ID: '1',
      WHATSAPP_ENCENDIDO: 'si',
    } as unknown as Env;
    const r = await bienvenidaAgente(env, m.DB, {
      nombre: 'Carlos Mora',
      telefono: '584247770099',
      idioma: 'es',
      ciudad: 'El Vigía',
      usuarioId: u.id,
      agenteId: 'ag1',
    });
    expect(r.enviado).toBe(true);
    const { results } = await m.DB.prepare(
      "SELECT canal, estado, referencia FROM rezagados_mensajes WHERE usuario_id = ? AND paso = 'agente_bienvenida'",
    )
      .bind(u.id)
      .all();
    expect(results).toEqual([
      { canal: 'whatsapp_aviso', estado: 'enviado', referencia: 'wamid.bienvenida' },
    ]);
  });
});
