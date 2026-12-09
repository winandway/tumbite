import { afterEach, describe, expect, it, vi } from 'vitest';
import { mundo } from '../pruebas/ayuda';
import { nombrarGerente } from '../gerentesZona';
import { EL_VIGIA, abrirComida } from '../pruebas/comidaVe';

/**
 * C-AGENTE-SOLO-CELULAR y C-AGENTE-CODIGO-WHATSAPP (30 nov 2026, Richard por Gerencia: «los agentes
 * solo tienen celular») — todos los países con WhatsApp. Meta va SIMULADO. Comprobado en ROJO: sin la
 * entrada por celular el agente necesitaba correo y contraseña; sin el PIN en la entrada bastaba el
 * código; sin el correo opcional el alta pedía correo.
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

async function escenario() {
  const enviados = simularMeta();
  const m = mundo(META, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Cliente El Vigía');
  expect((await abrirComida({ m, admin, cliente })).estado).toBe(201);
  const galleta = (res: Response) => (res.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
  const entrar = (telefono: string) => m.llamar('POST', '/datos/agent/login/phone', { telefono });
  const verificar = (cookie: string, cuerpo: Record<string, unknown>) =>
    m.llamar('POST', '/datos/agent/verify', cuerpo, undefined, { cookie });
  const agente = (ruta: string, cookie: string, metodo = 'GET', cuerpo?: unknown) =>
    m.llamar(metodo, `/datos/agent/${ruta}`, cuerpo, undefined, { cookie });
  return { m, admin, enviados, galleta, entrar, verificar, agente };
}

describe('C-AGENTE-SOLO-CELULAR · el agente entra solo con su celular', () => {
  it('nace sin correo ni contraseña; entra con celular, código por WhatsApp y su PIN', async () => {
    const x = await escenario();
    // C-UN-GERENTE-VENDE: vende saldo el Gerente de Zona, desde su cuenta (con su celular).
    const persona = await x.m.cuenta('cliente', 'Soporte Gerente');
    await x.m.DB.prepare('UPDATE usuarios SET telefono = ?, telefono_canonico = ? WHERE id = ?')
      .bind(CELULAR, CELULAR.slice(1), persona.id)
      .run();
    await nombrarGerente(undefined, x.m.DB, {
      usuarioId: persona.id,
      zonaId: EL_VIGIA.id,
      actorId: x.admin.id,
    });
    const alta = await x.m.llamar(
      'POST',
      '/datos/admin/agentes/desde-cuenta',
      { usuarioId: persona.id, zonaId: EL_VIGIA.id, direccion: 'Local 1' },
      x.admin.token,
    );
    // C-GERENTE-CON-PANEL: su panel nació al nombrarlo; «desde su cuenta» completa dónde atiende.
    expect(alta.estado, JSON.stringify(alta.datos)).toBe(200);
    // La bienvenida trae el mensaje y el enlace del panel para mandarlo por WhatsApp.
    expect(alta.datos.bienvenida.mensaje).toMatch(/divoox\.com\//);
    expect(alta.datos.bienvenida.whatsapp).toMatch(/^https:\/\/wa\.me\/584141230001\?text=/);
    // Sin contraseña ya está listo: el conductor lo ve donde cobra en efectivo.
    const lista = await x.m.llamar('GET', '/datos/admin/agentes', undefined, x.admin.token);
    expect(
      lista.datos.agentes.find((a: { id: string }) => a.id === alta.datos.agente.id).conClave,
    ).toBe(true);

    // Primera vez: celular → código por WhatsApp; todavía no tiene PIN.
    x.enviados.length = 0;
    const r1 = await x.entrar(CELULAR);
    expect(r1.estado, JSON.stringify(r1.datos)).toBe(200);
    expect(r1.datos).toMatchObject({ paso: 'codigo', canal: 'whatsapp', pidePin: false });
    expect(x.enviados).toEqual(['584141230001']);
    const v1 = await x.verificar(x.galleta(r1.res), { codigo: r1.datos.codigoPrueba });
    expect(v1.estado, JSON.stringify(v1.datos)).toBe(200);
    const s1 = x.galleta(v1.res);
    expect((await x.agente('me', s1)).datos.agente.tienePin).toBe(false);
    expect((await x.agente('pin', s1, 'POST', { pin: '7391' })).estado).toBe(200);
    await x.agente('logout', s1, 'POST');

    // Desde ahora: celular, código y PIN. Sin el PIN, el código solo no abre el panel.
    const r2 = await x.entrar('0414-123.0001');
    expect(r2.datos).toMatchObject({ canal: 'whatsapp', pidePin: true });
    const sinPin = await x.verificar(x.galleta(r2.res), { codigo: r2.datos.codigoPrueba });
    expect(sinPin.estado).toBe(401);
    const conPin = await x.verificar(x.galleta(r2.res), {
      codigo: r2.datos.codigoPrueba,
      pin: '7391',
    });
    expect(conPin.estado, JSON.stringify(conPin.datos)).toBe(200);
    expect((await x.agente('me', x.galleta(conPin.res))).estado).toBe(200);
  });

  it('C-GERENTE-CELULAR-EXTRANJERO: un Gerente de Venezuela con celular de España recibe su código', async () => {
    // 8 dic 2026: el Gerente de Valencia vive con un WhatsApp de España (+34). La lista de prefijos
    // de WhatsApp (+1,+58) frena los códigos del público por costo; el equipo nombrado no se frena.
    const x = await escenario();
    const ESPANA = '+34600000001';
    const persona = await x.m.cuenta('cliente', 'Gerente Fuera');
    await x.m.DB.prepare('UPDATE usuarios SET telefono = ?, telefono_canonico = ? WHERE id = ?')
      .bind(ESPANA, ESPANA.slice(1), persona.id)
      .run();
    await nombrarGerente(undefined, x.m.DB, {
      usuarioId: persona.id,
      zonaId: EL_VIGIA.id,
      actorId: x.admin.id,
    });
    x.enviados.length = 0;
    const r = await x.entrar('+34 600 00 00 01');
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    expect(r.datos).toMatchObject({ paso: 'codigo', canal: 'whatsapp', pidePin: false });
    expect(x.enviados).toEqual(['34600000001']);
    const v = await x.verificar(x.galleta(r.res), { codigo: r.datos.codigoPrueba });
    expect(v.estado, JSON.stringify(v.datos)).toBe(200);
  });

  it('un número que no es de un agente recibe la misma respuesta y no se manda nada', async () => {
    const x = await escenario();
    const r = await x.entrar('+584149990000');
    expect(r.estado).toBe(200);
    expect(r.datos).toEqual({ paso: 'codigo', canal: 'whatsapp', pidePin: true });
    expect(x.enviados).toEqual([]);
    const v = await x.verificar(x.galleta(r.res), { codigo: '123456', pin: '1111' });
    expect(v.estado).toBe(410);
  });

  it('ya no se crea un vendedor suelto: se nombra al Gerente de Zona desde su cuenta', async () => {
    const x = await escenario();
    const r = await x.m.llamar(
      'POST',
      '/datos/admin/agentes',
      { nombre: 'Suelto', telefono: '+584141230009', zonaId: EL_VIGIA.id },
      x.admin.token,
    );
    expect(r.estado).toBe(410);
  });
});
