import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { anotarEstadosWhatsapp } from './whatsapp';
import { anotarAvisoFalta } from './whatsappFalta';

/**
 * C-ENTREGA-NO-RETROCEDE (3 dic 2026, Gerencia; cuadre de la factura de WhatsApp): Meta cobra el
 * mensaje ENTREGADO. Si después llega un «failed» del mismo mensaje, no puede pisar el «delivered» o
 * el «read»: el mensaje se entregó y se cobró, y «Gastos» y el historial lo tienen que contar así. Vale
 * para los códigos (sms_enviados), los avisos por WhatsApp y los recordatorios (rezagados_mensajes).
 */
const aviso = (id: string, status: string) => ({
  entry: [{ changes: [{ field: 'messages', value: { statuses: [{ id, status }] } }] }],
});

describe('C-ENTREGA-NO-RETROCEDE', () => {
  it('código por WhatsApp: un «failed» tardío no pisa el «delivered» ni el «read»', async () => {
    const m = mundo();
    const u = await m.cuenta('repartidor');
    await m.DB.prepare(
      `INSERT INTO sms_enviados (id, usuario_id, tipo, estado, proveedor, referencia) VALUES
        ('s1', ?1, 'codigo_telefono', 'enviado', 'whatsapp_meta', 'wamid.uno'),
        ('s2', ?1, 'codigo_telefono', 'enviado', 'whatsapp_meta', 'wamid.dos'),
        ('s3', ?1, 'codigo_telefono', 'enviado', 'whatsapp_meta', 'wamid.tres')`,
    )
      .bind(u.id)
      .run();
    await anotarEstadosWhatsapp(m.DB, aviso('wamid.uno', 'delivered'));
    await anotarEstadosWhatsapp(m.DB, aviso('wamid.dos', 'read'));
    const fallidos = [
      ...(await anotarEstadosWhatsapp(m.DB, aviso('wamid.uno', 'failed'))),
      ...(await anotarEstadosWhatsapp(m.DB, aviso('wamid.dos', 'failed'))),
    ];
    // Ni se pisa la entrega ni se manda el código otra vez por SMS (ya llegó).
    expect(fallidos).toEqual([]);
    // Uno que de verdad no se entregó sí queda fallido y sale por SMS.
    expect(await anotarEstadosWhatsapp(m.DB, aviso('wamid.tres', 'failed'))).toEqual([
      'wamid.tres',
    ]);
    const { results } = await m.DB.prepare('SELECT id, entrega FROM sms_enviados ORDER BY id').all<{
      id: string;
      entrega: string;
    }>();
    expect(results).toEqual([
      { id: 's1', entrega: 'delivered' },
      { id: 's2', entrega: 'read' },
      { id: 's3', entrega: 'failed' },
    ]);
  });

  it('avisos y recordatorios por WhatsApp: un «failed» tardío no pisa «entregado» ni «leído»', async () => {
    const m = mundo();
    const u = await m.cuenta('repartidor');
    await m.DB.prepare(
      `INSERT INTO rezagados_mensajes (id, usuario_id, paso, canal, origen, estado, referencia) VALUES
        ('a1', ?1, 'pedido_en_camino', 'whatsapp_aviso', 'e1', 'entregado', 'wamid.a1'),
        ('a2', ?1, 'pedido_entregado', 'whatsapp_aviso', 'e2', 'leido', 'wamid.a2'),
        ('r1', ?1, 'falta_fotos', 'whatsapp', 'auto', 'entregado', 'wamid.r1')`,
    )
      .bind(u.id)
      .run();
    for (const id of ['wamid.a1', 'wamid.a2', 'wamid.r1'])
      await anotarAvisoFalta(m.DB, aviso(id, 'failed'));
    const { results } = await m.DB.prepare(
      'SELECT id, estado FROM rezagados_mensajes ORDER BY id',
    ).all<{ id: string; estado: string }>();
    expect(results).toEqual([
      { id: 'a1', estado: 'entregado' },
      { id: 'a2', estado: 'leido' },
      { id: 'r1', estado: 'entregado' },
    ]);
  });
});
