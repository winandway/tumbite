import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Env } from './env';
import { mundo } from './pruebas/ayuda';
import { contarFilas } from './presupuestoFilas';
import { enviarCorreo, usarTransporteCorreo } from './correo';
import { enviarSms } from './sms';
import { notificar } from './notificaciones';
import { textoSeguro } from './comunicaciones';
import { sinIdentificadores } from './pruebas/sinIdentificadores';

/**
 * C-HISTORIAL-COMUNICACIONES (2 dic 2026, Richard vía Gerencia; todos los países): «para uno saber
 * qué se le envió o qué se conversó con ese usuario». La ficha trae, en una sola lista, el correo, el
 * SMS, el WhatsApp, los avisos al celular, Camila y Soporte, los tickets y el chat del pedido. UNA
 * escritura por envío (el presupuesto de la base) y nada al mirar. Ningún código ni enlace con llave
 * queda a la vista del equipo.
 */
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  usarTransporteCorreo(null);
});

type Mundo = ReturnType<typeof mundo>;

const correoOk = () =>
  usarTransporteCorreo(async () => Response.json({ success: true, message_id: 'm1' }));

const correoDe = async (m: Mundo, id: string) =>
  (await m.DB.prepare('SELECT correo FROM usuarios WHERE id = ?').bind(id).first<{
    correo: string;
  }>())!.correo;

const cuantas = async (m: Mundo, tabla: string, id: string) =>
  Number(
    (
      await m.DB.prepare(`SELECT COUNT(*) AS n FROM ${tabla} WHERE usuario_id = ?`)
        .bind(id)
        .first<{ n: number }>()
    )?.n ?? 0,
  );

async function mensajes(m: Mundo, token: string, ruta: string) {
  const r = await m.llamar('GET', ruta, undefined, token);
  expect(r.estado, JSON.stringify(r.datos)).toBe(200);
  return r.datos.mensajes as {
    canal: string;
    direccion: string;
    autor: string;
    asunto: string;
    texto: string;
    estado: string;
    referencia: string | null;
  }[];
}

