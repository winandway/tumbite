import { afterEach, expect, it, vi } from 'vitest';
import { limpiarCamila } from './camila/aprendizaje';
import { usarModeloCamila } from './camila/modelo';
import { envDeCelda } from './celdas';
import { marcarCorte } from './pausaEstados';
import { usarTransporteCorreo } from './correo';
import type { Env } from './env';
import { carabobo } from './pruebas/carabobo';

/**
 * C-CORREO-ENCUENTRA-SU-ESTADO (1 ene 2027, orden de Richard) — Venezuela. Por la ruta real: con Carabobo
 * encendido, el correo de Ana se atiende en SU base; el de Luisa (un estado sin mudar) y el de un
 * desconocido, en la central. Visto en ROJO quitando `entornoDelCorreo`. Ningún correo ni modelo de verdad.
 */
const SECRETO = 's'.repeat(48);
afterEach(() => {
  usarModeloCamila(null);
  usarTransporteCorreo(null);
  vi.restoreAllMocks();
});

const sinSalirDeAqui = () => {
  usarTransporteCorreo(
    async () => new Response(JSON.stringify({ success: true, ok: true, message_id: 'm1' })),
    { omitirDePrueba: false },
  );
  usarModeloCamila(async () => ({ partes: [{ text: 'Hola.' }], entrada: 9, salida: 2 }));
};

