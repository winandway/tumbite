import { describe, expect, it } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { abrirCaracas } from './pruebas/motoVe';
import { mundo } from './pruebas/ayuda';
import { VERSION_AVISO_IA } from './avisoIaVersion';
import type { Env } from './env';
import { ROBOT_ID, correrRobotIdentidad } from './robotIdentidad';

/**
 * C-ROBOT-IDENTIDAD (30 nov 2026, roadmap 0.5): el robot aprueba la identidad SOLO cuando todo está en
 * verde, con lo ya guardado (sin IA), con interruptor y tope por hora; nunca a alguien marcado o
 * bloqueado; avisa y queda «Aprobada por el robot».
 */
async function escenario() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  const cliente = await m.cuenta('cliente', 'Pasajero de ejemplo');
  expect((await abrirCaracas({ m, admin, cliente })).estado).toBe(201);
  const equipo = (metodo: string, ruta: string, cuerpo?: unknown) =>
    m.llamar(metodo, ruta, cuerpo, admin.token);
  /** Un conductor con su identidad enviada; `cara` y `color` dicen cómo salieron sus comprobaciones. */
  const conductor = async (
    nombre: string,
    o: {
      cara?: string;
      color?: 'verde' | 'amarillo';
      permiso?: 'actual' | 'viejo' | 'ninguno';
    } = {},
  ) => {
    const r = await m.cuenta('repartidor', nombre);
    // C-AVISO-IA-ROBOT: el permiso de la IA, dado con el aviso de hoy (o con el viejo, o ninguno).
    if ((o.permiso ?? 'actual') !== 'ninguno')
      await m.DB.prepare(
        'INSERT INTO verificacion_permiso_ia (conductor_id, acepto, texto_version) VALUES (?, 1, ?)',
      )
        .bind(
          r.id,
          `${o.permiso === 'viejo' ? 'aviso-2026-11-21' : VERSION_AVISO_IA}/android/aviso`,
        )
        .run();
    expect(
      (await m.llamar('PUT', '/datos/conductor/ciudad', { zonaId: CCS.id }, r.token)).estado,
    ).toBe(200);
    await m.DB.prepare("UPDATE usuarios SET fecha_nacimiento = '1990-01-01' WHERE id = ?")
      .bind(r.id)
      .run();
    await m.DB.prepare(
      `INSERT INTO kyc (usuario_id, estado, doc_frente, selfie, enviado_en)
       VALUES (?, 'pendiente', ?, ?, datetime('now', '-1 hour'))
       ON CONFLICT(usuario_id) DO UPDATE SET estado = 'pendiente', doc_frente = excluded.doc_frente,
         selfie = excluded.selfie, enviado_en = excluded.enviado_en`,
    )
      .bind(r.id, `kyc/${r.id}/doc`, `kyc/${r.id}/cara`)
      .run();
    for (const [paso, clave] of [
      ['doc_frente', `kyc/${r.id}/doc`],
      ['cara', `kyc/${r.id}/cara`],
    ] as const)
      await m.DB.prepare(
        `INSERT INTO verificacion_fotos (id, conductor_id, paso, clave, pais, ia_color) VALUES (?, ?, ?, ?, 'VE', ?)`,
      )
        .bind(crypto.randomUUID(), r.id, paso, clave, o.color ?? 'verde')
        .run();
    await m.DB.prepare(
      "INSERT INTO verificacion_caras (conductor_id, resultado, confianza, color) VALUES (?, ?, 95, 'verde')",
    )
      .bind(r.id, o.cara ?? 'misma')
      .run();
    return r;
  };
  const kyc = async (id: string) =>
    m.DB.prepare('SELECT estado, revisado_por FROM kyc WHERE usuario_id = ?')
      .bind(id)
      .first<{ estado: string; revisado_por: string | null }>();
  const encender = (topeHora = 20) =>
    equipo('PUT', '/datos/admin/robot-identidad', { activo: true, topeHora, muestraDia: 5 });
  return { m, admin, equipo, conductor, kyc, encender };
}