describe('C-HISTORIAL-COMUNICACIONES', () => {
  it('un correo queda UNA vez en la ficha, con su asunto y su texto, y sin la llave del enlace', async () => {
    correoOk();
    const m = mundo();
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    const u = await m.cuenta('cliente', 'Ana Pérez');
    const env = { DB: m.DB, YAD_TOKEN: 'prueba' } as unknown as Env;
    const antes = await cuantas(m, 'comunicaciones', u.id);
    const r = await enviarCorreo(env, {
      de: 'soporte',
      para: await correoDe(m, u.id),
      asunto: 'Cambia tu contraseña',
      texto:
        'Hola, Ana.\nToca aquí: https://divoox.com/reset-password/abcdef0123456789abcdef0123456789?x=1',
    });
    expect(r.ok).toBe(true);
    expect(await cuantas(m, 'comunicaciones', u.id)).toBe(antes + 1);
    const lista = await mensajes(m, admin.token, `/datos/admin/clientes/${u.id}/mensajes`);
    // (El correo de bienvenida del registro también está: se busca el de esta prueba.)
    const correo = lista.find((x) => x.canal === 'correo' && x.asunto === 'Cambia tu contraseña');
    expect(correo).toMatchObject({
      direccion: 'enviado',
      autor: 'sistema',
      asunto: 'Cambia tu contraseña',
      estado: 'enviado',
    });
    expect(correo!.texto).toContain('https://divoox.com/reset-password/…');
    expect(correo!.texto).not.toContain('abcdef0123456789');
  });

  it('un correo que no salió queda con su estado; uno que ya vive en otro hilo no se escribe dos veces', async () => {
    const m = mundo();
    const u = await m.cuenta('cliente');
    const env = { DB: m.DB, YAD_TOKEN: 'prueba' } as unknown as Env;
    const para = await correoDe(m, u.id);
    usarTransporteCorreo(async () =>
      Response.json({ success: false, error: 'recipient_suppressed' }),
    );
    vi.spyOn(console, 'error').mockImplementation(() => {});
    await enviarCorreo(env, { de: 'soporte', para, asunto: 'Tu recibo', texto: 'B' });
    const fila = await m.DB.prepare(
      "SELECT estado FROM comunicaciones WHERE usuario_id = ? AND asunto = 'Tu recibo'",
    )
      .bind(u.id)
      .first<{ estado: string }>();
    expect(fila?.estado).toBe('rebotado');
    correoOk();
    const antes = await cuantas(m, 'comunicaciones', u.id);
    await enviarCorreo(env, {
      de: 'soporte',
      para,
      asunto: 'Respuesta de Camila',
      texto: 'Ya quedó.',
      historial: false,
    });
    expect(await cuantas(m, 'comunicaciones', u.id)).toBe(antes);
  });

  it('el SMS guarda su texto en la MISMA fila del envío (ninguna escritura de más) y tapa el código', async () => {
    vi.stubGlobal('fetch', async () => Response.json({ sid: 'SM1' }));
    const m = mundo();
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    const u = await m.cuenta('repartidor', 'Luis Gómez');
    const env = {
      TWILIO_ACCOUNT_SID: 'AC_prueba',
      TWILIO_AUTH_TOKEN: 'token_prueba_largo',
      TWILIO_FROM: '+18665550100',
    } as unknown as Env;
    const ok = await enviarSms(env, m.DB, {
      usuarioId: u.id,
      pedidoId: null,
      tipo: 'codigo_telefono',
      telefono: '3055550100',
      texto: 'Tu código de Divoox es 483920',
    });
    expect(ok).toBe(true);
    expect(await cuantas(m, 'sms_enviados', u.id)).toBe(1);
    expect(await cuantas(m, 'comunicaciones', u.id)).toBe(0);
    const lista = await mensajes(m, admin.token, `/datos/admin/repartidores/${u.id}/mensajes`);
    const sms = lista.find((x) => x.canal === 'sms');
    expect(sms?.texto).toBe('Tu código de Divoox es ••••••');
    expect(sinIdentificadores(lista)).not.toContain('483920');
  });

  it('una sola lista con avisos, tickets y chat del pedido, del más nuevo al más viejo, y con filtro por canal', async () => {
    vi.stubGlobal('fetch', async () => Response.json({ data: [] }));
    const m = mundo();
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    const u = await m.cuenta('cliente', 'Rosa Díaz');
    await notificar({} as Env, m.DB, u.id, (i) => ({
      titulo: i === 'en' ? 'Your order is on the way' : 'Tu pedido va en camino',
      cuerpo: i === 'en' ? 'It arrives soon.' : 'Llega pronto.',
      datos: { tipo: 'pedido' },
    }));
    await m.DB.batch([
      m.DB.prepare(
        `INSERT INTO tickets (id, codigo, tipo, nombre, correo, asunto, usuario_id, creado_en)
         VALUES ('t1', 'TK-1', 'soporte', 'Rosa Díaz', 'rosa@ejemplo.com', 'No llegó mi pedido', ?, '2026-12-01 10:00:00')`,
      ).bind(u.id),
      m.DB.prepare(
        `INSERT INTO ticket_mensajes (id, ticket_id, autor, texto, creado_en) VALUES
          ('tm1', 't1', 'persona', 'No llegó.', '2026-12-01 10:00:00'),
          ('tm2', 't1', 'equipo', 'Ya lo revisamos.', '2026-12-01 11:00:00')`,
      ),
    ]);
    const todo = await mensajes(m, admin.token, `/datos/admin/clientes/${u.id}/mensajes`);
    expect(todo.map((x) => x.canal)).toEqual(['push', 'ticket', 'ticket']);
    expect(todo[0]).toMatchObject({ asunto: 'Tu pedido va en camino', texto: 'Llega pronto.' });
    expect(todo[1]).toMatchObject({ direccion: 'enviado', autor: 'soporte', referencia: 'TK-1' });
    expect(todo[2]).toMatchObject({ direccion: 'recibido', autor: 'persona', texto: 'No llegó.' });
    const soloTickets = await mensajes(
      m,
      admin.token,
      `/datos/admin/clientes/${u.id}/mensajes?canal=ticket`,
    );
    expect(soloTickets.every((x) => x.canal === 'ticket')).toBe(true);
    expect(soloTickets).toHaveLength(2);
    const enIngles = await mensajes(
      m,
      admin.token,
      `/datos/admin/clientes/${u.id}/mensajes?canal=push&idioma=en`,
    );
    expect(enIngles[0]?.asunto).toBe('Your order is on the way');
  });

  it('es solo del equipo, y mirarla no escribe nada', async () => {
    let conteo!: ReturnType<typeof contarFilas>;
    const m = mundo({}, { envolver: (db) => (conteo = contarFilas(db)).db });
    const admin = await m.cuenta('admin', 'Soporte Divoox');
    const u = await m.cuenta('cliente');
    const ruta = `/datos/admin/clientes/${u.id}/mensajes`;
    expect((await m.llamar('GET', ruta)).estado).toBe(401);
    expect((await m.llamar('GET', ruta, undefined, u.token)).estado).toBe(403);
    expect(
      (await m.llamar('GET', '/datos/admin/clientes/no-existe/mensajes', undefined, admin.token))
        .estado,
    ).toBe(404);
    await m.sesionLista(admin.token);
    const antes = conteo.cuenta.escritas;
    expect((await m.llamar('GET', ruta, undefined, admin.token)).estado).toBe(200);
    expect(conteo.cuenta.escritas - antes, 'mirar no escribe').toBe(0);
  });

  it('textoSeguro tapa códigos y llaves de enlaces, y deja lo demás como está', () => {
    expect(textoSeguro('Your Divoox code: 1234')).toBe('Your Divoox code: ••••••');
    expect(textoSeguro('Tu pedido 4821 va en camino')).toBe('Tu pedido 4821 va en camino');
    expect(textoSeguro('Mira https://divoox.com/track/ped_abcdefghijklmnop12 ya')).toBe(
      'Mira https://divoox.com/track/… ya',
    );
    expect(textoSeguro('https://divoox.com/app/order?token=xyz')).toBe(
      'https://divoox.com/app/order?…',
    );
  });
});
