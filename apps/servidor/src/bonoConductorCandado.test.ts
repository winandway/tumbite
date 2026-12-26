import { describe, expect, it } from 'vitest';
import { CIUDAD_PRUEBAS_VENEZUELA as CCS } from '@tumbite/compartido';
import { abrirCaracas, subirA } from './pruebas/motoVe';
import { mundo } from './pruebas/ayuda';
import { acreditarBienvenida } from './saldoRegalos';
import { bonoBienvenidaDe, cargarSaldoConductor } from './saldoConductores';
import { canarioBonoPendiente } from './canarioRegalos';
import { barraActivacion, listosParaTrabajar } from './activacion';
import { regaloConductorVeAUnDolar } from './regalosCiudadNueva';

/**
 * C-BONO-CONDUCTOR-CANDADO (8 dic 2026, Richard: «los $5 de los conductores… eso es sagrado, eso no
 * puede fallar»). Ocho conductores de Guayana se registraron primero como clientes, recibieron sus 5 $
 * sin usarlos, se hicieron conductores y su bono quedó «pendiente» para siempre: ni solo, ni a mano
 * («ya recibió su bono»). Causa: 323e7d0b6e (7 dic, C-PRESUPUESTO-CIUDAD-PROPIO) frenaba a todo el que
 * tuviera un regalo de cliente, usado o no. Este candado recorre el camino REAL de punta a punta:
 * registrarse como cliente, confirmar el celular, pasar a conductor y que el equipo lo apruebe.
 */
