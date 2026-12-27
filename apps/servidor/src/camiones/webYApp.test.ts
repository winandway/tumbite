import { afterEach, describe, expect, it } from 'vitest';
import { usarTransporteCorreo } from '../correo';
import { usarTransporteAvisos } from '../notificaciones';
import { CARGA, MANANA, escena } from '../pruebas/camiones';
import { WEB_DE_CARGAS } from './dondeContestar';

/**
 * C-CAMIONES-WEB-Y-APP (27 dic 2026) — Venezuela. El camionero con una Driver sin Camiones contesta por
 * divoox.com/cargas, y su cuenta funciona en un solo sitio: entrar por la web cierra la app
 * (C-REPARTIDOR-UN-TELEFONO). Los avisos le tienen que seguir sonando en el celular, y su precio y su
 * acuerdo tienen que seguir ahí al volver.
 */
afterEach(() => {
  usarTransporteAvisos(null);
  usarTransporteCorreo(null);
});

const APP_VIEJA = { 'x-tumbite-app': 'repartidor/0.1.200' };
const TELEFONO = 'ExponentPushToken[celular-de-ana]';

async function anaEntraPorLaWeb(saldo = 2_000) {
  const s = await escena();
  await s.encender();
  await s.comision();
  const ana = await s.camionero('Ana Fletes', saldo);
  const { correo } = (await s.m.DB.prepare('SELECT correo FROM usuarios WHERE id = ?')
    .bind(ana.id)
    .first<{ correo: string }>())!;
  const entrar = async (cabeceras: Record<string, string>) => {
    const r = await s.m.llamar(
      'POST',
      '/datos/cuentas/entrar',
      { correo, clave: 'clave-segura-1' },
      undefined,
      cabeceras,
    );
    expect(r.estado, JSON.stringify(r.datos)).toBe(200);
    return r.datos.token as string;
  };
  const app = await entrar(APP_VIEJA);
  const alta = await s.m.llamar(
    'POST',
    '/datos/cuentas/dispositivo',
    { token: TELEFONO, plataforma: 'android', idioma: 'es' },
    app,
    APP_VIEJA,
  );
  expect(alta.estado, JSON.stringify(alta.datos)).toBe(200);
  const sonaron: { to: string; body: string; data?: { tipo?: string } }[] = [];
  usarTransporteAvisos(async (_e, init) => {
    const m = JSON.parse(String(init.body)) as typeof sonaron;
    sonaron.push(...m);
    return Response.json({ data: m.map(() => ({ status: 'ok', id: 't' })) });
  });
  const carga = await s.publicar();
  const web = await entrar({ 'x-tumbite-app': 'repartidor/0.1.201' });
  const conductor = (token: string) => (metodo: string, ruta: string, cuerpo?: unknown) =>
    s.m.llamar(metodo, `/datos/conductor/camiones${ruta}`, cuerpo, token, { 'x-idioma': 'es' });
  const acuerdo = (precio: number) => ({
    queLleva: CARGA.queLleva,
    recoger: CARGA.recoger,
    entregar: CARGA.entregar,
    dia: MANANA,
    precio,
  });
  return { s, ana, app, web, entrar, sonaron, carga, conductor, acuerdo };
}

