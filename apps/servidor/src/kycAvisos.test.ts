import { describe, expect, it } from 'vitest';
import { mundo } from './pruebas/ayuda';
import type { Env } from './env';
import {
  avisarVencimientos,
  recordarSinEnviar,
  recordatorioQueToca,
  textoRecordatorio,
  textoVence,
} from './kycAvisos';
import { AJUSTES_REZAGADOS_DE_FABRICA, guardarAjustesRezagados } from './rezagados';
import { guardarConfigRobot } from './robotIdentidad';

/**
 * C-KYC-AUTO (11 dic 2026): la licencia y el seguro avisan antes de vencer (30 y 7 días, una vez cada
 * plazo) y quien empezó y no envió nada recibe DOS recordatorios amables (día 1 y día 3) y nada más,
 * dentro de los topes de los recordatorios de registro.
 */
describe('C-KYC-AUTO: los textos de los avisos', () => {
  it('el aviso de vencimiento dice qué vence, cuándo y cuánto falta, en los dos idiomas', () => {
    const es = textoVence('licencia', '2027-01-10', 30, 'es');
    expect(es.titulo).toBe('Tu licencia vence pronto');
    expect(es.cuerpo).toContain('10 de enero de 2027');
    expect(es.cuerpo).toContain('faltan 30 días');
    const en = textoVence('seguro', '2027-01-10', 1, 'en');
    expect(en.titulo).toBe('Your insurance expires soon');
    expect(en.cuerpo).toContain('January 10, 2027');
    expect(en.cuerpo).toContain('1 day left');
  });

  it('el recordatorio es amable, nombra a la persona y no suena a máquina', () => {
    const uno = textoRecordatorio(1, 'Mariana Ejemplo', 'es');
    expect(uno.cuerpo).toMatch(/^Mariana, empezaste/);
    expect(textoRecordatorio(1, '', 'en').cuerpo).toMatch(/^You started/);
    for (const i of ['es', 'en'] as const)
      for (const n of [1, 2])
        expect(JSON.stringify(textoRecordatorio(n, 'Ana', i))).not.toMatch(
          /asistente virtual|virtual assistant|bot|inteligencia artificial/i,
        );
  });
});

describe('C-KYC-AUTO: qué recordatorio toca', () => {
  const base = {
    horasDesdeQueEmpezo: 30,
    deFotos: 0,
    enTotal: 0,
    horasDelUltimo: null,
    minutosLocales: 12 * 60,
    horaDesde: 8,
    horaHasta: 20,
    topePorPersona: 6,
  };
  it('el primero al día siguiente, el segundo a los 3 días, y nada más', () => {
    expect(recordatorioQueToca({ ...base, horasDesdeQueEmpezo: 10 })).toBe('aun_no');
    expect(recordatorioQueToca(base)).toBe(1);
    expect(recordatorioQueToca({ ...base, deFotos: 1, enTotal: 1, horasDelUltimo: 30 })).toBe(
      'aun_no',
    );
    expect(
      recordatorioQueToca({
        ...base,
        horasDesdeQueEmpezo: 80,
        deFotos: 1,
        enTotal: 1,
        horasDelUltimo: 50,
      }),
    ).toBe(2);
    expect(
      recordatorioQueToca({
        ...base,
        horasDesdeQueEmpezo: 900,
        deFotos: 2,
        enTotal: 2,
        horasDelUltimo: 800,
      }),
    ).toBe('ya_los_dos');
  });
  it('respeta los topes que ya existen: uno al día, el tope por persona y el horario local', () => {
    expect(recordatorioQueToca({ ...base, enTotal: 1, horasDelUltimo: 5 })).toBe('ya_hoy');
    expect(recordatorioQueToca({ ...base, enTotal: 6, horasDelUltimo: 90 })).toBe('tope_persona');
    expect(recordatorioQueToca({ ...base, minutosLocales: 7 * 60 })).toBe('fuera_de_horario');
    expect(recordatorioQueToca({ ...base, minutosLocales: 20 * 60 })).toBe('fuera_de_horario');
  });
});

