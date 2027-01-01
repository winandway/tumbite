/* eslint-disable security/detect-unsafe-regex -- rutas del propio código */
import { describe, expect, it } from 'vitest';
import { app } from './app';
import { entornoDelCorreo, repartirAviso } from './baseDelRemitente';
import { esEnlacePublico } from './enlacesPublicos';
import type { Env } from './env';
import { mundo } from './pruebas/ayuda';
import { carabobo } from './pruebas/carabobo';

/**
 * C-ENLACE-ENCUENTRA-SU-ESTADO, C-PAGO-ENCUENTRA-SU-ESTADO y C-CAMILA-ENCUENTRA-SU-ESTADO (1 ene 2027).
 * Comprobado en ROJO: con Carabobo encendido, el recibo y el viaje compartido decían «no existe», la
 * recarga cobrada con tarjeta no se acreditaba y Camila no reconocía a quien le escribía.
 */

async function avisoFirmado(cuerpo: string, secreto: string) {
  const t = Math.floor(Date.now() / 1000);
  const c = new TextEncoder();
  const llave = await crypto.subtle.importKey(
    'raw',
    c.encode(secreto),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const f = await crypto.subtle.sign('HMAC', llave, c.encode(`${t}.${cuerpo}`));
  return `t=${t},v1=${[...new Uint8Array(f)].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
}

/** Sin sesión y SIN nada de una persona de un estado: la central los contesta bien tal cual. */
const LOS_CONTESTA_LA_CENTRAL: readonly RegExp[] = [
  /^\/datos\/version-app\//, // la versión de las tiendas: configuración de toda la plataforma
  /^\/datos\/(voz|letras)\//, // archivos del propio sitio
  /^\/datos\/web\/tarifas\//, // tarifas públicas: catálogo
  /^\/datos\/tutoriales\//, // catálogo
  /^\/datos\/anuncios-internos\/[^/]+\/alcance$/, // alcance de un anuncio de la plataforma
  /^\/datos\/anuncios\/[^/]+\/toque$/, // cuenta toques de un anuncio de la plataforma
  /^\/datos\/lugares\/punto\//, // pregunta a Google, no a la base
  /^\/datos\/camila\//, // visitante sin cuenta: su hilo nació en la central y lleva su llave
  /^\/datos\/conductor\/operaciones\//, // exige sesión: la ruta se eligió por ella
  /^\/datos\/gerente-zona\//, // exige sesión del Gerente
  /^\/datos\/v1\/flex\/empresas\//, // con la llave de la empresa (LLAVE_DE_API)
];

const CODIGO = 'c'.repeat(43);

describe('los enlaces sin sesión y los estados', { timeout: 180_000 }, () => {
  it('toda ruta con código que no pide sesión está declarada', async () => {
    const m = mundo({}, { host: 'staging.tumbite.com' });
    const rutas = new Set(
      app.routes
        .filter((x) => x.method !== 'ALL' && x.path.startsWith('/datos/') && x.path.includes(':'))
        .filter((x) => !/^\/datos\/(admin|interno)\//.test(x.path))
        .map((x) => `${x.method} ${x.path}`),
    );
    const sinDeclarar: string[] = [];
    for (const x of rutas) {
      const [method = '', plantilla = ''] = x.split(' ');
      const ruta = plantilla
        .replace(/:[a-zA-Z]+\{([a-z-]+)[^}]*\}/g, '$1')
        .replace(/:[a-zA-Z]+(\{[^}]*\})?/g, 'inventado00');
      const conCuerpo = method !== 'GET' && method !== 'HEAD';
      const res = await m.crudo(ruta, {
        method,
        headers: { 'content-type': 'application/json' },
        ...(conCuerpo ? { body: '{}' } : {}),
      });
      if (res.status === 401 || res.status === 403) continue;
      if (!esEnlacePublico(ruta) && !LOS_CONTESTA_LA_CENTRAL.some((r) => r.test(ruta)))
        sinDeclarar.push(x);
    }
    expect(sinDeclarar).toEqual([]);
  });

  it('con Carabobo encendido: el enlace, el pago y el mensaje llegan a su base', async () => {
    const { m, CAR, ana, valencia, mudar } = await carabobo();
    const secreto = 'whsec_ensayo';
    Object.assign(m.extra, { STRIPE_WEBHOOK_SECRET: secreto });
    await m.DB.prepare(
      `INSERT INTO recargas (id, usuario_id, pais, moneda, monto, canal)
       VALUES ('recarga-ensayo', ?, 'VE', 'USD', 500, 'stripe')`,
    )
      .bind(valencia.rep.id)
      .run();
    await m.DB.prepare("UPDATE usuarios SET telefono = '+584140000123' WHERE id = ?")
      .bind(ana.id)
      .run();
    const correo = await m.DB.prepare('SELECT correo FROM usuarios WHERE id = ?')
      .bind(ana.id)
      .first<string>('correo');
    await m.DB.prepare("UPDATE tickets SET codigo = ? WHERE id = 't-car'").bind(CODIGO).run();
    await mudar();

    // El ticket de Ana, por su código (sin sesión), ya no está en la central.
    const t = await m.llamar('GET', '/datos/tickets/' + CODIGO);
    expect(t.estado, JSON.stringify(t.datos)).toBe(200);
    expect((await m.llamar('GET', '/datos/tickets/' + 'x'.repeat(43))).estado).toBe(404);

    // La recarga con tarjeta se acredita UNA vez, en la base del conductor.
    const cuerpo = JSON.stringify({
      id: 'evt_ensayo',
      type: 'payment_intent.succeeded',
      data: {
        object: {
          id: 'pi_ensayo_1',
          amount_received: 500,
          currency: 'usd',
          metadata: { recarga_id: 'recarga-ensayo', usuario_id: valencia.rep.id },
        },
      },
    });
    for (let i = 0; i < 2; i++) {
      const r = await m.crudo('/datos/stripe/aviso', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'stripe-signature': await avisoFirmado(cuerpo, secreto),
        },
        body: cuerpo,
      });
      expect(r.status).toBe(200);
    }
    const abonos = (db: D1Database) =>
      db
        .prepare(
          "SELECT count(*) AS n FROM libro WHERE cuenta_id = ? AND (referencia LIKE '%pi_ensayo_1%' OR referencia LIKE '%recarga-ensayo%')",
        )
        .bind(valencia.rep.id)
        .first<number>('n');
    expect(
      await CAR.prepare("SELECT estado FROM recargas WHERE id = 'recarga-ensayo'").first('estado'),
    ).toBe('acreditada');
    expect(await abonos(CAR)).toBe(1);
    expect(await abonos(m.DB)).toBe(0);
    // Un aviso falso (sin firma buena) no escribe en ninguna base.
    const falso = await m.crudo('/datos/stripe/aviso', {
      method: 'POST',
      headers: { 'stripe-signature': 't=1,v1=00' },
      body: cuerpo,
    });
    expect(falso.status).toBe(400);

    // Camila: el correo y el WhatsApp de Ana se atienden en su estado; el desconocido, en la central.
    const env = { ...m.extra, DB: m.DB } as unknown as Env;
    expect((await entornoDelCorreo(env, ` ${correo?.toUpperCase()} `)).CELDA).toBe('VE-CAR');
    expect((await entornoDelCorreo(env, 'nadie@prueba.invalid')).CELDA).toBeUndefined();
    const partes = await repartirAviso(env, {
      entry: [
        {
          changes: [
            {
              field: 'messages',
              value: {
                messages: [{ from: '584140000123' }, { from: '584149999999' }],
                statuses: [{ recipient_id: '584140000123' }],
              },
            },
            { field: 'message_template_status_update', value: { event: 'APPROVED' } },
          ],
        },
      ],
    });
    expect(partes.map((p) => p.env.CELDA ?? null)).toEqual([null, 'VE-CAR']);
    const de = (i: number) => partes.at(i)?.aviso.entry?.[0]?.changes ?? [];
    expect(de(0)).toHaveLength(2);
    expect(de(0)[0]?.value?.messages).toEqual([{ from: '584149999999' }]);
    expect(de(0)[0]?.value?.statuses).toEqual([]);
    expect(de(1)).toHaveLength(1);
    expect(de(1)[0]?.value?.messages).toEqual([{ from: '584140000123' }]);
    expect(de(1)[0]?.value?.statuses).toHaveLength(1);
  });
});
