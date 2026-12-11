import { afterEach, describe, expect, it, vi } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { EL_VIGIA, abrirComida } from './pruebas/comidaVe';

/**
 * C-GERENTE-CON-PANEL (8 dic 2026, fallo real en producción: Yuswaldo en Guayana y Heriberto en
 * Tucaní) — todos los países. Un Gerente de Zona nombrado desde el superadmin no tenía cuenta del
 * panel del Gerente: escribía su celular, veía «Escribe el código que te mandamos» y nunca le llegaba
 * nada. Meta va SIMULADO. Comprobado en ROJO: sin crear el panel al nombrar, la entrada no manda
 * código; sin la red de seguridad, un cargo sin panel sigue sin entrar.
 */
const META = {
  STRIPE_SECRET_KEY: 'sk_test_x',
  META_WHATSAPP_TOKEN: 'token-meta-de-prueba',
  META_WHATSAPP_PHONE_ID: '1000000000000001',
  WHATSAPP_ENCENDIDO: 'si',
};
const CELULAR = '+584141238801';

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

async function escenario(rol: 'repartidor' | 'cliente' = 'repartidor') {
  const enviados = simularMeta();
  const m = mundo(META, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Cliente El Vigía');
  expect((await abrirComida({ m, admin, cliente })).estado).toBe(201);
  const persona = await m.cuenta(rol, 'Gerente Nuevo');
  const ponerCelular = (tel: string) =>
    m.DB.prepare('UPDATE usuarios SET telefono = ?, telefono_canonico = ? WHERE id = ?')
      .bind(tel, tel.replace(/\D/g, ''), persona.id)
      .run();
  const nombrar = () =>
    m.llamar(
      'POST',
      '/datos/admin/gerentes-zona',
      { usuarioId: persona.id, zonaId: EL_VIGIA.id },
      admin.token,
    );
  const filas = async () =>
    (
      await m.DB.prepare('SELECT id, zona_id FROM agentes WHERE usuario_id = ?')
        .bind(persona.id)
        .all<{ id: string; zona_id: string }>()
    ).results;
  const entrar = (telefono: string) => m.llamar('POST', '/datos/agent/login/phone', { telefono });
  const galleta = (res: Response) => (res.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
  const lista = async () =>
    (await m.llamar('GET', '/datos/admin/gerentes-zona', undefined, admin.token)).datos
      .gerentes as { usuarioId: string; panel: { estado: string } }[];
  return { m, admin, persona, enviados, ponerCelular, nombrar, filas, entrar, galleta, lista };
}

describe('C-GERENTE-CON-PANEL · al nombrar un Gerente de Zona nace su panel', () => {
  it('nombrar crea su cuenta del panel, manda la bienvenida y su celular recibe el código', async () => {
    const x = await escenario();
    await x.ponerCelular(CELULAR);
    const r = await x.nombrar();
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect(r.datos.gerente.panel.estado).toBe('listo');
    expect(r.datos.gerente.panel.bienvenida.enlace).toMatch(/divoox\.com\//);
    const filas = await x.filas();
    expect(filas).toHaveLength(1);
    expect(filas[0]!.zona_id).toBe(EL_VIGIA.id);
    expect((await x.lista()).find((g) => g.usuarioId === x.persona.id)?.panel.estado).toBe('listo');

    x.enviados.length = 0;
    const e = await x.entrar('0414-123.8801');
    expect(e.datos).toMatchObject({ paso: 'codigo', canal: 'whatsapp', pidePin: false });
    expect(x.enviados).toEqual(['584141238801']);
    const v = await x.m.llamar(
      'POST',
      '/datos/agent/verify',
      { codigo: e.datos.codigoPrueba },
      undefined,
      { cookie: x.galleta(e.res) },
    );
    expect(v.estado, JSON.stringify(v.datos)).toBe(200);

    // «Nombrar desde su cuenta» después ya no duplica: completa dónde atiende en la misma cuenta.
    const alta = await x.m.llamar(
      'POST',
      '/datos/admin/agentes/desde-cuenta',
      { usuarioId: x.persona.id, zonaId: EL_VIGIA.id, direccion: 'Local 9' },
      x.admin.token,
    );
    expect(alta.estado, JSON.stringify(alta.datos)).toBe(200);
    expect(alta.datos.agente.id).toBe(filas[0]!.id);
    expect(await x.filas()).toHaveLength(1);
  });

  it('red de seguridad: un Gerente activo sin panel lo recibe al entrar con su celular', async () => {
    const x = await escenario();
    await x.ponerCelular(CELULAR);
    expect((await x.nombrar()).estado).toBe(201);
    // Como Yuswaldo y Heriberto: el cargo existe, la cuenta del panel no.
    await x.m.DB.prepare('DELETE FROM agentes WHERE usuario_id = ?').bind(x.persona.id).run();
    expect((await x.lista()).find((g) => g.usuarioId === x.persona.id)?.panel.estado).toBe(
      'sin_panel',
    );
    x.enviados.length = 0;
    const e = await x.entrar(CELULAR);
    expect(e.datos).toMatchObject({ paso: 'codigo', canal: 'whatsapp' });
    expect(e.datos.codigoPrueba).toMatch(/^\d{6}$/);
    expect(x.enviados).toEqual(['584141238801']);
    expect(await x.filas()).toHaveLength(1);
  });

  it('sin celular el superadmin lo ve «sin acceso»; al agregarlo, entra solo', async () => {
    const x = await escenario();
    const r = await x.nombrar();
    expect(r.estado).toBe(201);
    expect(r.datos.gerente.panel).toMatchObject({ estado: 'sin_celular', bienvenida: null });
    expect((await x.lista()).find((g) => g.usuarioId === x.persona.id)?.panel.estado).toBe(
      'sin_celular',
    );
    await x.ponerCelular(CELULAR);
    x.enviados.length = 0;
    const e = await x.entrar(CELULAR);
    expect(e.datos.codigoPrueba).toMatch(/^\d{6}$/);
    expect(x.enviados).toEqual(['584141238801']);
  });

  it('un número ajeno sigue sin crear nada ni mandar nada (anti-enumeración)', async () => {
    const x = await escenario();
    const antes = await x.m.DB.prepare('SELECT COUNT(*) AS n FROM agentes').first<{ n: number }>();
    const e = await x.entrar('+584149997777');
    expect(e.datos).toEqual({ paso: 'codigo', canal: 'whatsapp', pidePin: true });
    expect(x.enviados).toEqual([]);
    const despues = await x.m.DB.prepare('SELECT COUNT(*) AS n FROM agentes').first<{
      n: number;
    }>();
    expect(despues?.n).toBe(antes?.n);
  });
});

/**
 * C-GERENTE-DESDE-CLIENTE (9 dic 2026, José en Valencia): un Gerente de Zona que viene de una cuenta de
 * cliente (no es conductor) nace igual con su panel y entra con su celular y el código por WhatsApp.
 */
describe('C-GERENTE-DESDE-CLIENTE · una cuenta de cliente se nombra Gerente y entra a su panel', () => {
  it('nombrar a un cliente crea su panel y su celular recibe el código', async () => {
    const x = await escenario('cliente');
    await x.ponerCelular(CELULAR);
    const r = await x.nombrar();
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect(r.datos.gerente.panel.estado).toBe('listo');
    expect(await x.filas()).toHaveLength(1);
    // Queda en la auditoría como cualquier nombramiento.
    const a = await x.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM auditoria_admin WHERE accion LIKE '%gerente%'",
    ).first<{ n: number }>();
    expect(Number(a?.n)).toBeGreaterThan(0);
    x.enviados.length = 0;
    const e = await x.entrar(CELULAR);
    expect(e.datos).toMatchObject({ paso: 'codigo', canal: 'whatsapp' });
    expect(x.enviados).toEqual(['584141238801']);
    const v = await x.m.llamar(
      'POST',
      '/datos/agent/verify',
      { codigo: e.datos.codigoPrueba },
      undefined,
      { cookie: x.galleta(e.res) },
    );
    expect(v.estado, JSON.stringify(v.datos)).toBe(200);
  });
});