async function escenario() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Equipo Divoox');
  const env = { DB: m.DB, ...m.extra } as unknown as Env;
  await guardarConfigRobot(m.DB, admin.id, { activo: true });
  // El horario local no es lo que se prueba aquí (lleva su prueba pura arriba).
  const ajustes = (x: Partial<typeof AJUSTES_REZAGADOS_DE_FABRICA> = {}) =>
    guardarAjustesRezagados(m.DB, {
      ...AJUSTES_REZAGADOS_DE_FABRICA,
      horaDesde: 0,
      horaHasta: 24,
      ...x,
    });
  await ajustes();
  const dias = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
  const avisos = async (id: string) =>
    (
      await m.DB.prepare(
        "SELECT titulo_es, titulo_en, cuerpo_es FROM avisos_enviados WHERE usuario_id = ? AND titulo_es LIKE '%vence pronto' ORDER BY id",
      )
        .bind(id)
        .all<{ titulo_es: string; titulo_en: string; cuerpo_es: string }>()
    ).results;
  const licencia = async (conductorId: string, vence: string, estado = 'aprobado') => {
    const id = crypto.randomUUID();
    await m.DB.prepare(
      "INSERT INTO conductor_documentos (id, conductor_id, tipo, clave, vence_en, estado) VALUES (?, ?, 'licencia_conducir', 'x', ?, ?)",
    )
      .bind(id, conductorId, vence, estado)
      .run();
    return id;
  };
  /** Un conductor que se registró hace `horas` y no envió nada. */
  const sinEnviar = async (nombre: string, horas: number) => {
    const r = await m.cuenta('repartidor', nombre);
    await m.DB.batch([
      m.DB.prepare(`UPDATE usuarios SET creado_en = datetime('now', ?) WHERE id = ?`).bind(
        `-${horas} hours`,
        r.id,
      ),
      m.DB.prepare(
        "INSERT INTO kyc (usuario_id, estado) VALUES (?, 'sin_enviar') ON CONFLICT(usuario_id) DO UPDATE SET estado = 'sin_enviar'",
      ).bind(r.id),
    ]);
    return r;
  };
  const recordatorios = async (id: string) =>
    (
      await m.DB.prepare(
        "SELECT numero, canal, paso, origen FROM rezagados_mensajes WHERE usuario_id = ? AND canal != 'equipo' ORDER BY numero",
      )
        .bind(id)
        .all<{ numero: number; canal: string; paso: string; origen: string }>()
    ).results;
  /** Como si el último recordatorio hubiera salido hace `horas`. */
  const envejecer = (id: string, horas: number) =>
    m.DB.batch([
      m.DB.prepare(
        `UPDATE rezagados_mensajes SET creado_en = datetime(creado_en, ?) WHERE usuario_id = ?`,
      ).bind(`-${horas} hours`, id),
      m.DB.prepare(`UPDATE usuarios SET creado_en = datetime(creado_en, ?) WHERE id = ?`).bind(
        `-${horas} hours`,
        id,
      ),
    ]);
  return { m, env, admin, ajustes, dias, avisos, licencia, sinEnviar, recordatorios, envejecer };
}

describe('C-KYC-AUTO: la licencia y el seguro avisan antes de vencer', () => {
  it('avisa una vez a los 30 días y otra a los 7, en español e inglés, y nunca repite', async () => {
    const e = await escenario();
    const c = await e.m.cuenta('repartidor', 'Conductor Vigente');
    const doc = await e.licencia(c.id, e.dias(20));
    expect(await avisarVencimientos(e.env, e.m.DB)).toBe(1);
    expect(await avisarVencimientos(e.env, e.m.DB)).toBe(0);
    let a = await e.avisos(c.id);
    expect(a).toHaveLength(1);
    expect(a[0]).toMatchObject({
      titulo_es: 'Tu licencia vence pronto',
      titulo_en: 'Your license expires soon',
    });
    expect(a[0]!.cuerpo_es).toContain('faltan 20 días');
    // Pasan los días: entra en la última semana y sale el segundo aviso, una sola vez.
    await e.m.DB.prepare('UPDATE conductor_documentos SET vence_en = ? WHERE id = ?')
      .bind(e.dias(6), doc)
      .run();
    expect(await avisarVencimientos(e.env, e.m.DB)).toBe(1);
    expect(await avisarVencimientos(e.env, e.m.DB)).toBe(0);
    a = await e.avisos(c.id);
    expect(a).toHaveLength(2);
    expect(a[1]!.cuerpo_es).toContain('faltan 6 días');
    const { results: marcas } = await e.m.DB.prepare(
      'SELECT dias FROM avisos_vencimiento WHERE documento_id = ? ORDER BY dias',
    )
      .bind(doc)
      .all<{ dias: number }>();
    expect(marcas.map((x) => x.dias)).toEqual([7, 30]);
  });

  it('el seguro aprobado de un vehículo avisa igual', async () => {
    const e = await escenario();
    const c = await e.m.cuenta('repartidor', 'Conductor Con Seguro');
    await e.m.DB.prepare(
      "INSERT INTO vehiculos (id, conductor_id, tipo, placa, estado) VALUES ('veh-1', ?, 'moto', 'AB1C23D', 'aprobado')",
    )
      .bind(c.id)
      .run();
    await e.m.DB.prepare(
      "INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, vence_en, estado) VALUES ('vd-1', 'veh-1', 'seguro', 'x', ?, 'aprobado')",
    )
      .bind(e.dias(5))
      .run();
    expect(await avisarVencimientos(e.env, e.m.DB)).toBe(1);
    expect((await e.avisos(c.id))[0]!.titulo_es).toBe('Tu seguro vence pronto');
  });

  it('no avisa de lo que vence lejos, de lo ya vencido, de lo no aprobado ni con el interruptor apagado', async () => {
    const e = await escenario();
    const c = await e.m.cuenta('repartidor', 'Conductor Lejos');
    await e.licencia(c.id, e.dias(90));
    await e.licencia(c.id, e.dias(-3));
    await e.licencia(c.id, e.dias(10), 'pendiente');
    expect(await avisarVencimientos(e.env, e.m.DB)).toBe(0);
    const d = await e.m.cuenta('repartidor', 'Conductor Apagado');
    await e.licencia(d.id, e.dias(10));
    await guardarConfigRobot(e.m.DB, e.admin.id, { avisosVencimiento: false });
    expect(await avisarVencimientos(e.env, e.m.DB)).toBe(0);
    await guardarConfigRobot(e.m.DB, e.admin.id, { avisosVencimiento: true });
    expect(await avisarVencimientos(e.env, e.m.DB)).toBe(1);
  });
});

