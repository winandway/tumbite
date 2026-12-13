import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { Env } from './env';
import { mundo } from './pruebas/ayuda';
import { plataformaDe } from './rastro';
import { releerAtrasadas } from './relecturaAtrasadas';
import { revisarPendientesConIa } from './rutas/verificacionConductor';
import { type RespuestaIa, estadoPermisoIa, usarModeloVerificacion } from './verificacionIa';

/**
 * C-IPHONE-ESPERA-EL-SI (12 dic 2026, Gerencia; dictamen del auditor de tiendas, Apple 5.1.2(i)).
 * En iPhone la lectura automática de los documentos espera el «sí» del conductor en la pantalla del
 * aviso. En Android y en la web sigue leyéndose sola (C-LECTURA-SIN-CASILLA).
 */
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10, 0x4a, 0x46, 0x49, 0x46, 0, 1]);
const BUENA: RespuestaIa = {
  texto: JSON.stringify({
    clase: 'identidad_frente',
    legible: true,
    vencido: 'no',
    confianza: 95,
    numero: 'V-00000001',
    nacimiento: '1990-04-12',
    confianzaNacimiento: 96,
  }),
  entrada: 1300,
  salida: 150,
};
afterEach(() => usarModeloVerificacion(null));

async function escenario() {
  const llamadas = { n: 0 };
  usarModeloVerificacion(async () => {
    llamadas.n++;
    return BUENA;
  });
  const m = mundo(
    { DEEPSEEK_API_KEY: 'llave-de-mentira-para-pruebas-000000' },
    { host: 'staging.tumbite.com' },
  );
  const entorno = { DB: m.DB, ...m.extra } as unknown as Env;
  /** Un conductor; `aparato` dice cómo se sabe que usa Driver de iPhone (o que no). */
  const conductor = async (nombre: string, aparato: 'entrada_ios' | 'aviso_ios' | 'android') => {
    const c = await m.cuenta('repartidor', nombre);
    if (aparato === 'entrada_ios')
      await m.DB.prepare(
        "INSERT INTO rastro_cuenta (usuario_id, tipo, app, version, plataforma) VALUES (?, 'entrada', 'repartidor', '1.0.0', 'ios')",
      )
        .bind(c.id)
        .run();
    else
      await m.DB.prepare(
        "INSERT INTO dispositivos (token, usuario_id, plataforma, app) VALUES (?, ?, ?, 'repartidor')",
      )
        .bind(`aparato-${c.id}`, c.id, aparato === 'aviso_ios' ? 'ios' : 'android')
        .run();
    return c;
  };
  const subir = (token: string) =>
    m.crudo('/datos/conductor/verificacion/foto/doc_frente?origen=camara', {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'image/jpeg' },
      body: JPEG,
    });
  const foto = async (id: string) =>
    (await m.DB.prepare(
      "SELECT ia_color AS color, ia_motivo AS motivo FROM verificacion_fotos WHERE conductor_id = ? AND estado = 'vigente'",
    )
      .bind(id)
      .first<{ color: string; motivo: string }>())!;
  const aviso = (token: string, acepto: boolean) =>
    m.llamar('POST', '/datos/conductor/aviso-ia', { acepto, plataforma: 'ios' }, token);
  return { m, entorno, llamadas, conductor, subir, foto, aviso };
}

