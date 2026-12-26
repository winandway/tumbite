import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mundo } from '../pruebas/ayuda';
import { usarTransporteCorreo } from '../correo';
import { usarConsultaDns } from '../dominioCorreo';
import { MAX_CAMBIOS_CORREO_DIA, MAX_REENVIOS_CONFIRMACION_DIA } from '../enlaceConfirmacion';

/**
 * C-ENLACE-CORREO-LIGADO (25 dic 2026, hallazgo del revisor de calidad; todos los países).
 *
 * 1. El enlace de confirmación iba ligado solo a la cuenta. Quien pedía un enlace para un correo suyo,
 *    cambiaba el correo a uno ajeno y abría el enlace VIEJO dejaba confirmado el correo ajeno: se saltaba
 *    la exigencia de correo confirmado de todo Divoox. Ahora cada enlace guarda el correo exacto para el
 *    que salió y solo confirma ese; cambiar el correo (la persona o Soporte) anula los anteriores.
 * 2. «Mandar el enlace otra vez» no tenía tope por cuenta (solo por red y por minuto): una cuenta podía
 *    gastar el cupo de correo de todos. Ahora tiene tope diario por cuenta.
 */
const YAD = { YAD_TOKEN: 'token-de-prueba-'.padEnd(40, 'x') };
const PRODUCCION = { host: 'divoox.com' };
const CLAVE = 'clave-segura-1';
const ES = { 'x-idioma': 'es' };
type Mundo = ReturnType<typeof mundo>;

function espiarCorreos() {
  const correos: { para: string; cuerpo: string }[] = [];
  usarTransporteCorreo(async (_url, init) => {
    const cuerpo = String(init.body);
    const para = (JSON.parse(cuerpo) as { to: { address: string }[] }).to[0]?.address ?? '';
    correos.push({ para, cuerpo });
    return new Response(
      JSON.stringify({
        success: true,
        message_id: `m${correos.length}`,
        rebotados: [],
        enviados_hoy: 1,
        incluidos_por_dia: 1000,
      }),
      { status: 200 },
    );
  });
  return correos;
}
const enlace = (c: { cuerpo: string } | undefined) =>
  /token=([A-Za-z0-9_-]{20,})/.exec(c?.cuerpo ?? '')?.[1] ?? '';

async function registrar(m: Mundo, correo: string) {
  const r = await m.llamar('POST', '/datos/cuentas/registro', {
    nombre: 'Ana García',
    correo,
    clave: CLAVE,
    rol: 'cliente',
  });
  expect(r.estado).toBe(201);
  return { token: r.datos.token as string, id: r.datos.usuario.id as string };
}
const confirmado = async (m: Mundo, id: string) =>
  Boolean(
    (
      await m.DB.prepare('SELECT correo_confirmado_en AS c FROM usuarios WHERE id = ?')
        .bind(id)
        .first<{ c: string | null }>()
    )?.c,
  );
const confirmar = (m: Mundo, token: string) =>
  m.llamar('POST', '/datos/cuentas/confirmar', { token });