it('el correo de soporte reconoce a quien ya vive en la base de su estado', async () => {
  const { m, CAR, ana, mudar } = await carabobo();
  Object.assign(m.extra, {
    YAD_TOKEN: 'tok_prueba',
    DEEPSEEK_API_KEY: 'x'.repeat(24),
    GERENTE_SECRETO: SECRETO,
  });
  sinSalirDeAqui();
  const luisa = await m.cuenta('cliente', 'Luisa de otro estado');
  for (const [id, correo] of [
    [ana.id, 'ana.carabobo@gmail.com'],
    [luisa.id, 'luisa@prueba.invalid'],
  ] as const)
    await m.DB.prepare(
      "UPDATE usuarios SET correo = ?, correo_canonico = ?, correo_confirmado_en = datetime('now') WHERE id = ?",
    )
      .bind(correo, correo.replace('ana.', 'ana'), id)
      .run();
  await mudar();

  const red = Math.floor(Math.random() * 250);
  let n = 0;
  const llega = async (de: string, mas: Record<string, unknown> = {}) => {
    n++;
    const r = await m.crudo('/datos/gerente/camila/correo', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${SECRETO}`,
        'content-type': 'application/json',
        'cf-connecting-ip': `10.8.${red}.${n}`,
      },
      body: JSON.stringify({
        de,
        asunto: 'Una pregunta',
        texto: '¿Cómo recargo mi saldo?',
        messageId: `<estado-${n}@buzon.test>`,
        autenticado: true,
        ...mas,
      }),
    });
    return { estado: r.status, datos: (await r.json()) as { atendido?: boolean; motivo?: string } };
  };
  const fichas = async (db: D1Database, usuario: string) =>
    db
      .prepare(
        `SELECT COUNT(*) AS n FROM camila_correos c JOIN camila_personas p ON p.id = c.persona_id WHERE p.usuario_id = ?`,
      )
      .bind(usuario)
      .first<number>('n');
  const deHoy = (db: D1Database) =>
    db.prepare('SELECT COALESCE(SUM(atendidos), 0) AS n FROM camila_correo_dia').first<number>('n');

  const primero = await llega('Ana.Carabobo@gmail.com');
  expect(primero, JSON.stringify(primero)).toMatchObject({
    estado: 200,
    datos: { atendido: true },
  });
  expect([await fichas(CAR, ana.id), await fichas(m.DB, ana.id)]).toEqual([1, 0]);
  // La misma entrega repetida no se atiende dos veces (lo ya atendido está en su base).
  expect(
    (await llega('ana.carabobo@gmail.com', { messageId: '<estado-1@buzon.test>' })).datos,
  ).toEqual({ ok: true, atendido: true, motivo: 'repetido' });
  // Con los alias que Camila ya reconoce (sin el punto y con «+algo»), sigue siendo ella.
  await llega('anacarabobo@gmail.com');
  await llega('ana.carabobo+divoox@gmail.com');
  expect(await fichas(CAR, ana.id)).toBe(3);

  // Quien vive en un estado sin mudar, y quien no tiene cuenta: en la central, como siempre.
  await llega('luisa@prueba.invalid');
  expect([await fichas(CAR, luisa.id), await fichas(m.DB, luisa.id)]).toEqual([0, 1]);
  await llega('nadie@prueba.invalid');
  expect(await CAR.prepare('SELECT COUNT(*) AS n FROM camila_correos').first('n')).toBe(3);

  // Un solo contador y un solo tope para toda la plataforma, en la central.
  expect([await deHoy(CAR), await deHoy(m.DB)]).toEqual([0, 5]);

  // Un fallo atendiendo a Ana lo ve el canario, que solo lee la central.
  await CAR.prepare('DROP TABLE camila_correos').run();
  expect((await llega('ana.carabobo@gmail.com')).estado).toBe(500);
  expect(
    await m.DB.prepare(
      'SELECT COUNT(*) AS n FROM camila_correo_dia WHERE error_en IS NOT NULL',
    ).first('n'),
  ).toBe(1);

  // Si la base del estado no está conectada, no se pierde el correo y queda escrito.
  const ojo = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  Object.assign(m.extra, { DB_VE_CARABOBO: undefined });
  expect((await llega('ana.carabobo@gmail.com')).estado).toBe(200);
  expect(ojo.mock.calls.flat().join(' ')).toContain('no está conectada');
}, 180_000);

it('C-REMITENTE-ESPERA-EL-CORTE: con el estado en corte, ni su correo ni su WhatsApp escriben', async () => {
  const { m, CAR, ana, mudar } = await carabobo();
  sinSalirDeAqui();
  Object.assign(m.extra, {
    YAD_TOKEN: 'tok_prueba',
    DEEPSEEK_API_KEY: 'x'.repeat(24),
    GERENTE_SECRETO: SECRETO,
    META_APP_SECRET: 'x'.repeat(24),
  });
  await m.DB.prepare(
    "UPDATE usuarios SET correo = 'ana@prueba.invalid', correo_canonico = 'ana@prueba.invalid', telefono = '+584140000123' WHERE id = ?",
  )
    .bind(ana.id)
    .run();
  const correo = (de: string) =>
    m.crudo('/datos/gerente/camila/correo', {
      method: 'POST',
      headers: { authorization: `Bearer ${SECRETO}`, 'content-type': 'application/json' },
      body: JSON.stringify({ de, asunto: 'Hola', texto: 'Hola', autenticado: true }),
    });
  const whatsapp = (from: string) =>
    m.crudo('/datos/whatsapp/aviso', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ entry: [{ changes: [{ value: { messages: [{ from }] } }] }] }),
    });
  await mudar();
  // Luisa es de Valencia y su cuenta todavía está en la central (la copia final no ha terminado).
  const luisa = await m.cuenta('cliente', 'Luisa de Valencia');
  await m.DB.prepare(
    "UPDATE usuarios SET correo = 'luisa@prueba.invalid', correo_canonico = 'luisa@prueba.invalid', telefono = '+584140000124', zona_id = 'VE-CAR-VALENCIA' WHERE id = ?",
  )
    .bind(luisa.id)
    .run();
  await marcarCorte(m.DB, 'VE-CAR', true);
  for (const [de, numero] of [
    ['ana@prueba.invalid', '584140000123'],
    ['luisa@prueba.invalid', '584140000124'],
  ] as const) {
    expect((await correo(de)).status, de).toBe(503);
    expect((await whatsapp(numero)).status, de).toBe(503);
  }
  // Los demás siguen: el correo se atiende y el WhatsApp llega hasta su firma.
  expect((await correo('otra@prueba.invalid')).status).toBe(200);
  expect((await whatsapp('584140000999')).status).toBe(401);
  expect(await CAR.prepare('SELECT COUNT(*) AS n FROM camila_correos').first('n')).toBe(0);
  await marcarCorte(m.DB, 'VE-CAR', false);
  expect((await correo('ana@prueba.invalid')).status).toBe(200);
}, 180_000);

it('la limpieza diaria de Camila corre también en la base de un estado', async () => {
  const { m, CAR, mudar } = await carabobo();
  await mudar();
  const e = envDeCelda(
    { DB: m.DB, DB_VE_CARABOBO: CAR, CELDAS_ENCENDIDAS: 'VE-CAR' } as unknown as Env,
    'VE-CAR',
  );
  if (!('env' in e)) throw new Error(e.error);
  await expect(limpiarCamila(e.env.DB!)).resolves.toBeGreaterThanOrEqual(0);
}, 120_000);
