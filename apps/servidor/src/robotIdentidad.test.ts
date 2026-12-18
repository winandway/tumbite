import { describe, expect, it } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { abrirCaracas } from './pruebas/motoVe';
import { mundo } from './pruebas/ayuda';
import { VERSION_AVISO_IA } from './avisoIaVersion';
import type { Env } from './env';
import {
  CONDUCTORES_POR_VUELTA,
  ROBOT_ID,
  correrRobotIdentidad,
  escogerParaVuelta,
} from './robotIdentidad';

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
      permiso?: 'actual' | 'viejo' | 'ninguno' | 'persona';
    } = {},
  ) => {
    const r = await m.cuenta('repartidor', nombre);
    // C-AVISO-IA-ROBOT: el permiso de la IA, dado con el aviso de hoy (o con el viejo, o ninguno).
    if ((o.permiso ?? 'actual') !== 'ninguno')
      await m.DB.prepare(
        'INSERT INTO verificacion_permiso_ia (conductor_id, acepto, texto_version) VALUES (?, ?, ?)',
      )
        .bind(
          r.id,
          o.permiso === 'persona' ? 0 : 1,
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
      // C-KYC-AUTO: la lectura completa, como la deja la IA (confianza alta y el número leído; cada
      // conductor con su propia cédula).
      await m.DB.prepare(
        `INSERT INTO verificacion_fotos (id, conductor_id, paso, clave, pais, ia_color, ia_clase, ia_confianza, ia_json)
         VALUES (?, ?, ?, ?, 'VE', ?, ?, 95, ?)`,
      )
        .bind(
          crypto.randomUUID(),
          r.id,
          paso,
          clave,
          o.color ?? 'verde',
          paso === 'cara' ? 'cara' : 'identidad_frente',
          JSON.stringify({
            clase: paso === 'cara' ? 'cara' : 'identidad_frente',
            legible: true,
            vencido: 'no',
            numero:
              paso === 'cara' ? '' : `V-${r.id.replace(/\D/g, '').slice(0, 8).padEnd(8, '7')}`,
            confianza: 95,
          }),
        )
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

  // C-LECTURA-SIN-CASILLA (12 dic 2026, decisión de Richard): la casilla del aviso ya no frena.
  it('aprueba igual a quien marcó la casilla con un aviso anterior o nunca la marcó', async () => {
    const e = await escenario();
    const viejo = await e.conductor('Permiso Viejo', { permiso: 'viejo' });
    const sin = await e.conductor('Sin Permiso', { permiso: 'ninguno' });
    expect((await e.encender()).datos.aprobadas).toBe(2);
    expect((await e.kyc(viejo.id))?.estado).toBe('aprobado');
    expect((await e.kyc(sin.id))?.estado).toBe('aprobado');
  });

  it('a quien eligió revisión solo por una persona no lo aprueba sola', async () => {
    const e = await escenario();
    const persona = await e.conductor('Prefiere Persona', { permiso: 'persona' });
    expect((await e.encender()).datos.aprobadas).toBe(0);
    expect((await e.kyc(persona.id))?.estado).toBe('pendiente');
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

  // C-TOPE-ROBOT-POR-CONDUCTOR (16 dic 2026, caso de Isaías Villanueva): las fotos del vehículo y los
  // papeles de quien YA está verificado no gastan el tope de identidades.
  it('el tope cuenta identidades de conductores distintos, no cada papel aprobado', async () => {
    const e = await escenario();
    const nuevo = await e.conductor('Identidad Nueva');
    await e.equipo('PUT', '/datos/admin/robot-identidad', {
      activo: false,
      topeHora: 1,
      muestraDia: 5,
    });
    // En la última hora el robot aprobó dos papeles de otra persona ya verificada.
    for (const detalle of ['foto_frente,foto_placa', 'licencia'])
      await e.m.DB.prepare(
        "INSERT INTO kyc_auto_decisiones (id, conductor_id, que, clave, detalle) VALUES (?, 'ya-verificado', 'aprobo', '', ?)",
      )
        .bind(crypto.randomUUID(), detalle)
        .run();
    await e.m.DB.prepare(
      `UPDATE config SET valor = '{"activo":true,"topeHora":1,"muestraDia":5}' WHERE clave = 'robot_identidad'`,
    ).run();
    const r = await correrRobotIdentidad({ DB: e.m.DB, ...e.m.extra } as unknown as Env, e.m.DB);
    expect(r.tope).toBe(false);
    expect(r.aprobadas).toEqual([nuevo.id]);
    expect((await e.kyc(nuevo.id))?.estado).toBe('aprobado');
    // Y esa identidad sí gasta el tope de una por hora: la siguiente espera.
    const otra = await e.conductor('Identidad Siguiente');
    const r2 = await correrRobotIdentidad({ DB: e.m.DB, ...e.m.extra } as unknown as Env, e.m.DB);
    expect(r2.tope).toBe(true);
    expect((await e.kyc(otra.id))?.estado).toBe('pendiente');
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

  it('C-CORREGIR-AL-ROBOT: el equipo quita una aprobación del robot y el robot no la repone', async () => {
    const e = await escenario();
    const a = await e.conductor('Conductor Verde');
    await e.encender();
    const ficha = await e.equipo('GET', `/datos/admin/kyc/${a.id}`);
    expect(ficha.datos.kyc.porRobot).toBe(true);
    const sinMotivo = await e.equipo('POST', `/datos/admin/kyc/${a.id}/corregir`, { motivo: '' });
    expect(sinMotivo.estado).toBe(400);
    const r = await e.equipo('POST', `/datos/admin/kyc/${a.id}/corregir`, {
      motivo: 'La cara no es la del documento.',
    });
    expect(r.estado).toBe(200);
    expect(await e.kyc(a.id)).toMatchObject({ estado: 'rechazado', revisado_por: e.admin.id });
    const requisito = await e.m.DB.prepare(
      "SELECT estado FROM cumplimientos WHERE conductor_id = ? AND requisito = 'identidad'",
    )
      .bind(a.id)
      .first<{ estado: string }>();
    expect(requisito?.estado).toBe('rechazado');
    // Queda como fallo de la revisión automática en el tablero de acierto.
    const foto = await e.m.DB.prepare(
      "SELECT decision FROM verificacion_fotos WHERE conductor_id = ? AND paso = 'cara'",
    )
      .bind(a.id)
      .first<{ decision: string }>();
    expect(foto?.decision).toBe('rechazado');
    // Aunque vuelva a enviar y todo salga en verde, a esta persona la mira alguien del equipo.
    await e.m.DB.prepare("UPDATE kyc SET estado = 'pendiente' WHERE usuario_id = ?")
      .bind(a.id)
      .run();
    const otra = await correrRobotIdentidad({ DB: e.m.DB, ...e.m.extra } as unknown as Env, e.m.DB);
    expect(otra.aprobadas).toEqual([]);
  });

  it('C-CORREGIR-AL-ROBOT: lo que aprobó una persona no se corrige por aquí', async () => {
    const e = await escenario();
    const a = await e.conductor('Conductor de siempre');
    const ok = await e.equipo('PATCH', `/datos/admin/kyc/${a.id}`, { estado: 'aprobado' });
    expect(ok.estado).toBe(200);
    const r = await e.equipo('POST', `/datos/admin/kyc/${a.id}/corregir`, { motivo: 'Prueba.' });
    expect(r.estado).toBe(409);
    expect((await e.kyc(a.id))?.estado).toBe('aprobado');
  });

  it('C-REVISION-AUTOMATICA-A-LA-VISTA: el filtro junta lo que aprobó sola y lo que marcó', async () => {
    const e = await escenario();
    const verde = await e.conductor('Conductor Verde');
    const duda = await e.conductor('Conductor Con Duda', { color: 'amarillo' });
    const otraCara = await e.conductor('Conductor Otra Cara', { cara: 'distinta' });
    await e.encender();
    const ids = async (q: string) =>
      (await e.equipo('GET', `/datos/admin/kyc?cuentas=todas&${q}`)).datos.solicitudes
        .map((x: { id: string }) => x.id)
        .sort();
    expect(await ids('estado=no_pueden&revision=aprobo')).toEqual([verde.id]);
    // C-DOS-BANDEJAS: quien espera su identidad (con dudas) está en «Cuentas nuevas».
    expect(await ids('estado=cuentas_nuevas&revision=aprobo')).toEqual([]);
    expect(await ids('estado=cuentas_nuevas&revision=dudas')).toEqual(
      [duda.id, otraCara.id].sort(),
    );
    expect(await ids('estado=sin_enviar&revision=aprobo')).toEqual([]);
    const totales = (await e.equipo('GET', '/datos/admin/kyc?cuentas=todas&revision=aprobo')).datos
      .totales;
    expect(totales.no_pueden).toBe(1);
    expect(totales.cuentas_nuevas).toBe(0);
    expect(totales.por_revisar).toBe(0);
  });
});

/**
 * C-ROBOT-SIN-OLVIDADOS (17 dic 2026, Richard: «el robot no hace nada, tengo que aceptar a mano licencias y
 * documentos»): el robot SÍ aprobaba licencias, seguros y fotos del vehículo (en un día: 60 identidades, 49
 * licencias, 23 seguros), pero cada hora solo miraba a las 30 personas más nuevas. Con 42 en las dos
 * bandejas, las 12 más viejas nunca entraban: un seguro en verde y vigente llevaba cinco días esperando. Ahora
 * la mitad de la vuelta es lo más nuevo y la otra mitad rota por el resto.
 */
describe('C-ROBOT-SIN-OLVIDADOS: nadie queda sin que el robot lo mire', () => {
  const gente = (n: number) =>
    Array.from({ length: n }, (_, i) => `p${String(i + 1).padStart(2, '0')}`);

  it('con más gente que el cupo, lo más nuevo siempre entra y en pocas vueltas pasan TODOS', () => {
    const filas = gente(42);
    const vistos = new Set<string>();
    for (let vuelta = 0; vuelta < 4; vuelta++) {
      const v = escogerParaVuelta(filas, CONDUCTORES_POR_VUELTA, vuelta);
      expect(v).toHaveLength(CONDUCTORES_POR_VUELTA);
      expect(new Set(v).size).toBe(v.length);
      // Lo que acaba de llegar (las 15 más nuevas) se mira en TODAS las vueltas.
      expect(v.slice(0, 15)).toEqual(filas.slice(0, 15));
      for (const p of v) vistos.add(p);
    }
    expect([...vistos].sort()).toEqual(filas);
  });

  it('la más vieja de 42 se alcanza en la segunda vuelta (antes, nunca)', () => {
    const filas = gente(42);
    const alcanzada = [0, 1, 2].some((v) =>
      escogerParaVuelta(filas, CONDUCTORES_POR_VUELTA, v).includes('p42'),
    );
    expect(alcanzada).toBe(true);
    // El corte viejo (los primeros 30) jamás la incluía.
    expect(filas.slice(0, CONDUCTORES_POR_VUELTA)).not.toContain('p42');
  });

  it('con gente de sobra o justo el cupo, mira a todos tal cual; sin nadie, no falla', () => {
    expect(escogerParaVuelta(gente(10), CONDUCTORES_POR_VUELTA, 5)).toEqual(gente(10));
    expect(escogerParaVuelta(gente(30), CONDUCTORES_POR_VUELTA, 9)).toEqual(gente(30));
    expect(escogerParaVuelta([], CONDUCTORES_POR_VUELTA, 3)).toEqual([]);
    // Una vuelta rara (negativa o con decimales) no rompe nada.
    expect(escogerParaVuelta(gente(40), 30, -3)).toHaveLength(30);
    expect(escogerParaVuelta(gente(40), 30, 2.7)).toHaveLength(30);
  });
});