async function escenario() {
  const m = mundo({}, { host: 'staging.tumbite.com' });
  const admin = await m.cuenta('admin', 'Soporte Divoox');
  // C-REGALOS-TOPE-ZONA: encender un regalo lo firma solo el dueño, con su motivo.
  await m.hacerDueno(admin.id);
  const pasajero = await m.cuenta('cliente', 'Pasajero de ejemplo');
  expect((await abrirCaracas({ m, admin, cliente: pasajero })).estado).toBe(201);
  const equipo = (metodo: string, ruta: string, cuerpo?: unknown) =>
    m.llamar(metodo, ruta, cuerpo, admin.token);
  // Donde rige el prepago, sin saldo no se trabaja: el bono es lo que lo deja empezar.
  await m.DB.prepare(
    `INSERT OR IGNORE INTO politicas_financieras (id, servicio, tipo_cuenta, pais, modalidad, moneda, regla_json, vigente_desde, revision_legal_aprobada)
     VALUES ('pol-ride-ve', 'ride', 'conductor', 'VE', 'prepago', 'USD', '{"tipo":"porcentaje","pb":1000}', datetime('now', '-1 day'), 1)`,
  ).run();
  // Las dos reglas encendidas en la ciudad: 5 $ al cliente nuevo y 5 $ al conductor nuevo.
  expect(
    (
      await equipo('PUT', '/datos/admin/saldo-regalos/reglas', {
        zonaId: CCS.id,
        tipo: 'bienvenida',
        monto: 500,
        encendida: true,
        presupuesto: 10_000,
        topeDiario: 10_000,
        vigenciaDias: 30,
        motivo: 'Bienvenida de clientes en Caracas',
      })
    ).estado,
  ).toBe(200);
  expect(
    (
      await equipo('PUT', `/datos/admin/regalo-conductor-nuevo/${CCS.id}`, {
        monto: 500,
        presupuesto: 10_000,
        activo: true,
        motivo: 'Bono de conductores nuevos en Caracas',
      })
    ).estado,
  ).toBe(200);
  await m.DB.prepare(
    "UPDATE regalo_conductor_nuevo SET encendido_en = datetime('now', '-1 day') WHERE zona_id = ?",
  )
    .bind(CCS.id)
    .run();

  /** 1) Se registra como CLIENTE, confirma su celular y recibe sus 5 $ (la pieza real). */
  const comoCliente = async (nombre: string, conRegalo = true) => {
    const c = await m.cuenta('cliente', nombre);
    const tel = `58414${String(Math.floor(Math.random() * 1e7)).padStart(7, '0')}`;
    await m.DB.prepare(
      "UPDATE usuarios SET telefono = ?, telefono_canonico = ?, telefono_verificado_en = datetime('now'), zona_id = ?, es_prueba = 0 WHERE id = ?",
    )
      .bind(`+${tel}`, tel, CCS.id, c.id)
      .run();
    if (!conRegalo) return c;
    expect(
      await acreditarBienvenida(undefined, m.DB, {
        clienteId: c.id,
        zonaId: CCS.id,
        aparato: `ap-${c.id}`,
      }),
    ).toBe('acreditada');
    return c;
  };
  /** Gasta parte de su regalo de cliente (un pedido pagado con su saldo). */
  const gastar = async (id: string, monto: number) =>
    m.DB.prepare(
      "UPDATE saldo_cliente_lotes SET restante = restante - ? WHERE cliente_id = ? AND origen = 'bienvenida'",
    )
      .bind(monto, id)
      .run();
  /** 2) La MISMA cuenta pasa a conductor, con su identidad aprobada y su moto por aprobar. */
  const pasaAConductor = async (c: { id: string; token: string }) => {
    await m.DB.prepare("UPDATE usuarios SET rol = 'repartidor' WHERE id = ?").bind(c.id).run();
    const yo = (metodo: string, ruta: string, cuerpo?: unknown) =>
      m.llamar(metodo, ruta, cuerpo, c.token);
    expect((await yo('PUT', '/datos/conductor/ciudad', { zonaId: CCS.id })).estado).toBe(200);
    await yo('GET', '/datos/conductor/verificacion');
    await m.DB.prepare(
      "INSERT INTO kyc (usuario_id, estado, doc_frente, selfie, enviado_en, revisado_en) VALUES (?, 'aprobado', 'kyc/doc', 'kyc/cara', datetime('now', '-3 hours'), datetime('now', '-2 hours'))",
    )
      .bind(c.id)
      .run();
    const v = await yo('POST', '/datos/conductor/vehiculos', {
      tipo: 'moto',
      marca: 'Motos Divoox',
      modelo: 'M150',
      anio: 2023,
      color: 'Negro',
      placa: `AB${String(Math.floor(Math.random() * 1e6)).padStart(6, '0')}`,
      placaEstado: 'FL',
    });
    const vid = v.datos.id as string;
    await subirA(
      { m, admin, cliente: pasajero },
      `/datos/conductor/vehiculos/${vid}/documentos?tipo=registro`,
      c.token,
    );
    return vid;
  };
  /** 3) El equipo aprueba la moto en el panel (el camino real que entrega el bono). */
  const aprobar = async (vid: string) => {
    const cola = await equipo('GET', '/datos/admin/vehiculos?estado=en_revision');
    const fila = cola.datos.vehiculos.find((x: { id: string }) => x.id === vid);
    for (const d of fila.documentos)
      await equipo('PUT', `/datos/admin/vehiculos/${vid}/documentos/${d.id}`, {
        estado: 'aprobado',
        venceEn: '2030-01-01',
      });
    expect(
      (await equipo('PUT', `/datos/admin/vehiculos/${vid}`, { estado: 'aprobado' })).estado,
    ).toBe(200);
  };
  const bonoDado = async (id: string) =>
    Number(
      (
        await m.DB.prepare(
          "SELECT COALESCE(SUM(monto), 0) AS s FROM cargas_saldo_conductor WHERE conductor_id = ? AND tipo = 'regalo_nuevo'",
        )
          .bind(id)
          .first<{ s: number }>()
      )?.s,
    );
  const restanteCliente = async (id: string) =>
    Number(
      (
        await m.DB.prepare(
          "SELECT COALESCE(SUM(restante), 0) AS s FROM saldo_cliente_lotes WHERE cliente_id = ? AND origen = 'bienvenida'",
        )
          .bind(id)
          .first<{ s: number }>()
      )?.s,
    );
  /** La carga a mano «Regalo de arranque» del panel: true si la acepta. */
  const cargaAMano = async (id: string) =>
    cargarSaldoConductor(m.DB, {
      conductorId: id,
      monto: 500,
      motivo: 'Regalo de arranque',
      comprobante: 'ejemplo',
      autorId: admin.id,
    }).then(
      () => true,
      (e: unknown) => {
        if (/ya recibió su bono/.test(String(e))) return false;
        throw e;
      },
    );
  return {
    m,
    comoCliente,
    gastar,
    pasaAConductor,
    aprobar,
    bonoDado,
    restanteCliente,
    cargaAMano,
  };
}

