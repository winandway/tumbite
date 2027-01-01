import { afterEach, describe, expect, it } from 'vitest';
import { borrarCuenta } from './borrarCuenta';
import { conBasesConReintento, envDeCelda, olvidarCatalogoZonas } from './celdas';
import { asignarCodigosPendientes } from './casosSoporte/codigos';
import { usarTransporteCorreo } from './correo';
import { hashClave } from './cripto';
import type { Env } from './env';
import { nombrarGerente } from './gerentesZona';
import { carabobo } from './pruebas/carabobo';
import { olvidarSegundoFactor } from './segundoFactor';

/**
 * C-CASOS-DESDE-EL-ESTADO (1 ene 2027, antes de mudar Carabobo) — todos los países · servidor. Los casos de
 * soporte llevan un solo número en la empresa y viven en la central; la gerencia que los pide y la cuenta
 * afectada viven en la base de su estado. Mudada Carabobo, el Gerente de Valencia sigue con su código y
 * sus casos, el equipo lo ve con su nombre, los correos salen y entran, y nada se guarda en el estado.
 */
const TOKEN = 'token-de-la-puerta-de-casos-de-soporte-0123456789';
const SECRETO = 'secreto-del-gerente-de-correo-de-pruebas-0123456789';
const PIN = '2580';
const TELEFONO = '+584125550077';
const PANEL = 'panel.valencia@ejemplo.test';
const PNG =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
const TABLAS = [
  'casos_soporte',
  'casos_soporte_publico',
  'casos_soporte_interno',
  'soporte_personas',
];

type Enviado = { para: string; asunto: string; texto: string; responderA: string };

afterEach(() => {
  usarTransporteCorreo(null);
  olvidarSegundoFactor();
  olvidarCatalogoZonas();
});

