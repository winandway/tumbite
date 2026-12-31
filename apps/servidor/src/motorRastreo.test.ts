import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import { decirDespierto } from './despiertoRastreo';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ALCANCE_TOTAL } from '@tumbite/compartido';
import {
  AJUSTES_MOTOR_DE_FABRICA,
  exigirAlcanceTotalMotor,
  usaMotorNativo,
  type AjustesMotor,
} from './motorRastreo';

/**
 * C-RASTREO-NATIVO (28 dic 2026; todos los países · servidor). El interruptor del motor nativo de Driver:
 * apagado de fábrica, y encendible por lista de conductores o de zonas, sin publicar.
 */
const RUTA = '/datos/repartidor/motor-rastreo';
const ADMIN = '/datos/admin/motor-rastreo';

async function mesa() {
  const m = mundo();
  const rep = await m.cuenta('repartidor', 'Repartidor Prueba');
  const admin = await m.cuenta('admin', 'Soporte Prueba');
  const zona = async (id: string) =>
    (
      await m.DB.prepare('SELECT zona_id FROM repartidores WHERE usuario_id = ?')
        .bind(id)
        .first<{ zona_id: string | null }>()
    )?.zona_id ?? null;
  const poner = (a: Partial<AjustesMotor>) =>
    m.llamar('PUT', ADMIN, { ...AJUSTES_MOTOR_DE_FABRICA, ...a }, admin.token);
  const pregunta = async (token = rep.token) => m.llamar('GET', RUTA, undefined, token);
  return { m, rep, admin, zona, poner, pregunta };
}

import { REFRESCO_LIBRE_S } from './rutas/operacion';
import { rutaEnCurso } from './pruebas/flex';

describe('C-RASTREO-NATIVO · la regla del interruptor', () => {
  const quien = { conductorId: 'conductor-1', zonaId: 'zona-1' };
  it('de fábrica está apagado', () => {
    expect(AJUSTES_MOTOR_DE_FABRICA.modo).toBe('apagado');
    expect(usaMotorNativo(AJUSTES_MOTOR_DE_FABRICA, quien)).toBe(false);
  });
  it('apagado gana aunque el conductor y su zona estén en las listas', () => {
    expect(
      usaMotorNativo({ modo: 'apagado', conductores: ['conductor-1'], zonas: ['zona-1'] }, quien),
    ).toBe(false);
  });
  it('por lista: entra el conductor nombrado o el de una zona nombrada; nadie más', () => {
    const a: AjustesMotor = { modo: 'listas', conductores: ['conductor-1'], zonas: ['zona-9'] };
    expect(usaMotorNativo(a, quien)).toBe(true);
    expect(usaMotorNativo(a, { conductorId: 'conductor-2', zonaId: 'zona-9' })).toBe(true);
    expect(usaMotorNativo(a, { conductorId: 'conductor-2', zonaId: 'zona-1' })).toBe(false);
    expect(usaMotorNativo(a, { conductorId: 'conductor-2', zonaId: null })).toBe(false);
  });
  it('las listas vacías no encienden a nadie', () => {
    expect(usaMotorNativo({ modo: 'listas', conductores: [], zonas: [] }, quien)).toBe(false);
  });
});