describe('C-BONO-CONDUCTOR-CANDADO: de cliente a conductor, de punta a punta', () => {
  it('con su regalo de cliente intacto, al aprobarlo recibe sus 5 $ de conductor una sola vez (nunca 10)', async () => {
    const s = await escenario();
    const c = await s.comoCliente('Fue Cliente Intacto');
    const vid = await s.pasaAConductor(c);
    expect(await s.bonoDado(c.id)).toBe(0);
    await s.aprobar(vid);
    expect(await s.bonoDado(c.id)).toBe(500);
    // Lo de cliente se cerró en el mismo lote: 5 $ en total, no 10.
    expect(await s.restanteCliente(c.id)).toBe(0);
    expect(await bonoBienvenidaDe(s.m.DB, c.id)).toMatchObject({
      estado: 'entregado',
      monto: 500,
    });
    // Ni otra vez a mano, ni el robot lo marca.
    expect(await s.cargaAMano(c.id)).toBe(false);
    expect(await s.bonoDado(c.id)).toBe(500);
    expect(await canarioBonoPendiente(s.m.DB)).toEqual([]);
  });

  /**
   * C-REGALO-CONDUCTOR-VE-UN-DOLAR (20 dic 2026, Richard: «solo deben de tener $1 para probar su
   * aplicación») — Venezuela. La ciudad que regalaba 5 US$ baja a 1 US$ y el conductor que se aprueba
   * después recibe 1 US$, una sola vez.
   */
  it('C-REGALO-CONDUCTOR-VE-UN-DOLAR: en la ciudad corregida, el conductor nuevo recibe 1 US$ y no 5', async () => {
    const s = await escenario();
    expect(await regaloConductorVeAUnDolar(s.m.DB)).toEqual([CCS.id]);
    const c = await s.comoCliente('Conductor Nuevo De Un Dolar', false);
    const vid = await s.pasaAConductor(c);
    await s.aprobar(vid);
    expect(await s.bonoDado(c.id)).toBe(100);
    expect(await bonoBienvenidaDe(s.m.DB, c.id)).toMatchObject({ estado: 'entregado', monto: 100 });
  });

  it('conserva los 5 US$ intactos aunque la ciudad solo aporte 1 US$ al conductor', async () => {
    const s = await escenario();
    expect(await regaloConductorVeAUnDolar(s.m.DB)).toEqual([CCS.id]);
    const c = await s.comoCliente('Regalo Intacto Mayor');
    expect(await s.restanteCliente(c.id)).toBe(500);
    await s.aprobar(await s.pasaAConductor(c));
    expect(await s.bonoDado(c.id)).toBe(100);
    expect(await s.restanteCliente(c.id)).toBe(0);
    expect(await bonoBienvenidaDe(s.m.DB, c.id)).toMatchObject({ estado: 'entregado', monto: 500 });
    expect(await s.cargaAMano(c.id)).toBe(false);
  });

  it('con su regalo de cliente ya gastado, NO recibe otros 5 $ como conductor', async () => {
    const s = await escenario();
    const c = await s.comoCliente('Fue Cliente Gastado');
    await s.gastar(c.id, 200);
    const vid = await s.pasaAConductor(c);
    await s.aprobar(vid);
    expect(await s.bonoDado(c.id)).toBe(0);
    expect(await bonoBienvenidaDe(s.m.DB, c.id)).toEqual({
      estado: 'sin_derecho',
      motivo: 'cobrado_como_cliente',
    });
    expect(await s.cargaAMano(c.id)).toBe(false);
    expect(await canarioBonoPendiente(s.m.DB)).toEqual([]);
  });
});