describe('C-KYC-AUTO: el recordatorio a quien empezó y no envió nada', () => {
  it('uno al día siguiente, otro a los 3 días, y nada más', async () => {
    const e = await escenario();
    const nuevo = await e.sinEnviar('Recien Llegado', 5);
    const c = await e.sinEnviar('Mariana Ejemplo', 30);
    expect(await recordarSinEnviar(e.env, e.m.DB)).toBe(1);
    expect(await e.recordatorios(nuevo.id)).toHaveLength(0);
    expect(await e.recordatorios(c.id)).toEqual([
      { numero: 1, canal: 'aviso', paso: 'fotos', origen: 'auto' },
    ]);
    // La misma hora y al día siguiente todavía no toca el segundo.
    expect(await recordarSinEnviar(e.env, e.m.DB)).toBe(0);
    await e.envejecer(c.id, 30);
    expect(await recordarSinEnviar(e.env, e.m.DB)).toBe(0);
    // A los 3 días de empezar (y dos días después del primero) sale el segundo.
    await e.envejecer(c.id, 20);
    expect(await recordarSinEnviar(e.env, e.m.DB)).toBe(1);
    expect((await e.recordatorios(c.id)).map((x) => x.numero)).toEqual([1, 2]);
    // Y ahí se acaba, pase el tiempo que pase.
    await e.envejecer(c.id, 500);
    expect(await recordarSinEnviar(e.env, e.m.DB)).toBe(0);
    expect(await e.recordatorios(c.id)).toHaveLength(2);
  });

  it('no le escribe a quien ya envió, a quien pidió no recibir más, ni a las cuentas nuestras', async () => {
    const e = await escenario();
    const envio = await e.sinEnviar('Ya Envio Fotos', 40);
    await e.m.DB.prepare("UPDATE kyc SET estado = 'pendiente' WHERE usuario_id = ?")
      .bind(envio.id)
      .run();
    const baja = await e.sinEnviar('Pidio La Baja', 40);
    await e.m.DB.prepare('INSERT INTO rezagados_bajas (usuario_id) VALUES (?)').bind(baja.id).run();
    const nuestra = await e.sinEnviar('Soporte Divoox', 40);
    const prueba = await e.sinEnviar('Cuenta De Prueba', 40);
    await e.m.DB.prepare('UPDATE usuarios SET es_prueba = 1 WHERE id = ?').bind(prueba.id).run();
    expect(await recordarSinEnviar(e.env, e.m.DB)).toBe(0);
    for (const x of [envio, baja, nuestra, prueba])
      expect(await e.recordatorios(x.id)).toHaveLength(0);
  });

  it('respeta el tope diario compartido y el interruptor', async () => {
    const e = await escenario();
    const a = await e.sinEnviar('Primera Persona', 30);
    const b = await e.sinEnviar('Segunda Persona', 31);
    await guardarConfigRobot(e.m.DB, e.admin.id, { recordatorios: false });
    expect(await recordarSinEnviar(e.env, e.m.DB)).toBe(0);
    await guardarConfigRobot(e.m.DB, e.admin.id, { recordatorios: true });
    await e.ajustes({ topeDiario: 1 });
    expect(await recordarSinEnviar(e.env, e.m.DB)).toBe(1);
    expect(await recordarSinEnviar(e.env, e.m.DB)).toBe(0);
    const total = (await e.recordatorios(a.id)).length + (await e.recordatorios(b.id)).length;
    expect(total).toBe(1);
  });
});