describe('C-ROBOT-IDENTIDAD', () => {
  it('apagado (como nace) no aprueba nada', async () => {
    const e = await escenario();
    const a = await e.conductor('Conductor Verde');
    const r = await correrRobotIdentidad({ DB: e.m.DB, ...e.m.extra } as unknown as Env, e.m.DB);
    expect(r.aprobadas).toEqual([]);
    expect((await e.kyc(a.id))?.estado).toBe('pendiente');
  });

  it('encendido aprueba lo que está en verde, con su nombre, avisa y se marca en el panel', async () => {
    const e = await escenario();
    const a = await e.conductor('Conductor Verde');
    const r = await e.encender();
    expect(r.estado).toBe(200);
    expect(r.datos.aprobadas).toBe(1);
    expect(await e.kyc(a.id)).toMatchObject({ estado: 'aprobado', revisado_por: ROBOT_ID });
    const aviso = await e.m.DB.prepare(
      "SELECT 1 AS si FROM avisos_enviados WHERE usuario_id = ? AND titulo_es = 'Tu identidad quedó verificada'",
    )
      .bind(a.id)
      .first<{ si: number }>();
    expect(aviso?.si).toBe(1);
    // C-KYC-UN-SOLO-LUGAR: identidad aprobada y sin vehículo: «No pueden trabajar todavía».
    const lista = await e.equipo('GET', '/datos/admin/kyc?estado=no_pueden&cuentas=todas');
    const fila = lista.datos.solicitudes.find((x: { id: string }) => x.id === a.id);
    expect(fila?.porRobot).toBe(true);
    const muestra = await e.equipo('GET', '/datos/admin/robot-identidad');
    expect(muestra.datos.aprobadas24h).toBe(1);
    expect(muestra.datos.muestra.map((x: { id: string }) => x.id)).toEqual([a.id]);
  });

  it('nunca aprueba lo que no está todo en verde', async () => {
    const e = await escenario();
    const dudosa = await e.conductor('Cara Dudosa', { cara: 'dudoso' });
    const ambar = await e.conductor('Foto Ambar', { color: 'amarillo' });
    expect((await e.encender()).datos.aprobadas).toBe(0);
    expect((await e.kyc(dudosa.id))?.estado).toBe('pendiente');
    expect((await e.kyc(ambar.id))?.estado).toBe('pendiente');
  });

  it('C-AVISO-IA-ROBOT: no aprueba a quien dio el permiso con el aviso viejo o no lo dio', async () => {
    const e = await escenario();
    const viejo = await e.conductor('Permiso Viejo', { permiso: 'viejo' });
    const sin = await e.conductor('Sin Permiso', { permiso: 'ninguno' });
    expect((await e.encender()).datos.aprobadas).toBe(0);
    expect((await e.kyc(viejo.id))?.estado).toBe('pendiente');
    expect((await e.kyc(sin.id))?.estado).toBe('pendiente');
  });

  it('nunca aprueba a alguien marcado o bloqueado', async () => {
    const e = await escenario();
    const bloqueado = await e.conductor('Correo Bloqueado');
    const correo = await e.m.DB.prepare('SELECT correo FROM usuarios WHERE id = ?')
      .bind(bloqueado.id)
      .first<{ correo: string }>();
    await e.m.DB.prepare(
      "INSERT INTO bloqueos_identidad (tipo, valor, motivo, creado_por) VALUES ('correo', ?, 'fraude', ?)",
    )
      .bind(correo?.correo, e.admin.id)
      .run();
    const apagado = await e.conductor('Cuenta Apagada');
    await e.m.DB.prepare('UPDATE usuarios SET activo = 0 WHERE id = ?').bind(apagado.id).run();
    expect((await e.encender()).datos.aprobadas).toBe(0);
    expect((await e.kyc(bloqueado.id))?.estado).toBe('pendiente');
    expect((await e.kyc(apagado.id))?.estado).toBe('pendiente');
  });

  it('respeta el tope por hora, y la siguiente vuelta sigue donde quedó', async () => {
    const e = await escenario();
    const a = await e.conductor('Conductor Uno');
    const b = await e.conductor('Conductor Dos');
    expect((await e.encender(1)).datos.aprobadas).toBe(1);
    const r = await correrRobotIdentidad({ DB: e.m.DB, ...e.m.extra } as unknown as Env, e.m.DB);
    expect(r.tope).toBe(true);
    const estados = [(await e.kyc(a.id))?.estado, (await e.kyc(b.id))?.estado].sort();
    expect(estados).toEqual(['aprobado', 'pendiente']);
  });

  it('al instante: solo mira a la persona que acaba de enviar', async () => {
    const e = await escenario();
    const a = await e.conductor('Conductor Uno');
    const b = await e.conductor('Conductor Dos');
    await e.equipo('PUT', '/datos/admin/robot-identidad', {
      activo: false,
      topeHora: 20,
      muestraDia: 5,
    });
    await e.m.DB.prepare(
      `UPDATE config SET valor = '{"activo":true,"topeHora":20,"muestraDia":5}' WHERE clave = 'robot_identidad'`,
    ).run();
    const r = await correrRobotIdentidad({ DB: e.m.DB, ...e.m.extra } as unknown as Env, e.m.DB, {
      soloId: b.id,
    });
    expect(r.aprobadas).toEqual([b.id]);
    expect((await e.kyc(a.id))?.estado).toBe('pendiente');
  });

  it('solo el equipo cambia el interruptor', async () => {
    const e = await escenario();
    const a = await e.conductor('Conductor Uno');
    const r = await e.m.llamar(
      'PUT',
      '/datos/admin/robot-identidad',
      { activo: true, topeHora: 5, muestraDia: 5 },
      a.token,
    );
    expect(r.estado).toBe(403);
  });
});