describe('C-BONO-CONDUCTOR-CANDADO: la ficha y la carga a mano nunca se contradicen', () => {
  it('en cada caso, «pendiente» en la ficha ⇔ la carga a mano lo acepta; «entregado» o «ya lo cobró» ⇔ la rechaza', async () => {
    const s = await escenario();
    const casos: Array<{ nombre: string; preparar: (id: string) => Promise<unknown> }> = [
      { nombre: 'Intacto', preparar: async () => undefined },
      { nombre: 'Gastado', preparar: (id) => s.gastar(id, 500) },
      { nombre: 'A medias', preparar: (id) => s.gastar(id, 100) },
    ];
    for (const caso of casos) {
      const c = await s.comoCliente(`Caso ${caso.nombre}`);
      await caso.preparar(c.id);
      await s.pasaAConductor(c);
      const linea = await bonoBienvenidaDe(s.m.DB, c.id);
      const acepta = await s.cargaAMano(c.id);
      expect(
        { caso: caso.nombre, linea: linea.estado, acepta },
        'la línea de la ficha y la carga a mano dan el mismo veredicto',
      ).toEqual({ caso: caso.nombre, linea: acepta ? 'pendiente' : 'sin_derecho', acepta });
      // Después de la carga, la ficha dice «entregado» y un segundo intento se frena.
      if (acepta) {
        expect(await bonoBienvenidaDe(s.m.DB, c.id)).toMatchObject({ estado: 'entregado' });
        expect(await s.cargaAMano(c.id)).toBe(false);
      }
    }
  });
});