describe('C-ENLACE-CORREO-LIGADO · el enlace confirma solo el correo para el que salió', () => {
  beforeEach(() => usarConsultaDns(async () => ({ estado: 0, datos: ['10 mx.correo-real.com.'] })));
  afterEach(() => {
    usarTransporteCorreo(null);
    usarConsultaDns(null);
  });

  it('un enlace viejo no confirma el correo nuevo; el del correo nuevo sí', async () => {
    const correos = espiarCorreos();
    const m = mundo({ ...YAD }, PRODUCCION);
    const u = await registrar(m, 'ana.propia@gmail.com');
    const viejo = enlace(correos.at(-1));
    expect(viejo).not.toBe('');
    const cambio = await m.llamar(
      'POST',
      '/datos/cuentas/correo',
      { correo: 'persona.ajena@gmail.com', clave: CLAVE },
      u.token,
    );
    expect(cambio.estado).toBe(200);
    expect(correos.at(-1)!.para).toBe('persona.ajena@gmail.com');
    const nuevo = enlace(correos.at(-1));
    expect(nuevo).not.toBe(viejo);

    expect((await confirmar(m, viejo)).estado).toBe(410);
    expect(await confirmado(m, u.id)).toBe(false);

    expect((await confirmar(m, nuevo)).estado).toBe(200);
    expect(await confirmado(m, u.id)).toBe(true);
  });

  it('aunque el enlace viejo siguiera vivo en la base, no confirma un correo distinto al suyo', async () => {
    const correos = espiarCorreos();
    const m = mundo({ ...YAD }, PRODUCCION);
    const u = await registrar(m, 'ana.propia@gmail.com');
    const viejo = enlace(correos.at(-1));
    await m.llamar(
      'POST',
      '/datos/cuentas/correo',
      { correo: 'persona.ajena@gmail.com', clave: CLAVE },
      u.token,
    );
    // Se «revive» a mano (otro camino que cambiara el correo sin anular): el correo guardado manda.
    await m.DB.prepare('UPDATE confirmaciones SET usada_en = NULL WHERE usuario_id = ?')
      .bind(u.id)
      .run();
    expect((await confirmar(m, viejo)).estado).toBe(410);
    expect(await confirmado(m, u.id)).toBe(false);
  });

  it('volver al correo de antes tampoco revive su enlace viejo', async () => {
    const correos = espiarCorreos();
    const m = mundo({ ...YAD }, PRODUCCION);
    const u = await registrar(m, 'ana.propia@gmail.com');
    const viejo = enlace(correos.at(-1));
    for (const correo of ['persona.ajena@gmail.com', 'ana.propia@gmail.com'])
      expect(
        (await m.llamar('POST', '/datos/cuentas/correo', { correo, clave: CLAVE }, u.token)).estado,
      ).toBe(200);
    expect((await confirmar(m, viejo)).estado).toBe(410);
    expect((await confirmar(m, enlace(correos.at(-1)))).estado).toBe(200);
  });

  it('un enlace de antes de este cambio (sin correo guardado) sirve solo si es el último de la cuenta', async () => {
    const correos = espiarCorreos();
    const m = mundo({ ...YAD }, PRODUCCION);
    const u = await registrar(m, 'ana.propia@gmail.com');
    const primero = enlace(correos.at(-1));
    await m.DB.prepare('UPDATE confirmaciones SET correo = NULL WHERE usuario_id = ?')
      .bind(u.id)
      .run();
    // Sale otro después: el de antes, que no sabe para qué correo era, deja de servir.
    expect((await m.llamar('POST', '/datos/cuentas/confirmar/reenviar', {}, u.token)).estado).toBe(
      200,
    );
    expect((await confirmar(m, primero)).estado).toBe(410);

    const v = await registrar(m, 'luis.propio@gmail.com');
    const unico = enlace(correos.at(-1));
    await m.DB.prepare('UPDATE confirmaciones SET correo = NULL WHERE usuario_id = ?')
      .bind(v.id)
      .run();
    expect((await confirmar(m, unico)).estado).toBe(200);
  });

  it('cambiar el correo JUSTO mientras se abre el enlace viejo tampoco confirma el correo nuevo', async () => {
    const correos = espiarCorreos();
    // La base se envuelve: en el instante en que /confirmar va a escribir, entra el cambio de correo.
    let colar: (() => Promise<void>) | null = null;
    const m = mundo(
      { ...YAD },
      {
        ...PRODUCCION,
        envolver: (db) =>
          new Proxy(db, {
            get(t, p) {
              if (p === 'batch')
                return async (lote: D1PreparedStatement[]) => {
                  const ahora = colar;
                  colar = null;
                  if (ahora) await ahora();
                  return t.batch(lote);
                };
              const v = Reflect.get(t, p) as unknown;
              return typeof v === 'function' ? (v as (...a: unknown[]) => unknown).bind(t) : v;
            },
          }),
      },
    );
    const u = await registrar(m, 'ana.propia@gmail.com');
    const viejo = enlace(correos.at(-1));
    colar = async () => {
      await m.DB.prepare(
        "UPDATE usuarios SET correo = 'persona.ajena@gmail.com', correo_confirmado_en = NULL WHERE id = ?",
      )
        .bind(u.id)
        .run();
    };
    expect((await confirmar(m, viejo)).estado).toBe(410);
    expect(colar).toBeNull(); // el cambio sí se coló en medio
    expect(await confirmado(m, u.id)).toBe(false);
  });

  it('todo enlace que nace guarda su correo: ningún INSERT suelto sin la columna', () => {
    const raiz = join(__dirname, '..');
    const archivos: string[] = [];
    const andar = (d: string) => {
      for (const n of readdirSync(d)) {
        const p = join(d, n);
        if (statSync(p).isDirectory()) andar(p);
        else if (/\.ts$/.test(n) && !/\.test\.ts$/.test(n)) archivos.push(p);
      }
    };
    andar(raiz);
    const sueltos: string[] = [];
    for (const a of archivos) {
      const t = readFileSync(a, 'utf8');
      for (const mm of t.matchAll(/INSERT INTO confirmaciones\s*\(([^)]*)\)/g))
        if (!/\bcorreo\b/.test(mm[1] ?? '')) sueltos.push(a.replace(raiz, ''));
    }
    expect(sueltos).toEqual([]);
  });
});

