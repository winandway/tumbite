import { afterEach, describe, expect, it } from 'vitest';
import { personaPorId } from './camila/memoria';
import { mundo } from './pruebas/ayuda';
import { VERSION_AVISO_IA, VERSION_AVISO_IA_FOTOS } from './avisoIaVersion';
import { type LlamadaIa, usarModeloVerificacion } from './verificacionIa';

/**
 * C-AVISO-IA-UNICO (21 nov 2026, dictamen duodécimo): un solo aviso de IA para el conductor (fotos y
 * chat), en su pantalla antes de la primera foto. las tres plataformas, con la salida
 * «Prefiero revisión solo por una persona». Al aceptar, lo ya subido pasa por la IA.
 */
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
afterEach(() => usarModeloVerificacion(null));

async function escenario() {
  const llamadas = { n: 0 };
  const f: LlamadaIa = async () => {
    llamadas.n++;
    return {
      texto: JSON.stringify({
        clase: 'licencia_frente',
        legible: true,
        vencido: 'no_se_ve',
        confianza: 95,
      }),
      entrada: 1300,
      salida: 150,
    };
  };
  usarModeloVerificacion(f);
  const m = mundo(
    { DEEPSEEK_API_KEY: 'llave-de-mentira-para-pruebas-000000' },
    { host: 'staging.tumbite.com' },
  );
  const c = await m.cuenta('repartidor', 'Conductor Ejemplo');
  const pendiente = async () =>
    (
      await m.llamar(
        'GET',
        `/datos/conductor/verificacion?aviso=${VERSION_AVISO_IA}`,
        undefined,
        c.token,
      )
    ).datos.avisoIaPendiente as boolean;
  // La app de hoy dice qué texto mostró.
  const aviso = (cuerpo: object) =>
    m.llamar('POST', '/datos/conductor/aviso-ia', { aviso: VERSION_AVISO_IA, ...cuerpo }, c.token);
  return { m, c, llamadas, pendiente, aviso };
}