describe('C-BONO-CONDUCTOR-CANARIO', () => {
  it('C-REGALO-LO-ENTREGA-EL-ROBOT: al conductor aprobado y listo con el bono pendiente más de una hora se lo ENTREGA, una sola vez y sin alerta', async () => {
    const s = await escenario();
    const c = await s.comoCliente('Conductor Atascado');
    const vid = await s.pasaAConductor(c);
    await s.m.DB.batch([
      s.m.DB.prepare(
        "UPDATE vehiculo_documentos SET estado = 'aprobado', vence_en = '2030-01-01' WHERE vehiculo_id = ?",
      ).bind(vid),
      s.m.DB.prepare("UPDATE vehiculos SET estado = 'aprobado' WHERE id = ?").bind(vid),
    ]);
    const { activarVehiculoAprobadoSolo } = await import('./rutas/servicios');
    expect((await activarVehiculoAprobadoSolo(s.m.DB, c.id, vid)).activo).toBe(true);
    expect(await s.bonoDado(c.id)).toBe(0);
    const esperado = await bonoBienvenidaDe(s.m.DB, c.id);
    expect(esperado).toMatchObject({ estado: 'pendiente' });
    // El robot se lo entrega por el camino normal: nadie queda atascado y no hay alerta.
    expect(await canarioBonoPendiente(s.m.DB)).toEqual([]);
    expect(await s.bonoDado(c.id)).toBe((esperado as { monto: number }).monto);
    expect(await bonoBienvenidaDe(s.m.DB, c.id)).toMatchObject({
      estado: 'entregado',
      manual: false,
    });
    // Una vez en la vida: otra vuelta no le da nada más.
    expect(await canarioBonoPendiente(s.m.DB)).toEqual([]);
    expect(await s.bonoDado(c.id)).toBe((esperado as { monto: number }).monto);
    const a = await s.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM alertas_regalo WHERE tipo = 'bono_conductor_atascado' AND conductor_id = ?",
    )
      .bind(c.id)
      .first<{ n: number }>();
    expect(Number(a?.n)).toBe(0);
  });

  it('C-REGALO-LO-ENTREGA-EL-ROBOT: también a quien ya es apto y nunca encendió un servicio ni se conectó (caso de Valencia y Bejuma)', async () => {
    const s = await escenario();
    const c = await s.comoCliente('Conductor Que Nunca Entró');
    const vid = await s.pasaAConductor(c);
    await s.m.DB.batch([
      s.m.DB.prepare(
        "UPDATE vehiculo_documentos SET estado = 'aprobado', vence_en = '2030-01-01' WHERE vehiculo_id = ?",
      ).bind(vid),
      s.m.DB.prepare("UPDATE vehiculos SET estado = 'aprobado' WHERE id = ?").bind(vid),
    ]);
    const { activarVehiculoAprobadoSolo } = await import('./rutas/servicios');
    expect((await activarVehiculoAprobadoSolo(s.m.DB, c.id, vid)).activo).toBe(true);
    // Nunca encendió un servicio: ni «listo» ni «listo sin saldo».
    await s.m.DB.prepare('DELETE FROM preferencias_servicio WHERE conductor_id = ?')
      .bind(c.id)
      .run();
    const { listosParaTrabajar } = await import('./activacion');
    expect((await listosParaTrabajar(s.m.DB, [c.id])).get(c.id)).toMatchObject({
      listoSinSaldo: false,
    });
    expect(await canarioBonoPendiente(s.m.DB)).toEqual([]);
    expect(await s.bonoDado(c.id)).toBeGreaterThan(0);
  });

  it('si el camino normal no puede pagarle (la entrega falla), avisa una vez al día y no inventa otra carga', async () => {
    const s = await escenario();
    const c = await s.comoCliente('Conductor Atascado');
    const vid = await s.pasaAConductor(c);
    // El fallo de Guayana: quedó aprobado y listo, pero ningún camino le entregó el bono (aquí la moto
    // se aprueba directo en la base, sin pasar por la pieza que lo entrega).
    await s.m.DB.batch([
      s.m.DB.prepare(
        "UPDATE vehiculo_documentos SET estado = 'aprobado', vence_en = '2030-01-01' WHERE vehiculo_id = ?",
      ).bind(vid),
      s.m.DB.prepare("UPDATE vehiculos SET estado = 'aprobado' WHERE id = ?").bind(vid),
    ]);
    const { activarVehiculoAprobadoSolo } = await import('./rutas/servicios');
    expect((await activarVehiculoAprobadoSolo(s.m.DB, c.id, vid)).activo).toBe(true);
    expect(await s.bonoDado(c.id)).toBe(0);
    expect(await bonoBienvenidaDe(s.m.DB, c.id)).toMatchObject({ estado: 'pendiente' });
    // La entrega falla (la tabla de cargas no acepta la fila): el robot no paga por otro lado.
    await s.m.DB.prepare(
      `CREATE TRIGGER sin_regalo_de_prueba BEFORE INSERT ON cargas_saldo_conductor
       WHEN NEW.tipo = 'regalo_nuevo' BEGIN SELECT RAISE(ABORT, 'prueba: la entrega falla'); END`,
    ).run();
    expect(await canarioBonoPendiente(s.m.DB)).toEqual([c.id]);
    expect(await s.bonoDado(c.id)).toBe(0);
    // Una alerta por conductor y día: la vuelta siguiente no repite.
    expect(await canarioBonoPendiente(s.m.DB)).toEqual([]);
    const a = await s.m.DB.prepare(
      "SELECT COUNT(*) AS n FROM alertas_regalo WHERE tipo = 'bono_conductor_atascado' AND conductor_id = ?",
    )
      .bind(c.id)
      .first<{ n: number }>();
    expect(Number(a?.n)).toBe(1);
  });

  it('no avisa de quien todavía no puede trabajar (le falta la moto): eso no es un bono atascado', async () => {
    const s = await escenario();
    const c = await s.comoCliente('Conductor Sin Moto');
    await s.pasaAConductor(c);
    expect(await canarioBonoPendiente(s.m.DB)).toEqual([]);
  });

  // C-CANARIO-BONO-SIN-BARRA (16 dic 2026): el canario ya no arma la barra entera; su «listo» y su
  // «listo sin saldo» tienen que ser EXACTAMENTE los de la barra, conductor por conductor.
  it('el «listo» del canario, para varios a la vez, es el mismo de la barra de cada uno', async () => {
    const s = await escenario();
    const listo = await s.comoCliente('Conductor Listo');
    const vid = await s.pasaAConductor(listo);
    await s.m.DB.batch([
      s.m.DB.prepare(
        "UPDATE vehiculo_documentos SET estado = 'aprobado', vence_en = '2030-01-01' WHERE vehiculo_id = ?",
      ).bind(vid),
      s.m.DB.prepare("UPDATE vehiculos SET estado = 'aprobado' WHERE id = ?").bind(vid),
    ]);
    const { activarVehiculoAprobadoSolo } = await import('./rutas/servicios');
    await activarVehiculoAprobadoSolo(s.m.DB, listo.id, vid);
    const sinMoto = await s.comoCliente('Conductor Sin Moto');
    await s.pasaAConductor(sinMoto);
    const ids = [listo.id, sinMoto.id, 'no-existe'];
    const juntos = await listosParaTrabajar(s.m.DB, ids);
    for (const id of ids) {
      const b = await barraActivacion(s.m.DB, id);
      expect(juntos.get(id)).toEqual({ listo: b.listo, listoSinSaldo: b.listoSinSaldo });
    }
    expect(juntos.get(listo.id)?.listo || juntos.get(listo.id)?.listoSinSaldo).toBe(true);
    expect(juntos.get(sinMoto.id)).toEqual({ listo: false, listoSinSaldo: false });
  });
});