describe('C-ENLACE-CORREO-LIGADO · el reenvío tiene tope diario por cuenta', () => {
  beforeEach(() => usarConsultaDns(async () => ({ estado: 0, datos: ['10 mx.correo-real.com.'] })));
  afterEach(() => {
    usarTransporteCorreo(null);
    usarConsultaDns(null);
  });

  it('pasado el tope no sale otro correo, se dice claro, y al día siguiente vuelve a salir', async () => {
    const correos = espiarCorreos();
    const m = mundo({ ...YAD }, PRODUCCION);
    const u = await registrar(m, 'ana.propia@gmail.com');
    const otra = await registrar(m, 'luis.propio@gmail.com');
    const reenviar = (t: string) => m.llamar('POST', '/datos/cuentas/confirmar/reenviar', {}, t);
    for (let i = 0; i < MAX_REENVIOS_CONFIRMACION_DIA; i += 1)
      expect((await reenviar(u.token)).estado).toBe(200);
    const antes = correos.length;
    const tope = await m.llamar('POST', '/datos/cuentas/confirmar/reenviar', {}, u.token, ES);
    expect(tope.estado).toBe(429);
    expect(String(tope.datos.error)).toMatch(/varios enlaces hoy.*sigue sirviendo/);
    // En inglés, el mismo aviso (candado de mensajes).
    expect(String((await reenviar(u.token)).datos.error)).toMatch(/several links today/);
    expect(correos.length).toBe(antes);
    // Es por cuenta: otra persona sigue pudiendo pedir el suyo.
    expect((await reenviar(otra.token)).estado).toBe(200);
    // Pasa un día: vuelve a salir.
    await m.DB.prepare(
      "UPDATE confirmaciones SET creada_en = datetime('now', '-25 hours') WHERE usuario_id = ?",
    )
      .bind(u.id)
      .run();
    expect((await reenviar(u.token)).estado).toBe(200);
  });

  it('un reenvío que no salió (el proveedor falló) no gasta el tope ni promete un enlace que no llegó', async () => {
    const m = mundo({ ...YAD }, PRODUCCION);
    espiarCorreos();
    const u = await registrar(m, 'ana.propia@gmail.com');
    const reenviar = () => m.llamar('POST', '/datos/cuentas/confirmar/reenviar', {}, u.token, ES);
    usarTransporteCorreo(async () => new Response('caído', { status: 500 }));
    for (let i = 0; i < MAX_REENVIOS_CONFIRMACION_DIA + 1; i += 1)
      expect((await reenviar()).estado).toBe(503);
    const quedan = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM confirmaciones WHERE usuario_id = ? AND origen = 'reenvio'",
    )
      .bind(u.id)
      .first<{ n: number }>();
    expect(quedan?.n).toBe(0);
    // Vuelve el proveedor: el reenvío sale, no dice «ya te mandamos varios».
    const correos = espiarCorreos();
    expect((await reenviar()).estado).toBe(200);
    expect(correos.length).toBe(1);
  });

  it('con el cupo de correo agotado el enlace queda en la fila: la reserva se conserva, cuenta para el tope y sirve al llegar', async () => {
    const m = mundo({ ...YAD }, PRODUCCION);
    espiarCorreos();
    const u = await registrar(m, 'ana.propia@gmail.com');
    const reenviar = () => m.llamar('POST', '/datos/cuentas/confirmar/reenviar', {}, u.token, ES);
    usarTransporteCorreo(
      async () =>
        new Response(
          JSON.stringify({ success: false, error: 'limite_alcanzado', codigo: 'limite_alcanzado' }),
          { status: 429 },
        ),
    );
    for (let i = 0; i < MAX_REENVIOS_CONFIRMACION_DIA; i += 1)
      expect((await reenviar()).estado).toBe(503);
    // El tope sí contó: una cuenta no llena la fila de aplazados.
    expect((await reenviar()).estado).toBe(429);
    const fila = await m.DB.prepare(
      'SELECT correo_json AS c FROM correos_aplazados ORDER BY id',
    ).all<{ c: string }>();
    expect(fila.results.length).toBe(MAX_REENVIOS_CONFIRMACION_DIA);
    // El enlace que va dentro del correo en fila sigue vivo cuando por fin llegue.
    expect((await confirmar(m, enlace({ cuerpo: fila.results.at(-1)!.c }))).estado).toBe(200);
  });

  it('cambiar el correo también tiene tope diario por cuenta: no sirve para gastar el cupo de todos', async () => {
    const correos = espiarCorreos();
    const m = mundo({ ...YAD }, PRODUCCION);
    const u = await registrar(m, 'ana.propia@gmail.com');
    const cambiar = (n: number) =>
      m.llamar(
        'POST',
        '/datos/cuentas/correo',
        { correo: `persona.ajena${n}@gmail.com`, clave: CLAVE },
        u.token,
        ES,
      );
    for (let i = 0; i < MAX_CAMBIOS_CORREO_DIA; i += 1) expect((await cambiar(i)).estado).toBe(200);
    const antes = correos.length;
    const tope = await cambiar(99);
    expect(tope.estado).toBe(429);
    expect(String(tope.datos.error)).toMatch(/cambiaste tu correo varias veces hoy/i);
    expect(correos.length).toBe(antes);
    // El correo NO cambió y el último enlace que salió sigue sirviendo.
    const f = await m.DB.prepare('SELECT correo FROM usuarios WHERE id = ?')
      .bind(u.id)
      .first<{ correo: string }>();
    expect(f?.correo).toBe(`persona.ajena${MAX_CAMBIOS_CORREO_DIA - 1}@gmail.com`);
    expect((await confirmar(m, enlace(correos.at(-1)))).estado).toBe(200);
  });

  it('cambiar el correo no se frena por el tope del reenvío', async () => {
    espiarCorreos();
    const m = mundo({ ...YAD }, PRODUCCION);
    const u = await registrar(m, 'ana.propia@gmail.com');
    for (let i = 0; i < MAX_REENVIOS_CONFIRMACION_DIA; i += 1)
      await m.llamar('POST', '/datos/cuentas/confirmar/reenviar', {}, u.token);
    const cambio = await m.llamar(
      'POST',
      '/datos/cuentas/correo',
      { correo: 'ana.corregida@gmail.com', clave: CLAVE },
      u.token,
    );
    expect(cambio.estado).toBe(200);
  });
});
