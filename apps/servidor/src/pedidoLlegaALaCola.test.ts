import { describe, expect, it } from 'vitest';
import { subirA } from './pruebas/motoVe';
import { escenarioPedido } from './pruebas/pedidoSeSube';
import { ROBOT_ID, asegurarCuentaRobot } from './robotIdentidad';
import { enviarIdentidadesPedidas } from './rutas/verificacionConductor';

/**
 * C-PEDIDO-SE-SUBE (27 dic 2026) — todos los países. La otra mitad: la foto que se pidió de nuevo LLEGA y
 * el equipo la ve. Con lo de antes aprobado nadie se enteraba: el pedido se cerraba, la persona no salía
 * en ninguna cola y la ficha no tenía botones. Y la identidad rechazada se quedaba sin enviar.
 */
const PASO = { cedula: 'doc_frente', cara: 'cara', licencia: 'licencia_frente', seguro: 'seguro' };
type Clave = keyof typeof PASO;
const CLAVES = Object.keys(PASO) as Clave[];
const DOC = { cedula: 'cedula', cara: 'cara', licencia: 'licencia_moto', seguro: 'vehiculo' };
const QUE = {
  cedula: 'cedula',
  cara: 'cara',
  licencia: 'licencia_moto',
  seguro: 'doc_vehiculo:seguro',
};
type Doc = {
  clave: string;
  estado: string;
  llego?: { en: string; fotos: { url: string }[] };
};

async function escenario(kyc: 'aprobado' | 'rechazado', pais: 'US' | 'VE') {
  const s = await escenarioPedido('moto');
  const id = s.cond.id;
  if (pais === 'VE') {
    await s.q(
      "INSERT OR IGNORE INTO zonas (id, nombre, pais, lat, lng, radio_km, zona_horaria) VALUES ('VE-PRUEBA', 'Prueba', 'VE', 10.48, -66.9, 20, 'America/Caracas')",
    );
    await s.q("UPDATE repartidores SET zona_id = 'VE-PRUEBA' WHERE usuario_id = ?", id);
  }
  // Ya trabajaba: lo suyo va a «Documentos por revisar».
  await s.q(
    "UPDATE repartidores SET activacion_avisada_en = datetime('now', '-15 days') WHERE usuario_id = ?",
    id,
  );
  await s.q(
    `INSERT INTO kyc (usuario_id, estado, doc_frente, doc_reverso, selfie, enviado_en, revisado_en, consentimiento_en)
     VALUES (?1, ?2, 'kyc/doc', 'kyc/rev', 'kyc/cara', datetime('now', '-20 days'), datetime('now', '-10 days'), '2026-11-20 10:00:00')
     ON CONFLICT(usuario_id) DO UPDATE SET estado = excluded.estado, doc_frente = excluded.doc_frente,
       doc_reverso = excluded.doc_reverso, selfie = excluded.selfie, enviado_en = excluded.enviado_en,
       revisado_en = excluded.revisado_en, consentimiento_en = excluded.consentimiento_en`,
    id,
    kyc,
  );
  await s.q(
    `INSERT INTO conductor_documentos (id, conductor_id, tipo, clave, estado, vence_en, creado_en, revisado_en)
     VALUES (?, ?, 'licencia_moto', 'doc-lic', 'aprobado', '2031-01-01', datetime('now', '-20 days'), datetime('now', '-10 days'))`,
    `lic-${id}`,
    id,
  );
  await s.q(
    "UPDATE vehiculo_documentos SET creado_en = datetime('now', '-20 days'), revisado_en = datetime('now', '-10 days') WHERE vehiculo_id = ?",
    s.cond.vehiculo,
  );
  await s.q('DELETE FROM verificacion_fotos WHERE conductor_id = ?', id);
  for (const paso of [
    'doc_frente',
    'doc_reverso',
    'cara',
    'licencia_frente',
    'licencia_reverso',
    'seguro',
  ])
    await s.q(
      "INSERT INTO verificacion_fotos (id, conductor_id, paso, clave, pais, ia_color, decision, creado_en) VALUES (?, ?, ?, ?, ?, 'verde', 'aprobado', datetime('now', '-20 days'))",
      `f-${paso}-${id}`,
      id,
      paso,
      `verificacion/x/${paso}`,
      pais,
    );
  const subir = async (clave: Clave) => {
    const r = await subirA(
      { m: s.m } as never,
      `/datos/conductor/verificacion/foto/${PASO[clave]}?origen=camara`,
      s.cond.token,
    );
    expect(r.estado).toBe(201);
    // Donde se pide el reverso, la app lo pide a continuación.
    const reverso = { cedula: 'doc_reverso', licencia: 'licencia_reverso' }[clave as 'cedula'];
    if (reverso && pais === 'US')
      expect(
        (
          await subirA(
            { m: s.m } as never,
            `/datos/conductor/verificacion/foto/${reverso}?origen=camara`,
            s.cond.token,
          )
        ).estado,
      ).toBe(201);
  };
  const pestana = async (estado: string) => {
    const r = await s.m.llamar(
      'GET',
      `/datos/admin/kyc?estado=${estado}`,
      undefined,
      s.admin.token,
    );
    expect(r.estado).toBe(200);
    return r.datos as {
      solicitudes: { id: string; subido?: { que: string } | null; porDecidir: string[] }[];
      totales: Record<string, number>;
    };
  };
  const donde = async () => {
    const salen: string[] = [];
    for (const e of [
      'cuentas_nuevas',
      'por_revisar',
      'esperando_conductor',
      'pueden_trabajar',
      'no_pueden',
      'rechazado',
      'sin_enviar',
    ])
      if ((await pestana(e)).solicitudes.some((x) => x.id === id)) salen.push(e);
    return salen;
  };
  const fila = async () => (await pestana('por_revisar')).solicitudes.find((x) => x.id === id);
  const ficha = async (clave: Clave) => {
    const r = await s.m.llamar(
      'GET',
      `/datos/admin/conductores/${id}/kyc`,
      undefined,
      s.admin.token,
    );
    return (r.datos.documentos as Doc[]).find((d) => d.clave === clave);
  };
  const aprobar = (clave: Clave) =>
    s.m.llamar(
      'POST',
      `/datos/admin/conductores/${id}/kyc/pedido/aprobar`,
      { clave },
      s.admin.token,
    );
  const valor = async (sql: string) =>
    Object.values((await s.m.DB.prepare(sql).bind(id).first<Record<string, unknown>>()) ?? {})[0];
  return { ...s, id, subir, pestana, donde, fila, ficha, aprobar, valor };
}