describe('C-RASTREO-NATIVO · la ruta que pregunta Driver', () => {
  it('sin nada guardado contesta que no', async () => {
    const { pregunta } = await mesa();
    const r = await pregunta();
    expect(r.estado).toBe(200);
    expect(r.datos).toEqual({ nativo: false });
  });

  it('con el conductor en la lista contesta que sí, y a otro conductor que no', async () => {
    const { m, rep, poner, pregunta } = await mesa();
    expect((await poner({ modo: 'listas', conductores: [rep.id] })).estado).toBe(200);
    expect((await pregunta()).datos).toEqual({ nativo: true });
    const otro = await m.cuenta('repartidor', 'Otro Repartidor');
    expect((await pregunta(otro.token)).datos).toEqual({ nativo: false });
  });

  it('con su zona en la lista contesta que sí; al apagar, que no, sin borrar las listas', async () => {
    const { m, rep, zona, poner, pregunta } = await mesa();
    // La ficha del conductor nace con su primera pregunta; se le pone una zona que existe.
    await m.llamar('GET', '/datos/repartidor/estado', undefined, rep.token);
    const z =
      (await zona(rep.id)) ??
      (await m.DB.prepare('SELECT id FROM zonas LIMIT 1').first<{ id: string }>())!.id;
    await m.DB.prepare('UPDATE repartidores SET zona_id = ? WHERE usuario_id = ?')
      .bind(z, rep.id)
      .run();
    expect(await zona(rep.id)).toBe(z);
    await poner({ modo: 'listas', zonas: [z] });
    expect((await pregunta()).datos).toEqual({ nativo: true });
    await poner({ modo: 'apagado', zonas: [z] });
    expect((await pregunta()).datos).toEqual({ nativo: false });
  });

  it('lo guardado ilegible vale como apagado', async () => {
    const { m, pregunta } = await mesa();
    await m.DB.prepare(
      "INSERT INTO config (clave, valor) VALUES ('motor_rastreo_nativo', 'no es json')",
    ).run();
    expect((await pregunta()).datos).toEqual({ nativo: false });
  });

  it('sin sesión no entra, y un cliente tampoco', async () => {
    const { m, pregunta } = await mesa();
    expect((await m.llamar('GET', RUTA)).estado).toBe(401);
    const cliente = await m.cuenta('cliente', 'Cliente Prueba');
    expect((await pregunta(cliente.token)).estado).toBe(403);
  });

  it('presupuesto: una sola consulta a la base, y ninguna escritura', async () => {
    const { m, rep } = await mesa();
    const sentencias: string[] = [];
    const base = m.DB as unknown as { prepare(sql: string): unknown };
    const original = base.prepare.bind(base);
    base.prepare = (sql: string) => {
      sentencias.push(sql);
      return original(sql);
    };
    const r = await m.llamar('GET', RUTA, undefined, rep.token);
    base.prepare = original;
    expect(r.estado).toBe(200);
    const propias = sentencias.filter((s) =>
      /motor_rastreo_nativo|zona_id FROM repartidores/.test(s),
    );
    expect(propias).toHaveLength(1);
    expect(sentencias.filter((s) => /^\s*(INSERT|UPDATE|DELETE)/i.test(s))).toHaveLength(0);
  });
});