describe('C-CAMIONES-WEB-Y-APP · contestar por la web no apaga los avisos del celular', () => {
  it('con la app cerrada por la web, el mensaje y el acuerdo aceptado le suenan en el celular', async () => {
    const x = await anaEntraPorLaWeb();
    const fuera = await x.s.m.llamar('GET', '/datos/cuentas/yo', undefined, x.app, APP_VIEJA);
    expect(fuera.estado).toBe(401);
    expect(fuera.datos.motivo).toBe('otro_telefono');

    const ana = x.conductor(x.web);
    expect((await ana('PUT', `/cargas/${x.carga}/respuesta`, { precio: 4_000 })).estado).toBe(200);
    x.sonaron.length = 0;
    const m = await x.s.yo('POST', `/datos/camiones/cargas/${x.carga}/chat/${x.ana.id}`, {
      texto: '¿Puedes llegar temprano?',
    });
    expect(m.estado, JSON.stringify(m.datos)).toBeLessThan(300);
    const p = await ana('POST', `/cargas/${x.carga}/acuerdo`, x.acuerdo(4_000));
    expect(p.estado, JSON.stringify(p.datos)).toBe(201);
    const si = await x.s.yo('POST', `/datos/camiones/acuerdos/${p.datos.acuerdo.id}/aceptar`);
    expect(si.estado, JSON.stringify(si.datos)).toBe(200);

    const suyos = x.sonaron.filter((a) => a.to === TELEFONO);
    expect(suyos.map((a) => a.data?.tipo)).toEqual(['camiones_mensaje', 'camiones_acuerdo']);
    for (const a of suyos) expect(a.body).toContain(WEB_DE_CARGAS);
  });

  it('al volver a la app conserva su precio y su acuerdo, y el celular sigue de alta', async () => {
    const x = await anaEntraPorLaWeb();
    const ana = x.conductor(x.web);
    await ana('PUT', `/cargas/${x.carga}/respuesta`, { precio: 4_000 });
    const p = await ana('POST', `/cargas/${x.carga}/acuerdo`, x.acuerdo(4_000));
    await x.s.yo('POST', `/datos/camiones/acuerdos/${p.datos.acuerdo.id}/aceptar`);
    await x.entrar(APP_VIEJA);
    // La web quedó fuera; entra otra vez a /cargas y todo sigue.
    expect((await ana('GET', '/contratos')).estado).toBe(401);
    const otra = x.conductor(await x.entrar({ 'x-tumbite-app': 'repartidor/0.1.201' }));
    const { datos } = await otra('GET', '/contratos');
    expect(datos.contratos).toEqual([
      expect.objectContaining({ id: p.datos.acuerdo.id, estado: 'aceptado', precio: 4_000 }),
    ]);
    const t = await x.s.m.DB.prepare('SELECT activo FROM dispositivos WHERE token = ?')
      .bind(TELEFONO)
      .first<{ activo: number }>();
    expect(t?.activo).toBe(1);
  });
});

describe('C-CAMIONES-WEB-Y-APP · el saldo no alcanza al subir el precio', () => {
  // La ciudad de estas pruebas sin crédito: cuenta solo lo recargado.
  const sinCredito = async () => {
    const x = await anaEntraPorLaWeb(1_500);
    await x.s.m.DB.prepare(
      'INSERT OR REPLACE INTO credito_conductor_ciudad (zona_id, limite, actualizado_por) VALUES (?, 0, ?)',
    )
      .bind(CARGA.zonaId, x.s.admin.id)
      .run();
    return x;
  };

  it('con 15 de saldo, 100 pasa justo; 120 dice que faltan 3, sin perder precio, chat ni carga', async () => {
    const x = await sinCredito();
    const ana = x.conductor(x.web);
    await ana('PUT', `/cargas/${x.carga}/respuesta`, { precio: 12_000 });
    await x.s.yo('POST', `/datos/camiones/cargas/${x.carga}/chat/${x.ana.id}`, { texto: 'Dale.' });

    const corto = await ana('POST', `/cargas/${x.carga}/acuerdo`, x.acuerdo(12_000));
    expect(corto.estado, JSON.stringify(corto.datos)).toBe(409);
    expect(corto.datos.campo).toBe('saldo');
    expect(corto.datos.error).toMatch(/Te faltan .*3[.,]00.*: recarga/);
    const chat = await ana('GET', `/cargas/${x.carga}/chat`);
    expect(chat.datos.carga.estado).toBe('abierta');
    expect(chat.datos.mensajes.map((m: { texto: string }) => m.texto)).toContain('Dale.');

    const justo = await ana('POST', `/cargas/${x.carga}/acuerdo`, x.acuerdo(10_000));
    expect(justo.estado, JSON.stringify(justo.datos)).toBe(201);
    const si = await x.s.yo('POST', `/datos/camiones/acuerdos/${justo.datos.acuerdo.id}/aceptar`);
    expect(si.estado, JSON.stringify(si.datos)).toBe(200);
    expect(await x.s.saldo(x.ana.id)).toBe(0);
  });

  it('el crédito de la ciudad también cuenta: con 5 de saldo y 10 de crédito cierra uno de 100', async () => {
    const x = await anaEntraPorLaWeb(500);
    await x.s.m.DB.prepare(
      'INSERT OR REPLACE INTO credito_conductor_ciudad (zona_id, limite, actualizado_por) VALUES (?, 1000, ?)',
    )
      .bind(CARGA.zonaId, x.s.admin.id)
      .run();
    const ana = x.conductor(x.web);
    await ana('PUT', `/cargas/${x.carga}/respuesta`, { precio: 10_000 });
    const p = await ana('POST', `/cargas/${x.carga}/acuerdo`, x.acuerdo(10_000));
    expect(p.estado, JSON.stringify(p.datos)).toBe(201);
    const si = await x.s.yo('POST', `/datos/camiones/acuerdos/${p.datos.acuerdo.id}/aceptar`);
    expect(si.estado, JSON.stringify(si.datos)).toBe(200);
  });
});