describe('C-AVISO-IA-UNICO', () => {
  it('la cuenta nueva tiene el aviso pendiente', async () => {
    const e = await escenario();
    expect(await e.pendiente()).toBe(true);
  });

  it('C-AVISO-IA-AMIGABLE: en las tres plataformas «Prefiero que lo revise una persona» contesta el aviso sin la IA', async () => {
    for (const plataforma of ['ios', 'android', 'web']) {
      const e = await escenario();
      expect((await e.aviso({ acepto: false, plataforma })).estado).toBe(200);
      expect(await e.pendiente()).toBe(false);
      const fila = await e.m.DB.prepare(
        'SELECT acepto, texto_version FROM verificacion_permiso_ia WHERE conductor_id = ?',
      )
        .bind(e.c.id)
        .first<{ acepto: number; texto_version: string }>();
      expect(fila).toEqual({ acepto: 0, texto_version: `${VERSION_AVISO_IA}/${plataforma}/aviso` });
    }
  });

  it('retirarlo desde el perfil sí se puede en cualquier plataforma', async () => {
    const e = await escenario();
    await e.aviso({ acepto: true, plataforma: 'android' });
    expect((await e.aviso({ acepto: false, plataforma: 'android', desde: 'perfil' })).estado).toBe(
      200,
    );
    expect(await e.pendiente()).toBe(false);
  });

  it('C-AVISO-IA-ROBOT: quien contestó un aviso anterior lo vuelve a ver UNA vez; con el de hoy, no', async () => {
    for (const version of ['aviso-2026-11-21/android/aviso', 'si-no-2026-11']) {
      const e = await escenario();
      await e.m.DB.prepare(
        'INSERT INTO verificacion_permiso_ia (conductor_id, acepto, texto_version) VALUES (?, 1, ?)',
      )
        .bind(e.c.id, version)
        .run();
      expect(await e.pendiente()).toBe(true);
      expect((await e.aviso({ acepto: true, plataforma: 'android' })).estado).toBe(200);
      expect(await e.pendiente()).toBe(false);
    }
  });

  it('C-AVISO-QUE-SE-VIO: la app ya publicada no ve el texto nuevo en bucle, y sus fotos se leen igual (C-LECTURA-SIN-CASILLA)', async () => {
    const e = await escenario();
    const vieja = () => e.m.llamar('GET', '/datos/conductor/verificacion', undefined, e.c.token);
    await e.m.llamar(
      'POST',
      '/datos/conductor/aviso-ia',
      { acepto: true, plataforma: 'android' },
      e.c.token,
    );
    expect((await vieja()).datos.avisoIaPendiente).toBe(false);
    expect(await e.pendiente()).toBe(true);
    const r = await e.m.crudo('/datos/kyc/foto/doc_frente', {
      method: 'POST',
      headers: { authorization: `Bearer ${e.c.token}`, 'content-type': 'image/jpeg' },
      body: JPEG,
    });
    expect(r.status).toBe(201);
    expect(e.llamadas.n).toBeGreaterThanOrEqual(1);
  });

  it('quien eligió revisión por una persona: al volver a aceptar, sus fotos ya subidas pasan por la IA y quedan en la ficha', async () => {
    const e = await escenario();
    expect((await e.aviso({ acepto: false, plataforma: 'ios' })).estado).toBe(200);
    const r = await e.m.crudo('/datos/kyc/foto/doc_frente', {
      method: 'POST',
      headers: { authorization: `Bearer ${e.c.token}`, 'content-type': 'image/jpeg' },
      body: JPEG,
    });
    expect(r.status).toBe(201);
    expect(e.llamadas.n).toBe(0);
    expect((await e.aviso({ acepto: true, plataforma: 'android' })).estado).toBe(200);
    expect(e.llamadas.n).toBeGreaterThanOrEqual(1);
    const f = await e.m.DB.prepare(
      'SELECT paso, ia_color FROM verificacion_fotos WHERE conductor_id = ?',
    )
      .bind(e.c.id)
      .all<{ paso: string; ia_color: string }>();
    expect(f.results.map((x) => x.paso)).toEqual(['doc_frente']);
    expect(f.results[0]!.ia_color).not.toBe('sin_ia');
  });

  /**
   * C-CAMILA-ANDROID-SIN-PERMISO (26 dic 2026, orden de Richard): en Android el aviso es solo de las fotos.
   * Lo que se contesta con él no da ni quita nada en el chat de ayuda.
   */
  describe('C-CAMILA-ANDROID-SIN-PERMISO: el permiso de las fotos y el del chat van aparte', () => {
    const ficha = async (
      e: Awaited<ReturnType<typeof escenario>>,
      permiso: number | null = null,
    ) => {
      await e.m.DB.prepare('DELETE FROM camila_personas WHERE usuario_id = ?').bind(e.c.id).run();
      await e.m.DB.prepare(
        "INSERT INTO camila_personas (id, usuario_id, permiso_ia) VALUES ('p-sep', ?, ?)",
      )
        .bind(e.c.id, permiso)
        .run();
    };
    const delChat = async (e: Awaited<ReturnType<typeof escenario>>) =>
      (await personaPorId(e.m.DB, 'p-sep'))?.permiso_app ?? null;
    const fotos = (acepto: boolean, plataforma = 'android') => ({
      acepto,
      plataforma,
      aviso: VERSION_AVISO_IA_FOTOS,
    });

    it.each([true, false])(
      'contestar las fotos (%s) deja el chat sin contestar',
      async (acepto) => {
        const e = await escenario();
        await ficha(e);
        expect((await e.aviso(fotos(acepto))).estado).toBe(200);
        expect(await delChat(e)).toBeNull();
        const f = await e.m.DB.prepare(
          'SELECT acepto, texto_version FROM verificacion_permiso_ia WHERE conductor_id = ?',
        )
          .bind(e.c.id)
          .first();
        expect(f).toEqual({
          acepto: acepto ? 1 : 0,
          texto_version: `${VERSION_AVISO_IA_FOTOS}/android/aviso`,
        });
      },
    );

    it('el «no» de antes, que valía para el chat, no se pierde al dar el permiso de las fotos', async () => {
      const e = await escenario();
      await ficha(e);
      await e.aviso({ acepto: false, plataforma: 'android' });
      expect(await delChat(e)).toBe(0);
      await e.aviso(fotos(true));
      expect(await delChat(e)).toBe(0);
      // Y si después cambia otra vez las fotos, tampoco.
      await e.aviso(fotos(false));
      await e.aviso(fotos(true));
      expect(await delChat(e)).toBe(0);
    });

    it('el «no» de antes de quien nunca abrió el chat tampoco se pierde', async () => {
      const e = await escenario();
      await e.aviso({ acepto: false, plataforma: 'android' });
      await e.m.DB.prepare('DELETE FROM camila_personas WHERE usuario_id = ?').bind(e.c.id).run();
      await e.aviso(fotos(true));
      const p = await e.m.DB.prepare('SELECT id FROM camila_personas WHERE usuario_id = ?')
        .bind(e.c.id)
        .first<{ id: string }>();
      expect((await personaPorId(e.m.DB, p!.id))?.permiso_app).toBe(0);
    });

    it('en el iPhone la versión de las fotos no existe: un «no» sigue valiendo para el chat', async () => {
      const e = await escenario();
      await ficha(e);
      await e.aviso(fotos(false, 'ios'));
      expect(await delChat(e)).toBe(0);
    });
  });

  it('el mismo permiso vale para su chat de ayuda', async () => {
    const e = await escenario();
    await e.m.DB.prepare('DELETE FROM camila_personas WHERE usuario_id = ?').bind(e.c.id).run();
    await e.m.DB.prepare("INSERT INTO camila_personas (id, usuario_id) VALUES ('p-chat', ?)")
      .bind(e.c.id)
      .run();
    expect((await personaPorId(e.m.DB, 'p-chat'))?.permiso_ia ?? null).toBeNull();
    await e.aviso({ acepto: true, plataforma: 'web' });
    expect(Number((await personaPorId(e.m.DB, 'p-chat'))?.permiso_ia)).toBe(1);
    // Una persona del chat creada después también lo hereda.
    await e.m.DB.prepare("DELETE FROM camila_personas WHERE id = 'p-chat'").run();
    await e.m.DB.prepare("INSERT INTO camila_personas (id, usuario_id) VALUES ('p-nueva', ?)")
      .bind(e.c.id)
      .run();
    expect(Number((await personaPorId(e.m.DB, 'p-nueva'))?.permiso_ia)).toBe(1);
  });
});
