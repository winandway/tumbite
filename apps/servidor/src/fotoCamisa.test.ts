import { afterEach, describe, expect, it } from 'vitest';
import { VERSION_AVISO_IA } from './avisoIaVersion';
import { revisarCamisaAprobadas } from './fotoCamisa';
import type { Env } from './env';
import { mundo } from './pruebas/ayuda';
import {
  type LlamadaIa,
  avisoSinCamisa,
  colorDeFoto,
  sinCamisaDe,
  usarModeloVerificacion,
} from './verificacionIa';

/**
 * C-FOTO-CON-CAMISA (13 dic 2026, Richard: «que descubra que la persona no tiene camisa y le haga
 * repetir la foto») — todos los países. La foto de la cara es la que ve el pasajero en cada viaje.
 */
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
afterEach(() => usarModeloVerificacion(null));

const cara = (torso: boolean, confianzaTorso = 92) => ({
  clase: 'cara',
  legible: true,
  vencido: 'no_se_ve',
  confianza: 95,
  nacimiento: '',
  confianzaNacimiento: 0,
  torsoDescubierto: torso,
  confianzaTorso: torso ? confianzaTorso : 95,
});

function lectura(dato: () => object) {
  const f: LlamadaIa = async () => ({ texto: JSON.stringify(dato()), entrada: 1300, salida: 150 });
  usarModeloVerificacion(f);
}

async function conductor() {
  const m = mundo(
    { DEEPSEEK_API_KEY: 'llave-de-mentira-para-pruebas-000000' },
    { host: 'staging.tumbite.com' },
  );
  const rep = await m.cuenta('repartidor', 'Conductor Ejemplo');
  const yo = (metodo: string, ruta: string, cuerpo?: unknown) =>
    m.llamar(metodo, ruta, cuerpo, rep.token);
  expect((await yo('POST', '/datos/kyc/consentimiento', { acepto: true })).estado).toBe(200);
  expect(
    (
      await yo('POST', '/datos/conductor/aviso-ia', {
        aviso: VERSION_AVISO_IA,
        acepto: true,
        plataforma: 'android',
      })
    ).estado,
  ).toBe(200);
  const subirCara = async () => {
    const r = await m.crudo('/datos/conductor/verificacion/foto/cara?origen=camara', {
      method: 'POST',
      headers: { authorization: `Bearer ${rep.token}`, 'content-type': 'image/jpeg' },
      body: JPEG as BodyInit,
    });
    return {
      estado: r.status,
      datos: (await r.json()) as { ia: { color: string; aviso: string; repetir?: boolean } },
    };
  };
  return { m, rep, yo, subirCara };
}

describe('C-FOTO-CON-CAMISA', () => {
  it('la lectura: sin camisa es rojo con el mensaje amable; con duda, amarillo; con camisa, verde', () => {
    const l = (torso: boolean, conf = 92) => ({
      clase: 'cara' as const,
      legible: true,
      vencido: 'no_se_ve' as const,
      fotoDeOtraFoto: false,
      confianza: 95,
      torsoDescubierto: torso,
      confianzaTorso: conf,
    });
    expect(colorDeFoto('cara', l(true))).toBe('rojo');
    expect(colorDeFoto('cara', l(true, 40))).toBe('amarillo');
    expect(colorDeFoto('cara', l(false))).toBe('verde');
    expect(sinCamisaDe(l(true))).toBe('si');
    expect(sinCamisaDe(l(true, 40))).toBe('duda');
    expect(avisoSinCamisa(false)).toBe(
      'Parece que no tienes camisa puesta. Esta foto la verán tus pasajeros: ponte una franela y tómala otra vez 🙂',
    );
  });

  it('foto sin camisa: no se acepta, se pide repetirla y no se puede dejar «de todos modos»', async () => {
    lectura(() => cara(true));
    const c = await conductor();
    const r = await c.subirCara();
    expect(r.estado).toBe(201);
    expect(r.datos.ia.color).toBe('rojo');
    expect(r.datos.ia.repetir).toBe(true);
    expect(r.datos.ia.aviso).toMatch(/no tienes camisa|not wearing a shirt/);
    const igual = await c.yo('POST', '/datos/conductor/verificacion/foto/cara/insistir', {});
    expect(igual.estado).toBe(409);
  });

  it('foto con camisa: se acepta como siempre', async () => {
    lectura(() => cara(false));
    const c = await conductor();
    const r = await c.subirCara();
    expect(r.estado).toBe(201);
    expect(r.datos.ia.color).toBe('verde');
    expect(r.datos.ia.repetir).toBe(false);
    expect(r.datos.ia.aviso).toBe('');
  });

  it('las ya aprobadas sin camisa: se les pide cambiarla, amable, una vez, sin quitarles el trabajo', async () => {
    lectura(() => cara(true));
    const c = await conductor();
    const env = { ...c.m.extra, DB: c.m.DB } as unknown as Env;
    const clave = `kyc/${c.rep.id}/selfie-prueba`;
    await env.BUCKET!.put(clave, JPEG, { httpMetadata: { contentType: 'image/jpeg' } });
    await c.m.DB.prepare(
      "INSERT OR REPLACE INTO kyc (usuario_id, estado, selfie, revisado_en) VALUES (?, 'aprobado', ?, datetime('now'))",
    )
      .bind(c.rep.id, clave)
      .run();
    const r = await revisarCamisaAprobadas(env, c.m.DB);
    expect(r).toMatchObject({ leidas: 1, sinCamisa: 1, pedidas: 1 });
    // La segunda vuelta no la vuelve a leer ni a avisar.
    expect(await revisarCamisaAprobadas(env, c.m.DB)).toMatchObject({ leidas: 0, pedidas: 0 });
    const avisos = await c.m.DB.prepare(
      "SELECT cuerpo_es FROM avisos_enviados WHERE usuario_id = ? AND tipo = 'cambiar_foto'",
    )
      .bind(c.rep.id)
      .all<{ cuerpo_es: string }>();
    expect(avisos.results).toHaveLength(1);
    expect(avisos.results[0]!.cuerpo_es).toContain('puedes seguir trabajando');
    const bloqueos = await c.m.DB.prepare(
      'SELECT count(*) AS n FROM conductor_bloqueos WHERE conductor_id = ?',
    )
      .bind(c.rep.id)
      .first<{ n: number }>();
    expect(bloqueos?.n).toBe(0);
  });

  it('cambiar la foto de perfil: sin camisa no se acepta; con duda, el equipo la ve marcada', async () => {
    const c = await conductor();
    const admin = await c.m.cuenta('admin', 'Soporte Divoox');
    await c.m.DB.prepare(
      "INSERT OR REPLACE INTO kyc (usuario_id, estado, selfie, revisado_en) VALUES (?, 'aprobado', ?, datetime('now'))",
    )
      .bind(c.rep.id, `kyc/${c.rep.id}/selfie-vieja`)
      .run();
    const pedir = () =>
      c.m.crudo('/datos/kyc/foto-perfil/cambio', {
        method: 'POST',
        headers: { authorization: `Bearer ${c.rep.token}`, 'content-type': 'image/jpeg' },
        body: JPEG as BodyInit,
      });
    lectura(() => cara(true));
    const sin = await pedir();
    expect(sin.status).toBe(422);
    expect(JSON.stringify(await sin.json())).toMatch(/camisa|shirt/);
    lectura(() => cara(true, 40));
    expect((await pedir()).status).toBe(201);
    const lista = await c.m.llamar('GET', '/datos/admin/cambios-foto', undefined, admin.token);
    expect(lista.datos.cambios[0].posibleSinCamisa).toBe(true);
  });
});