describe('C-PEDIDO-SE-SUBE: la foto pedida llega a la cola del equipo', () => {
  for (const pais of ['US', 'VE'] as const) {
    for (const clave of CLAVES) {
      it(`${pais}: ${clave} aprobada y pedida: entra en «Documentos por revisar» y se aprueba sin quitar nada`, async () => {
        const s = await escenario('aprobado', pais);
        expect(await s.donde()).not.toContain('por_revisar');
        expect((await s.pedir(clave)).estado).toBe(200);
        expect(await s.donde(), 'pedida y sin llegar no espera al equipo').not.toContain(
          'por_revisar',
        );
        await s.subir(clave);
        expect(await s.abiertos()).toBe(0);
        expect(await s.donde(), 'en una sola pestaña').toEqual(['por_revisar']);
        expect((await s.pestana('por_revisar')).totales.por_revisar).toBe(1);
        const f = await s.fila();
        expect(f?.subido?.que).toBe(QUE[clave]);
        expect(f?.porDecidir.length).toBe(1);
        // El timbre abre esa tarjeta.
        const marca = await s.m.llamar('GET', '/datos/admin/kyc/marca', undefined, s.admin.token);
        expect(marca.datos.ultimo).toMatchObject({ id: s.id, doc: DOC[clave] });
        expect(marca.datos.eventos.documento).toBe(marca.datos.ultimo.en);
        // La ficha enseña la foto NUEVA y conserva lo aprobado.
        const d = await s.ficha(clave);
        const nueva = await s.valor(
          `SELECT id FROM verificacion_fotos WHERE conductor_id = ? AND paso = '${PASO[clave]}' AND estado = 'vigente'`,
        );
        expect(d?.estado).toBe('aprobado');
        expect(d?.llego?.fotos[0]?.url).toContain(String(nueva));
        // «Aprobar»: sale de la cola, queda quién la miró y lo aprobado sigue aprobado.
        expect((await s.aprobar(clave)).estado).toBe(200);
        expect(await s.donde()).not.toContain('por_revisar');
        expect((await s.ficha(clave))?.llego).toBeUndefined();
        expect((await s.ficha(clave))?.estado).toBe('aprobado');
        expect(await s.valor('SELECT estado FROM kyc WHERE usuario_id = ?')).toBe('aprobado');
        expect(
          await s.valor(
            `SELECT decidido_por FROM verificacion_fotos WHERE conductor_id = ? AND paso = '${PASO[clave]}' AND estado = 'vigente'`,
          ),
        ).toBe(s.admin.id);
        // Ya no hay nada que aprobar.
        expect((await s.aprobar(clave)).estado).toBe(409);
      });

      it(`${pais}: ${clave} aprobada, llega mal y se pide otra vez: vuelve al conductor y, al llegar, a la cola`, async () => {
        const s = await escenario('aprobado', pais);
        await s.pedir(clave);
        await s.subir(clave);
        expect((await s.pedir(clave)).estado).toBe(200);
        expect(await s.donde()).not.toContain('por_revisar');
        expect(await s.abiertos()).toBe(1);
        await s.subir(clave);
        expect(await s.donde()).toEqual(['por_revisar']);
        // Pedida otra vez y dada por buena con la que ya estaba: no vuelve a la cola.
        await s.pedir(clave);
        expect((await s.aprobar(clave)).estado).toBe(200);
        expect(await s.donde()).not.toContain('por_revisar');
      });
    }

    for (const claves of [['cedula'], ['cara'], ['cedula', 'cara']] as Clave[][])
      it(`${pais}: identidad rechazada y ${claves.join(' y ')} pedida: se envía sola al llegar`, async () => {
        const s = await escenario('rechazado', pais);
        for (const c of claves) await s.pedir(c);
        for (const c of claves) {
          expect(await s.valor('SELECT estado FROM kyc WHERE usuario_id = ?')).toBe('rechazado');
          await s.subir(c);
        }
        expect(await s.valor('SELECT estado FROM kyc WHERE usuario_id = ?')).toBe('pendiente');
        expect(await s.donde()).toEqual(['por_revisar']);
        expect((await s.fila())?.subido?.que).toBe('identidad');
      });

    for (const clave of ['licencia', 'seguro'] as const)
      it(`${pais}: identidad rechazada y ${clave} aprobada pedida: también entra en la cola`, async () => {
        const s = await escenario('rechazado', pais);
        await s.pedir(clave);
        await s.subir(clave);
        expect(await s.donde()).toEqual(['por_revisar']);
        expect((await s.aprobar(clave)).estado).toBe(200);
        expect(await s.donde()).toEqual(['rechazado']);
      });
  }

  it('rechazada sin pedirle nada: con una sola foto nueva NO se envía (puede faltar la mala)', async () => {
    const s = await escenario('rechazado', 'VE');
    await s.subir('cedula');
    expect(await s.valor('SELECT estado FROM kyc WHERE usuario_id = ?')).toBe('rechazado');
  });

  it('cédula y cara pedidas: con una sola no se envía ni la recoge el reloj', async () => {
    const s = await escenario('rechazado', 'VE');
    await s.pedir('cedula');
    await s.pedir('cara');
    await s.subir('cedula');
    expect(await enviarIdentidadesPedidas(s.env, s.m.DB)).toBe(0);
    expect(await s.valor('SELECT estado FROM kyc WHERE usuario_id = ?')).toBe('rechazado');
  });

  it('las que ya habían llegado antes de este arreglo: el reloj envía la identidad, una vez', async () => {
    const s = await escenario('rechazado', 'VE');
    await s.pedir('cedula');
    await s.subir('cedula');
    await s.q(
      "UPDATE kyc SET estado = 'rechazado', enviado_en = datetime('now', '-20 days') WHERE usuario_id = ?",
      s.id,
    );
    expect(await enviarIdentidadesPedidas(s.env, s.m.DB)).toBe(1);
    expect(await s.valor('SELECT estado FROM kyc WHERE usuario_id = ?')).toBe('pendiente');
    expect(await enviarIdentidadesPedidas(s.env, s.m.DB)).toBe(0);
  });

  it('pedida desde el expediente (una sola foto, sin pausa): también llega a la cola', async () => {
    const s = await escenario('aprobado', 'VE');
    const r = await s.m.llamar(
      'POST',
      `/datos/admin/verificacion/${s.id}/pedir-foto`,
      { paso: 'cara', motivo: 'Sale muy oscura' },
      s.admin.token,
    );
    expect(r.estado).toBe(200);
    // C-REPETIR-CON-PEDIDO: con su pedido abierto (que no pausa), y se cierra al llegar la foto.
    expect(await s.abiertos()).toBe(1);
    expect(await s.pausas()).toBe(0);
    await s.subir('cara');
    expect(await s.abiertos()).toBe(0);
    expect(await s.donde()).toEqual(['por_revisar']);
  });

  it('pedida desde el expediente ANTES de este arreglo: el reloj la anota una vez y sale en la cola', async () => {
    const s = await escenario('aprobado', 'VE');
    await s.m.llamar(
      'POST',
      `/datos/admin/verificacion/${s.id}/pedir-foto`,
      { paso: 'cara', motivo: 'Sale muy oscura' },
      s.admin.token,
    );
    await s.subir('cara');
    await s.q('DELETE FROM pedidos_reemplazo WHERE conductor_id = ?', s.id);
    expect(await s.donde()).not.toContain('por_revisar');
    await enviarIdentidadesPedidas(s.env, s.m.DB);
    expect(await s.donde()).toEqual(['por_revisar']);
    expect(await s.abiertos()).toBe(0);
    expect(await s.pausas()).toBe(0);
    await enviarIdentidadesPedidas(s.env, s.m.DB);
    expect(await s.valor('SELECT COUNT(*) FROM pedidos_reemplazo WHERE conductor_id = ?')).toBe(1);
  });

  /** Una sola foto de un paso, sin el resto. */
  const una = async (s: Awaited<ReturnType<typeof escenario>>, paso: string) =>
    expect(
      (
        await subirA(
          { m: s.m } as never,
          `/datos/conductor/verificacion/foto/${paso}?origen=camara`,
          s.cond.token,
        )
      ).estado,
    ).toBe(201);
  /** Todo lo que pasó hasta ahora fue hace `dias`. */
  const envejecer = async (s: Awaited<ReturnType<typeof escenario>>, dias: number) => {
    for (const [tabla, campos] of [
      ['pedidos_reemplazo', ['creado_en', 'vence_en', 'resuelto_en']],
      ['verificacion_fotos', ['creado_en', 'decidido_en']],
      ['conductor_documentos', ['creado_en', 'revisado_en']],
      ['vehiculo_documentos', ['creado_en', 'revisado_en']],
    ] as const)
      await s.q(
        `UPDATE ${tabla} SET ${campos.map((x) => `${x} = datetime(${x}, '-${dias} days')`).join(', ')}`,
      );
  };

  it('licencia con reverso: si solo llegó el reverso le toca al conductor, y aprobar no cambia el papel', async () => {
    const s = await escenario('aprobado', 'US');
    await s.pedir('licencia');
    await una(s, 'licencia_reverso');
    expect(await s.donde()).not.toContain('por_revisar');
    await s.aprobar('licencia');
    expect(
      await s.valor(
        "SELECT clave FROM conductor_documentos WHERE conductor_id = ? AND estado = 'aprobado'",
      ),
    ).toBe('doc-lic');
    await una(s, 'licencia_frente');
    expect(await s.donde()).toEqual(['por_revisar']);
  });

  it('licencia de moto aprobada y ahora usa carro: la foto del carro no queda como licencia de moto', async () => {
    const s = await escenario('aprobado', 'VE');
    await s.q("UPDATE vehiculos SET tipo = 'carro' WHERE id = ?", s.cond.vehiculo);
    await s.pedir('licencia');
    await una(s, 'licencia_frente');
    expect(await s.donde()).toEqual(['por_revisar']);
    expect((await s.ficha('licencia'))?.llego).toBeUndefined();
    expect((await s.ficha('licencia'))?.estado).toBe('revision');
    expect((await s.aprobar('licencia')).estado).toBe(409);
    expect(
      await s.valor(
        "SELECT clave FROM conductor_documentos WHERE conductor_id = ? AND tipo = 'licencia_moto' AND estado = 'aprobado'",
      ),
    ).toBe('doc-lic');
  });

  it('seguro con dos vehículos: el aprobado del otro no responde por el que usa hoy', async () => {
    const s = await escenario('aprobado', 'VE');
    await s.q(
      `INSERT INTO vehiculos (id, conductor_id, tipo, placa, estado, creado_en) VALUES ('segundo', ?, 'carro', 'ZZ999ZZ', 'aprobado', datetime('now', '-1 days'))`,
      s.id,
    );
    await s.q("UPDATE repartidores SET vehiculo_activo_id = 'segundo' WHERE usuario_id = ?", s.id);
    await s.pedir('seguro');
    await una(s, 'seguro');
    expect((await s.aprobar('seguro')).estado).toBe(409);
    expect(
      await s.valor(
        "SELECT COUNT(*) FROM vehiculo_documentos d JOIN vehiculos v ON v.id = d.vehiculo_id WHERE v.conductor_id = ? AND v.id != 'segundo' AND d.tipo = 'seguro' AND d.estado = 'aprobado'",
      ),
    ).toBe(1);
  });

  for (const clave of ['licencia', 'seguro'] as const)
    it(`${clave}: la manda con la moto, cambia al carro y se aprueba: no reemplaza el papel de ninguno`, async () => {
      const s = await escenario('aprobado', 'VE');
      await s.q(
        "INSERT INTO vehiculos (id, conductor_id, tipo, placa, estado, creado_en) VALUES ('segundo', ?, 'carro', 'ZZ999ZZ', 'aprobado', datetime('now', '-30 days'))",
        s.id,
      );
      await s.q(
        "INSERT INTO vehiculo_documentos (id, vehiculo_id, tipo, clave, vence_en, estado, creado_en, revisado_en) VALUES ('seg-carro', 'segundo', 'seguro', 'seguro-carro', '2031-01-01', 'aprobado', datetime('now', '-20 days'), datetime('now', '-10 days'))",
      );
      await s.q(
        "INSERT INTO conductor_documentos (id, conductor_id, tipo, clave, estado, vence_en, creado_en, revisado_en) VALUES ('lic-carro', ?, 'licencia_conducir', 'licencia-carro', 'aprobado', '2031-01-01', datetime('now', '-20 days'), datetime('now', '-10 days'))",
        s.id,
      );
      const papeles = async () =>
        (
          await s.m.DB.prepare(
            "SELECT clave FROM conductor_documentos WHERE estado = 'aprobado' UNION ALL SELECT clave FROM vehiculo_documentos WHERE tipo = 'seguro' AND estado = 'aprobado' ORDER BY 1",
          ).all()
        ).results;
      const antes = await papeles();
      const activo = (v: string) =>
        s.q('UPDATE repartidores SET vehiculo_activo_id = ? WHERE usuario_id = ?', v, s.id);
      await activo(s.cond.vehiculo);
      await s.pedir(clave);
      await una(s, PASO[clave]);
      await activo('segundo');
      expect(await s.donde()).toEqual(['por_revisar']);
      expect((await s.aprobar(clave)).estado).toBe(200);
      expect(await papeles()).toEqual(antes);
      expect(await s.donde()).not.toContain('por_revisar');
    });

  for (const clave of ['licencia', 'seguro'] as const)
    it(`${clave}: la del carro, todavía sin aprobar, no reemplaza la de la moto si vuelve a la moto`, async () => {
      for (const carro of ['aprobado', 'retirado']) {
        const s = await escenario('aprobado', 'VE');
        await s.q(
          "INSERT INTO vehiculos (id, conductor_id, tipo, placa, estado, creado_en) VALUES ('segundo', ?, 'carro', 'ZZ999ZZ', 'aprobado', datetime('now', '-30 days'))",
          s.id,
        );
        const papel = () =>
          clave === 'licencia'
            ? s.valor(
                "SELECT clave FROM conductor_documentos WHERE conductor_id = ? AND tipo = 'licencia_moto' AND estado = 'aprobado'",
              )
            : s.valor(
                "SELECT d.clave FROM vehiculo_documentos d JOIN vehiculos v ON v.id = d.vehiculo_id WHERE v.conductor_id = ? AND v.id != 'segundo' AND d.tipo = 'seguro' AND d.estado = 'aprobado'",
              );
        const antes = await papel();
        expect(antes).toBeTruthy();
        const activo = (v: string) =>
          s.q('UPDATE repartidores SET vehiculo_activo_id = ? WHERE usuario_id = ?', v, s.id);
        await activo('segundo');
        await s.pedir(clave);
        await una(s, PASO[clave]);
        await activo(s.cond.vehiculo);
        await s.q("UPDATE vehiculos SET estado = ? WHERE id = 'segundo'", carro);
        expect((await s.aprobar(clave)).estado).toBe(200);
        expect(await papel(), carro).toBe(antes);
      }
    });

  for (const clave of CLAVES)
    it(`${clave}: ya atendida, otra foto que manda después por su cuenta no entra`, async () => {
      for (const como of ['llegó y se aprobó', 'se dio por buena la de antes'] as const) {
        const s = await escenario('aprobado', 'VE');
        await s.pedir(clave);
        if (como === 'llegó y se aprobó') await s.subir(clave);
        await envejecer(s, 1);
        expect((await s.aprobar(clave)).estado).toBe(200);
        await envejecer(s, 39);
        await s.subir(clave);
        expect(await s.donde(), como).not.toContain('por_revisar');
      }
    });

  for (const clave of ['licencia', 'seguro'] as const)
    it(`${clave} en revisión y pedida otra vez: lo que se aprueba es la foto nueva`, async () => {
      const s = await escenario('aprobado', 'VE');
      const tabla = clave === 'licencia' ? 'conductor_documentos' : 'vehiculo_documentos';
      await s.q(`UPDATE ${tabla} SET estado = 'pendiente', revisado_en = NULL`);
      await s.pedir(clave);
      await s.subir(clave);
      const nueva = await s.valor(
        `SELECT clave FROM verificacion_fotos WHERE conductor_id = ? AND paso = '${PASO[clave]}' AND estado = 'vigente'`,
      );
      const { results } = await s.m.DB.prepare(
        `SELECT clave FROM ${tabla} WHERE estado = 'pendiente'${clave === 'seguro' ? " AND tipo = 'seguro'" : ''}`,
      ).all<{ clave: string }>();
      expect(results).toEqual([{ clave: nueva }]);
    });

  it('quien todavía no se ha activado sale en «Cuentas nuevas»', async () => {
    const s = await escenario('aprobado', 'VE');
    await s.q('UPDATE repartidores SET activacion_avisada_en = NULL WHERE usuario_id = ?', s.id);
    await s.pedir('cedula');
    await s.subir('cedula');
    expect(await s.donde()).toEqual(['cuentas_nuevas']);
  });

  it('la foto vieja releída por el sistema no cuenta como llegada', async () => {
    const s = await escenario('aprobado', 'VE');
    await s.pedir('cedula');
    await s.q(
      "INSERT INTO verificacion_fotos (id, conductor_id, paso, clave, pais, ia_color) VALUES ('releida', ?, 'doc_frente', 'kyc/doc', 'VE', 'verde')",
      s.id,
    );
    expect((await s.aprobar('cedula')).estado).toBe(200);
    expect(await s.donde()).not.toContain('por_revisar');
  });

  it('una foto que nadie pidió no entra', async () => {
    const s = await escenario('aprobado', 'VE');
    await s.subir('cedula');
    expect(await s.donde()).not.toContain('por_revisar');
  });

  it('al aprobar la licencia o el seguro, el papel vigente pasa a ser el nuevo y el viejo queda reemplazado', async () => {
    for (const clave of ['licencia', 'seguro'] as const) {
      const s = await escenario('aprobado', 'VE');
      await s.pedir(clave);
      await s.subir(clave);
      const foto = await s.valor(
        `SELECT clave FROM verificacion_fotos WHERE conductor_id = ? AND paso = '${PASO[clave]}' AND estado = 'vigente'`,
      );
      expect((await s.aprobar(clave)).estado).toBe(200);
      const { results } = await s.m.DB.prepare(
        clave === 'licencia'
          ? "SELECT clave, estado, vence_en FROM conductor_documentos WHERE conductor_id = ? AND estado != 'reemplazado'"
          : "SELECT clave, estado, vence_en FROM vehiculo_documentos WHERE vehiculo_id = ? AND tipo = 'seguro' AND estado != 'reemplazado'",
      )
        .bind(clave === 'licencia' ? s.id : s.cond.vehiculo)
        .all<{ clave: string; estado: string; vence_en: string | null }>();
      expect(results).toHaveLength(1);
      expect(results[0]).toMatchObject({ clave: foto, estado: 'aprobado' });
      // Sin fecha leída en la nueva, sigue contando la que ya estaba.
      expect(results[0]?.vence_en).toBeTruthy();
    }
  });

  it('el robot no la cierra: solo la decide una persona', async () => {
    const s = await escenario('aprobado', 'VE');
    await asegurarCuentaRobot(s.m.DB);
    await s.pedir('cedula');
    await s.subir('cedula');
    const { correrRobotIdentidad } = await import('./robotIdentidad');
    await correrRobotIdentidad(s.env, s.m.DB, { soloId: s.id });
    expect(
      await s.valor(
        `SELECT COUNT(*) AS n FROM verificacion_fotos WHERE conductor_id = ? AND decidido_por = '${ROBOT_ID}'`,
      ),
    ).toBe(0);
    expect(await s.donde()).toEqual(['por_revisar']);
  });
});