describe('C-RASTREO-NATIVO · la escritura es del equipo', () => {
  it('el equipo lo lee y lo cambia, queda en la auditoría, y un conductor no puede', async () => {
    const { m, rep, admin, poner } = await mesa();
    expect((await m.llamar('GET', ADMIN, undefined, admin.token)).datos).toMatchObject({
      ajustes: AJUSTES_MOTOR_DE_FABRICA,
    });
    const r = await poner({ modo: 'listas', conductores: [rep.id, rep.id] });
    expect(r.datos).toMatchObject({
      ajustes: { modo: 'listas', conductores: [rep.id], zonas: [] },
    });
    const rastro = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM auditoria_admin WHERE accion = 'motor_rastreo_ajustes'",
    ).first<{ n: number }>();
    expect(rastro?.n).toBe(1);
    expect((await m.llamar('PUT', ADMIN, AJUSTES_MOTOR_DE_FABRICA, rep.token)).estado).toBe(403);
    expect((await m.llamar('GET', ADMIN, undefined, rep.token)).estado).toBe(403);
  });

  it('cambiarlo exige ALCANCE TOTAL: quien tiene el permiso pero solo unas zonas no puede, y nada cambia', async () => {
    const { m, rep, admin, pregunta } = await mesa();
    const zona = (await m.DB.prepare('SELECT id FROM zonas LIMIT 1').first<{ id: string }>())!.id;
    const correo = `emp-${Math.random().toString(36).slice(2)}@ejemplo.com`;
    const inv = await m.llamar(
      'POST',
      '/datos/admin/equipo/invitaciones',
      {
        correo,
        nombre: 'Persona Equipo',
        plantillas: ['total'],
        motivo: 'Alta de prueba',
        alcance: { zonas: [zona] },
      },
      admin.token,
    );
    expect(inv.estado, JSON.stringify(inv.datos)).toBe(201);
    const codigo = new URL((inv.datos as { enlace: string }).enlace).searchParams.get('code');
    const alta = await m.llamar('POST', '/datos/equipo-interno/invitacion/aceptar', {
      codigo,
      nombre: 'Persona Equipo',
      clave: 'clave-segura-1',
    });
    expect(alta.estado, JSON.stringify(alta.datos)).toBe(201);
    const limitado = (alta.datos as { token: string }).token;
    // Con zonas limitadas el permiso de configuración ni se le entrega: no lee ni cambia.
    expect((await m.llamar('GET', ADMIN, undefined, limitado)).estado).toBe(403);
    const r = await m.llamar(
      'PUT',
      ADMIN,
      { modo: 'listas', conductores: [rep.id], zonas: [] },
      limitado,
    );
    expect(r.estado).toBe(403);
    expect((await pregunta()).datos).toEqual({ nativo: false });
    const rastro = await m.DB.prepare(
      "SELECT COUNT(*) AS n FROM auditoria_admin WHERE accion = 'motor_rastreo_ajustes'",
    ).first<{ n: number }>();
    expect(rastro?.n).toBe(0);
  });

  it('la guarda propia de la ruta: alcance limitado lanza 403, alcance total y el superadmin pasan, y la ruta la llama', () => {
    const limitado = { alcance: { paises: null, zonas: ['zona-1'], servicios: null } };
    expect(() => exigirAlcanceTotalMotor(limitado)).toThrowError(/alcance total/);
    try {
      exigirAlcanceTotalMotor({ alcance: { paises: ['VE'], zonas: null, servicios: null } });
      expect.unreachable();
    } catch (e) {
      expect((e as { estado?: number }).estado ?? (e as { status?: number }).status).toBe(403);
    }
    expect(() => exigirAlcanceTotalMotor({ alcance: ALCANCE_TOTAL })).not.toThrow();
    expect(() => exigirAlcanceTotalMotor(null)).not.toThrow();
    const rutas = readFileSync(join(__dirname, 'rutas/operacion.ts'), 'utf8');
    const desde = rutas.indexOf("operacion.put('/admin/motor-rastreo'");
    const cuerpo = rutas.slice(desde, rutas.indexOf('\n});', desde));
    expect(cuerpo.indexOf('exigirAlcanceTotalMotor(accesoDe(c));')).toBeGreaterThan(-1);
    expect(cuerpo.indexOf('exigirAlcanceTotalMotor(accesoDe(c));')).toBeLessThan(
      cuerpo.indexOf('guardarAjustesMotor('),
    );
  });

  it('rechaza un modo que no existe y listas desmedidas', async () => {
    const { m, admin } = await mesa();
    const mal = await m.llamar(
      'PUT',
      ADMIN,
      { modo: 'todos', conductores: [], zonas: [] },
      admin.token,
    );
    expect(mal.estado).toBe(400);
    const largas = await m.llamar(
      'PUT',
      ADMIN,
      {
        modo: 'listas',
        conductores: Array.from({ length: 501 }, (_, i) => `conductor-${i}`),
        zonas: [],
      },
      admin.token,
    );
    expect(largas.estado).toBe(400);
  });
});