describe('C-IPHONE-ESPERA-EL-SI: en iPhone la lectura espera el «sí» del aviso', () => {
  it('la app de iPhone se reconoce por lo que manda y por el aparato', () => {
    expect(plataformaDe('repartidor/1.0.0 ios', undefined)).toBe('ios');
    expect(plataformaDe(undefined, 'Driver/7 CFNetwork/1568 Darwin/25.0')).toBe('ios');
    // La web abierta en un iPhone no es la app de la tienda.
    expect(plataformaDe(undefined, 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0)')).not.toBe('ios');
  });

  it('sin contestar el aviso, la foto del conductor de iPhone se guarda y NO sale a leerse', async () => {
    const e = await escenario();
    for (const aparato of ['entrada_ios', 'aviso_ios'] as const) {
      const c = await e.conductor(
        aparato === 'entrada_ios' ? 'Entra Con iPhone' : 'Aparato iPhone',
        aparato,
      );
      e.llamadas.n = 0;
      expect((await e.subir(c.token)).status).toBe(201);
      expect(e.llamadas.n).toBe(0);
      expect(await e.foto(c.id)).toEqual({ color: 'sin_ia', motivo: 'espera_si' });
      expect(await estadoPermisoIa(e.m.DB, c.id)).toBe('espera_si');
    }
  });

  it('cuando da su «sí» en el aviso, lo que ya subió se lee solo', async () => {
    const e = await escenario();
    const c = await e.conductor('iPhone Acepta', 'entrada_ios');
    await e.subir(c.token);
    e.llamadas.n = 0;
    expect((await e.aviso(c.token, true)).estado).toBe(200);
    expect(e.llamadas.n).toBe(1);
    const f = await e.foto(c.id);
    expect(f.color).not.toBe('sin_ia');
    expect(await estadoPermisoIa(e.m.DB, c.id)).toBe('vigente');
    // Y lo siguiente que suba se lee al momento.
    e.llamadas.n = 0;
    expect((await e.subir(c.token)).status).toBe(201);
    expect(e.llamadas.n).toBe(1);
  });

  it('una foto que llega desde Driver de iPhone marca la cuenta en ese momento y tampoco sale a leerse', async () => {
    const e = await escenario();
    // Sin ninguna marca previa de iPhone (entró antes de que existiera el rastro).
    const c = await e.m.cuenta('repartidor', 'Sin Marca Previa');
    e.llamadas.n = 0;
    const r = await e.m.crudo('/datos/conductor/verificacion/foto/doc_frente?origen=camara', {
      method: 'POST',
      headers: {
        authorization: `Bearer ${c.token}`,
        'content-type': 'image/jpeg',
        'x-tumbite-app': 'repartidor/1.0.0 ios',
      },
      body: JPEG,
    });
    expect(r.status).toBe(201);
    expect(e.llamadas.n).toBe(0);
    expect(await e.foto(c.id)).toEqual({ color: 'sin_ia', motivo: 'espera_si' });
    // La marca queda guardada: la relectura del reloj tampoco la toca después.
    expect(await estadoPermisoIa(e.m.DB, c.id)).toBe('espera_si');
  });

  it('si prefiere que lo revise una persona, queda dicho así y no se lee', async () => {
    const e = await escenario();
    const c = await e.conductor('iPhone Persona', 'entrada_ios');
    expect((await e.aviso(c.token, false)).estado).toBe(200);
    e.llamadas.n = 0;
    await e.subir(c.token);
    expect(e.llamadas.n).toBe(0);
    expect(await e.foto(c.id)).toEqual({ color: 'sin_ia', motivo: 'sin_permiso' });
  });

  it('en Android no cambia nada: sin contestar el aviso, la foto se lee', async () => {
    const e = await escenario();
    const c = await e.conductor('Android Sin Casilla', 'android');
    e.llamadas.n = 0;
    expect((await e.subir(c.token)).status).toBe(201);
    expect(e.llamadas.n).toBe(1);
    expect((await e.foto(c.id)).color).not.toBe('sin_ia');
  });

  it('la relectura de atrasadas se salta al conductor de iPhone sin «sí» y lee al de Android', async () => {
    const e = await escenario();
    const iphone = await e.conductor('iPhone Atrasado', 'entrada_ios');
    const android = await e.conductor('Android Atrasado', 'android');
    for (const c of [iphone, android]) await e.subir(c.token);
    await e.m.DB.prepare(
      "UPDATE verificacion_fotos SET ia_color = 'sin_ia', ia_clase = '', ia_confianza = NULL, ia_json = '', ia_motivo = ''",
    ).run();
    e.llamadas.n = 0;
    const vuelta = () => releerAtrasadas(e.entorno, e.m.DB, revisarPendientesConIa);
    expect(await vuelta()).toMatchObject({ conductores: 1, estado: 'sigue' });
    expect((await vuelta()).estado).toBe('fin');
    expect(e.llamadas.n).toBe(1);
    expect((await e.foto(android.id)).color).not.toBe('sin_ia');
    expect((await e.foto(iphone.id)).color).toBe('sin_ia');
  });

  it('la ficha del equipo dice por qué no hay lectura, en español y en inglés', () => {
    const panel = readFileSync(
      join(__dirname, '..', '..', 'panel', 'src', 'panel', 'KycSimple.tsx'),
      'utf8',
    );
    expect(panel).toContain('usa iPhone y aún no contestó el aviso de la app');
    expect(panel).toContain('they use iPhone and haven’t answered the in-app notice');
  });
});