async function escenario() {
  olvidarCatalogoZonas();
  const enviados: Enviado[] = [];
  usarTransporteCorreo(
    async (_u, init) => {
      const c = JSON.parse(String(init.body)) as {
        to: { address: string }[];
        subject: string;
        text: string;
        reply_to?: { address: string };
      };
      enviados.push({
        para: c.to[0]?.address ?? '',
        asunto: c.subject,
        texto: c.text,
        responderA: c.reply_to?.address ?? '',
      });
      return new Response(JSON.stringify({ success: true, message_id: 'm1' }));
    },
    { omitirDePrueba: false },
  );
  const c = await carabobo();
  const { m, CAR, admin } = c;
  Object.assign(m.extra, {
    CASOS_SOPORTE_TOKEN: TOKEN,
    GERENTE_SECRETO: SECRETO,
    YAD_TOKEN: 'tok_prueba',
    SITIO_URL: 'https://divoox.com',
  });
  const delEquipo = (metodo: string, ruta: string, cuerpo?: unknown) =>
    m.llamar(metodo, `/datos/admin/${ruta}`, cuerpo, admin.token);
  await delEquipo('PUT', 'agentes-ciudad/VE-CAR-VALENCIA', {
    activo: true,
    pagaEn: 'USD',
    minimo: 500,
    topeConductorDia: 20_000,
  });
  const cuenta = await m.cuenta('cliente', 'Gerente de Valencia');
  await m.DB.prepare(
    `UPDATE usuarios SET telefono = ?, telefono_canonico = ?, zona_id = 'VE-CAR-VALENCIA', idioma = 'es',
            correo_confirmado_en = datetime('now') WHERE id = ?`,
  )
    .bind(TELEFONO, TELEFONO.slice(1), cuenta.id)
    .run();
  await nombrarGerente(undefined, m.DB, {
    usuarioId: cuenta.id,
    zonaId: 'VE-CAR-VALENCIA',
    actorId: admin.id,
  });
  const a = await delEquipo('POST', 'agentes/desde-cuenta', {
    usuarioId: cuenta.id,
    zonaId: 'VE-CAR-VALENCIA',
    direccion: 'Local 1',
  });
  expect(a.estado, JSON.stringify(a.datos)).toBe(200);
  const agenteId = a.datos.agente.id as string;
  await m.DB.prepare('UPDATE agentes SET pin_hash = ?, correo = ? WHERE id = ?')
    .bind(await hashClave(`pin:${agenteId}:${PIN}`), PANEL, agenteId)
    .run();

  const galleta = (res: Response) => (res.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
  const entrar = async () => {
    const l = await m.llamar('POST', '/datos/agent/login/phone', { telefono: TELEFONO });
    const v = await m.llamar(
      'POST',
      '/datos/agent/verify',
      { codigo: l.datos.codigoPrueba, pin: PIN },
      undefined,
      { cookie: galleta(l.res) },
    );
    expect(v.estado, JSON.stringify(v.datos)).toBe(200);
    return galleta(v.res);
  };
  const puerta = (metodo: string, ruta: string, cuerpo?: unknown) =>
    m.llamar(metodo, `/datos/casos-soporte/puerta${ruta}`, cuerpo, TOKEN, { 'x-quien': 'pruebas' });
  const codigoDelGerente = async () =>
    (
      (await puerta('GET', '/personas')).datos.personas as { codigo: string; nombre: string }[]
    ).find((p) => p.nombre === 'Gerente de Valencia')?.codigo ?? '';
  const abrir = (persona: string, extra: Record<string, unknown> = {}) =>
    puerta('POST', '/casos', {
      persona,
      resumen: 'Recarga de un conductor con monto distinto',
      tipo: 'recarga',
      entendimos: 'El conductor pagó un monto y se le acreditó otro.',
      ...extra,
    });
  let n = 0;
  const llega = (correo: Record<string, unknown>) => {
    n++;
    return m.llamar(
      'POST',
      '/datos/gerente/camila/correo',
      {
        nombre: 'Gerente',
        asunto: 'Un conductor no puede recargar',
        texto: 'Un conductor de mi equipo pagó su recarga y no le aparece en la billetera.',
        messageId: `<estado-${n}-${crypto.randomUUID()}@buzon.test>`,
        autenticado: true,
        ...correo,
      },
      SECRETO,
    );
  };
  /** Las filas de casos en una base. */
  const filas = async (db: D1Database) => {
    const t: Record<string, number> = {};
    for (const tabla of TABLAS)
      Object.assign(t, {
        [tabla]: await db.prepare(`SELECT COUNT(*) AS n FROM ${tabla}`).first<number>('n'),
      });
    return t;
  };
  const nadaEnElEstado = async () =>
    expect(await filas(CAR)).toEqual(Object.fromEntries(TABLAS.map((t) => [t, 0])));
  /** El entorno de la petición de alguien de Carabobo, como lo entrega la entrada. */
  const envDelEstado = () => {
    const e = envDeCelda({ DB: m.DB, ...m.extra } as unknown as Env, 'VE-CAR');
    if ('error' in e) throw new Error(e.error);
    return conBasesConReintento(e.env);
  };
  enviados.length = 0;
  return {
    ...c,
    gerente: cuenta,
    enviados,
    delEquipo,
    entrar,
    puerta,
    codigoDelGerente,
    abrir,
    llega,
    filas,
    nadaEnElEstado,
    envDelEstado,
  };
}

describe('C-CASOS-DESDE-EL-ESTADO: los casos en la central, la gerencia en su estado', () => {
  it('el Gerente ve su mismo código y sus casos de antes, y abre el siguiente número en la central', async () => {
    const e = await escenario();
    const codigo = await e.codigoDelGerente();
    expect(codigo).toBe('VAL-1');
    expect((await e.abrir(codigo)).datos.caso.numero).toBe(1);
    await e.mudar();
    const cookie = await e.entrar();
    const yo = (metodo: string, ruta: string, cuerpo?: unknown) =>
      e.m.llamar(metodo, `/datos/agent/${ruta}`, cuerpo, undefined, { cookie });
    const mios = await yo('GET', 'cases');
    expect(mios.estado, JSON.stringify(mios.datos)).toBe(200);
    expect(mios.datos).toMatchObject({
      codigo: 'VAL-1',
      correo: PANEL,
      correoSinConfirmar: false,
    });
    expect((mios.datos.casos as { numero: number }[]).map((x) => x.numero)).toEqual([1]);
    const pide = await yo('POST', 'cases/ask', {
      texto: 'Un conductor pagó su recarga y no le aparece',
      abrir: true,
    });
    expect(pide.estado, JSON.stringify(pide.datos)).toBe(200);
    expect(pide.datos.caso).toBe(2);
    expect((await yo('GET', 'cases/2')).datos.caso.codigo).toBe('VAL-1');
    expect((await yo('POST', 'cases/1/message', { texto: 'Ya lo revisé con él.' })).estado).toBe(
      200,
    );
    expect(await e.filas(e.m.DB)).toMatchObject({ casos_soporte: 2, soporte_personas: 1 });
    await e.nadaEnElEstado();
  });

  it('el equipo y la puerta lo ven con su nombre, encuentran a la cuenta afectada y el avance le llega a su correo', async () => {
    const e = await escenario();
    await e.codigoDelGerente();
    await e.mudar();
    expect(await e.codigoDelGerente()).toBe('VAL-1');
    const r = await e.abrir('VAL-1', {
      afectado: { tipo: 'conductor', buscar: 'Conductor Valencia' },
    });
    expect(r.estado, JSON.stringify(r.datos)).toBe(201);
    expect(r.datos.caso.afectado_id).toBe(e.valencia.rep.id);
    expect(r.datos.correo).toBe('enviado');
    expect(e.enviados.map((x) => x.para)).toEqual([PANEL]);
    const lista = await e.delEquipo('GET', 'casos-soporte');
    expect(lista.datos.casos).toHaveLength(1);
    expect(lista.datos.casos[0].persona_nombre).toBe('Gerente de Valencia');
    const uno = await e.delEquipo('GET', 'casos-soporte/C-1');
    expect(uno.datos.caso.persona_nombre).toBe('Gerente de Valencia');
    const ficha = await e.delEquipo('GET', `casos-soporte/de/${e.gerente.id}`);
    expect(ficha.datos.codigos).toMatchObject([{ codigo: 'VAL-1' }]);
    expect(ficha.datos.pedidos).toHaveLength(1);
    await e.nadaEnElEstado();
  });

  it('el correo de esa gerencia abre un caso; sin confirmar el de su cuenta o sin cargo, no', async () => {
    const e = await escenario();
    await e.codigoDelGerente();
    await e.mudar();
    expect((await e.llega({ de: PANEL })).estado).toBe(200);
    expect(await e.filas(e.m.DB)).toMatchObject({ casos_soporte: 1, soporte_personas: 1 });
    // El correo del panel es el de su cuenta y está sin confirmar: no prueba quién escribe.
    await e.CAR.prepare(
      'UPDATE agentes SET correo = (SELECT correo FROM usuarios WHERE id = ?1) WHERE usuario_id = ?1',
    )
      .bind(e.gerente.id)
      .run();
    await e.CAR.prepare('UPDATE usuarios SET correo_confirmado_en = NULL WHERE id = ?')
      .bind(e.gerente.id)
      .run();
    const suyo = await e.CAR.prepare('SELECT correo FROM usuarios WHERE id = ?')
      .bind(e.gerente.id)
      .first<string>('correo');
    await e.llega({ de: suyo, texto: 'Otro conductor pagó su recarga y tampoco le aparece.' });
    expect(await e.filas(e.m.DB)).toMatchObject({ casos_soporte: 1 });
    // Y ya sin el cargo, su correo del panel tampoco abre nada.
    await e.CAR.batch([
      e.CAR.prepare('UPDATE agentes SET correo = ? WHERE usuario_id = ?').bind(PANEL, e.gerente.id),
      e.CAR.prepare("UPDATE gerentes_zona SET fin_en = datetime('now') WHERE usuario_id = ?").bind(
        e.gerente.id,
      ),
    ]);
    await e.llega({ de: PANEL, texto: 'Un tercer conductor pagó su recarga y no le aparece.' });
    expect(await e.filas(e.m.DB)).toMatchObject({ casos_soporte: 1 });
    await e.nadaEnElEstado();
  });

  it('el reloj le da código a la gerencia que nació en el estado, una sola vez', async () => {
    const e = await escenario();
    await e.mudar();
    const central = conBasesConReintento({ DB: e.m.DB, ...e.m.extra } as unknown as Env).DB!;
    expect(await asignarCodigosPendientes(central)).toEqual({ pendientes: 1, dados: 1 });
    expect(await asignarCodigosPendientes(central)).toEqual({ pendientes: 0, dados: 0 });
    await e.nadaEnElEstado();
  });

  it('quien pidió solo personas en su estado tampoco sale por la puerta de las sesiones', async () => {
    const e = await escenario();
    await e.abrir(await e.codigoDelGerente());
    await e.mudar();
    expect((await e.puerta('GET', '/casos')).datos.casos).toHaveLength(1);
    await e.CAR.prepare(
      `INSERT INTO camila_personas (id, usuario_id, humano_hasta) VALUES ('ficha-ger', ?, '9999-12-31 23:59:59')`,
    )
      .bind(e.gerente.id)
      .run();
    expect((await e.puerta('GET', '/casos')).datos.casos).toEqual([]);
    expect((await e.puerta('GET', '/personas')).datos.personas).toEqual([]);
    expect((await e.delEquipo('GET', 'casos-soporte')).datos.casos).toHaveLength(1);
  });

  it('al borrar en el estado la cuenta afectada se borran sus capturas y su nombre de la central', async () => {
    const e = await escenario();
    await e.codigoDelGerente();
    await e.mudar();
    const r = await e.abrir('VAL-1', { afectado: { tipo: 'cliente', buscar: 'Ana de Carabobo' } });
    expect(r.datos.caso.afectado_id).toBe(e.ana.id);
    await e.llega({
      de: PANEL,
      para: e.enviados[0]?.responderA,
      adjuntos: [{ nombre: 'pago.png', tipo: 'image/png', base64: PNG }],
    });
    const clave = await e.m.DB.prepare('SELECT clave FROM casos_soporte_adjuntos').first<string>(
      'clave',
    );
    const almacen = e.m.extra.BUCKET as R2Bucket;
    expect(await almacen.head(clave ?? '')).not.toBeNull();
    const env = e.envDelEstado();
    const correo = await e.CAR.prepare('SELECT correo FROM usuarios WHERE id = ?')
      .bind(e.ana.id)
      .first<string>('correo');
    await borrarCuenta(
      env,
      env.DB!,
      { id: e.ana.id, correo: correo ?? '' },
      { saldoAceptado: true },
    );
    expect(await almacen.head(clave ?? '')).toBeNull();
    expect(
      await e.m.DB.prepare('SELECT COUNT(*) AS n FROM casos_soporte_adjuntos').first<number>('n'),
    ).toBe(0);
    expect(
      await e.m.DB.prepare('SELECT afectado_nombre FROM casos_soporte').first<string>(
        'afectado_nombre',
      ),
    ).toBe('Cuenta borrada');
  });
});