describe('C-RASTREO-NATIVO · la ruta de ubicación dice si el conductor sigue conectado', () => {
  const PUNTO = { lat: 10.0, lng: -67.0, precision: 8, edadMs: 400, enviadaEn: Date.now() };
  async function conductor() {
    const { m, rep } = await mesa();
    // La ficha nace con su primera pregunta.
    await m.llamar('GET', '/datos/repartidor/estado', undefined, rep.token);
    const poner = (conectado: 0 | 1) =>
      m.DB.prepare('UPDATE repartidores SET conectado = ? WHERE usuario_id = ?')
        .bind(conectado, rep.id)
        .run();
    const punto = () => m.llamar('POST', '/datos/repartidor/ubicacion', PUNTO, rep.token);
    const lote = () =>
      m.llamar('POST', '/datos/repartidor/ubicaciones', { puntos: [PUNTO] }, rep.token);
    return { m, rep, poner, punto, lote };
  }

  it('conectado: la respuesta trae «conectado: true», en el punto y en el lote', async () => {
    const { poner, punto, lote } = await conductor();
    await poner(1);
    const r = await punto();
    expect(r.estado).toBe(200);
    expect(r.datos).toMatchObject({ ok: true, conectado: true });
    expect((await lote()).datos).toMatchObject({ conectado: true });
  });

  it('desconectado por el servidor: sigue contestando 200, con «conectado: false»', async () => {
    const { poner, punto, lote } = await conductor();
    await poner(0);
    const r = await punto();
    expect(r.estado).toBe(200);
    expect(r.datos).toMatchObject({ ok: true, conectado: false });
    const l = await lote();
    expect(l.estado).toBe(200);
    expect(l.datos).toMatchObject({ conectado: false });
  });

  it('dice si GUARDÓ la posición: la primera sí; la repetida dentro del piso no, con lo que falta', async () => {
    const { m, poner, punto, lote } = await conductor();
    await poner(1);
    const primera = await punto();
    expect(primera.datos).toMatchObject({ ok: true, guardado: true });
    expect(primera.datos).not.toHaveProperty('faltaS');
    const sentencias: string[] = [];
    const base = m.DB as unknown as { prepare(sql: string): unknown };
    const original = base.prepare.bind(base);
    base.prepare = (sql: string) => {
      sentencias.push(sql);
      return original(sql);
    };
    const repetida = await punto();
    base.prepare = original;
    expect(repetida.estado).toBe(200);
    expect(repetida.datos).toMatchObject({ ok: true, guardado: false });
    const falta = (repetida.datos as { faltaS: number }).faltaS;
    expect(falta).toBeGreaterThan(0);
    expect(falta).toBeLessThanOrEqual(REFRESCO_LIBRE_S);
    // Y de verdad no escribió la ficha: «guardado: false» no es una forma de hablar.
    expect(sentencias.filter((x) => /UPDATE repartidores SET lat/i.test(x))).toHaveLength(0);
    expect((await lote()).datos).toMatchObject({ guardado: false, recibidos: 1 });
  });

  it('una lectura vieja o simulada nunca dice «guardado»', async () => {
    const { m, rep, poner } = await conductor();
    await poner(1);
    const vieja = await m.llamar(
      'POST',
      '/datos/repartidor/ubicacion',
      { ...PUNTO, edadMs: 3_600_000 },
      rep.token,
    );
    expect(vieja.datos).toMatchObject({ lecturaVieja: true, guardado: false });
    const simulada = await m.llamar(
      'POST',
      '/datos/repartidor/ubicacion',
      { ...PUNTO, simulada: true },
      rep.token,
    );
    expect(simulada.datos).toMatchObject({ simulada: true, guardado: false });
  });

  /**
   * El TOTAL exacto de sentencias que prepara una llamada, medido en el commit anterior a «conectado» y
   * «guardado» (la ruta contestaba solo «ok»). Una sola consulta o escritura de más, del tipo que sea,
   * cambia el número y esto cae. Si la ruta cambia a propósito, se mide de nuevo y se anota aquí.
   */
  const TOTAL_ANTES = {
    conectado: { punto: { guarda: 12, noGuarda: 8 }, lote: { guarda: 12, noGuarda: 8 } },
    desconectado: { punto: { guarda: 12, noGuarda: 8 }, lote: { guarda: 12, noGuarda: 8 } },
  } as const;

  async function contarSentencias(
    m: Awaited<ReturnType<typeof conductor>>['m'],
    f: () => Promise<unknown>,
  ) {
    const sentencias: string[] = [];
    const base = m.DB as unknown as { prepare(sql: string): unknown };
    const original = base.prepare.bind(base);
    base.prepare = (sql: string) => {
      sentencias.push(sql);
      return original(sql);
    };
    try {
      await f();
    } finally {
      base.prepare = original;
    }
    return sentencias;
  }

  it.each([
    ['conectado', 'punto'],
    ['conectado', 'lote'],
    ['desconectado', 'punto'],
    ['desconectado', 'lote'],
  ] as const)(
    'decirlo no cuesta nada: %s, %s, el mismo TOTAL de sentencias que antes, guarde o no',
    async (estado, forma) => {
      const { m, rep, poner, punto, lote } = await conductor();
      await poner(estado === 'conectado' ? 1 : 0);
      const llamar = forma === 'punto' ? punto : lote;
      // C-MODO-DESPIERTO lee su ajuste una vez cada dos minutos por servidor, no por posición. Ya leído,
      // cada posición cuesta lo de siempre (el tope de esa lectura lo mide despiertoRastreo.test.ts).
      await decirDespierto(m.DB, rep.id);
      const guarda = await contarSentencias(m, llamar);
      const noGuarda = await contarSentencias(m, llamar);
      expect({ guarda: guarda.length, noGuarda: noGuarda.length }).toEqual(
        TOTAL_ANTES[estado][forma],
      );
      // La medida mide de verdad: cuenta las sentencias de la ruta (su ficha entre ellas).
      expect(
        guarda.some((x) => x.includes('SELECT * FROM repartidores WHERE usuario_id = ?')),
      ).toBe(true);
      // Y no reconecta ni desconecta a nadie.
      expect(
        [...guarda, ...noGuarda].filter((x) =>
          /UPDATE repartidores SET[^;]*\bconectado\s*=/i.test(x),
        ),
      ).toHaveLength(0);
      const ficha = await m.DB.prepare('SELECT conectado FROM repartidores WHERE usuario_id = ?')
        .bind(rep.id)
        .first<{ conectado: number }>();
      expect(ficha?.conectado).toBe(estado === 'conectado' ? 1 : 0);
    },
  );

  it('en una ruta de Flex el conductor figura desconectado en su ficha y SIGUE en ruta: nunca «conectado: false»', async () => {
    const m = mundo();
    const { cond } = await rutaEnCurso(m);
    const ficha = await m.DB.prepare('SELECT conectado FROM repartidores WHERE usuario_id = ?')
      .bind(cond.id)
      .first<{ conectado: number }>();
    expect(Number(ficha?.conectado ?? 0)).toBe(0);
    const PUNTO_FLEX = {
      lat: 25.77,
      lng: -80.19,
      precision: 8,
      edadMs: 400,
      enviadaEn: Date.now(),
    };
    const r = await m.llamar('POST', '/datos/repartidor/ubicacion', PUNTO_FLEX, cond.token);
    expect(r.estado).toBe(200);
    expect(r.datos).toMatchObject({ ok: true, conectado: true });
    const l = await m.llamar(
      'POST',
      '/datos/repartidor/ubicaciones',
      { puntos: [PUNTO_FLEX] },
      cond.token,
    );
    expect(l.datos).toMatchObject({ conectado: true });
    // Cuando la ruta no llega a mirar si tiene trabajo (lectura vieja), no lo sabe: NO manda el campo.
    const vieja = await m.llamar(
      'POST',
      '/datos/repartidor/ubicacion',
      { ...PUNTO_FLEX, edadMs: 3_600_000 },
      cond.token,
    );
    expect(vieja.datos).toMatchObject({ lecturaVieja: true });
    expect(vieja.datos).not.toHaveProperty('conectado');
  });

  it('desconectado y sin saber si tiene trabajo (lectura vieja o simulada): el campo no viene; conectado, sí', async () => {
    const { m, rep, poner } = await conductor();
    await poner(0);
    const vieja = { ...PUNTO, edadMs: 3_600_000 };
    const d = await m.llamar('POST', '/datos/repartidor/ubicacion', vieja, rep.token);
    expect(d.datos).not.toHaveProperty('conectado');
    const s2 = await m.llamar(
      'POST',
      '/datos/repartidor/ubicacion',
      { ...PUNTO, simulada: true },
      rep.token,
    );
    expect(s2.datos).not.toHaveProperty('conectado');
    await poner(1);
    const c = await m.llamar('POST', '/datos/repartidor/ubicacion', vieja, rep.token);
    expect(c.datos).toMatchObject({ conectado: true });
  });
});
